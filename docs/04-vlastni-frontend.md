# Postavte si vlastní frontend

Hlavní dokument pro agentury a vývojáře, kteří si nad Multipackem staví vlastní UI.

Předpokládá, že máte hotovou instalatérskou část z
[02-integrace-do-shoptetu.md](./02-integrace-do-shoptetu.md) (assety nahrané, shortcode na stránce)
a že si detaily jednotlivých polí doplníte z [03-api-reference.md](./03-api-reference.md).

Průběžně používáme smyšlený e-shop `www.example.cz`, `projectId` **123456** a konfiguraci
**„Kávový balíček"** — 3 sloty, sleva 15 %.

---

## 1. Filozofie: backend je headless

Multipack **neservíruje žádný widget**. Backend garantuje dvě věci:

1. **Data** — co si zákazník může vybrat (kategorie, produkty, ceny, sklad, hodnocení).
2. **Cenu a produkt** — po odeslání výběru vytvoří v Shoptetu reálný produkt typu *product set*
   se zlevněnou cenou a vrátí jeho kód.

Všechno mezi tím — layout, interakce, texty, animace, mobilní chování, branding — je **celé vaše**.
Neexistuje „oficiální widget", který byste museli obcházet, přebíjet `!important` styly nebo
patchovat monkey-patchem. Nemáme v `window` žádný globální objekt, který byste museli respektovat,
a do vašeho kódu nevidíme.

Starter v [`../examples/starter/`](../examples/starter/README.md) je **odrazový můstek, ne povinnost**.
Je to funkční vanilla JS implementace, kterou můžete:

- nasadit tak, jak je, a jen přebarvit,
- rozebrat a vzít si z ní jen datovou vrstvu,
- nebo úplně ignorovat a napsat si vlastní v Reactu, Vue, Svelte, čemkoli.

Cena té svobody: **musíte dodržet kontrakt z §2 a vyhnout se pastem z §3.** Zbytek je na vás.

---

## 2. Minimální kontrakt, který musíte dodržet

Sedm bodů. Cokoli mimo ně je vaše rozhodnutí.

### 1. Načtěte konfiguraci GET endpointem

```
GET https://shoptet.webotvurci.cz/eshop-endpoints/123456/multipack/configuration-products/w-multipack-ABC12
GET …/configuration-products/w-multipack-ABC12/2      ← s cenovou hladinou zákazníka
```

Shortcode se posílá **bez hranatých závorek**. `projectId` a `priceListId` berte ze Shoptet
dataLayeru (viz [02, §5](./02-integrace-do-shoptetu.md#5-odkud-frontend-bere-kontext)).
Volejte to **jednou při mountu**, ne při každé změně výběru.

Odpověď vám dá `product_count`, `discount`, `list_mode` a `categories[]` s produkty.

> **Pořadí kategorií z API není garantované.** Seřaďte si je sami — typicky podle
> `column_number`, pak podle `name`. Jinak se vám sloty budou náhodně přehazovat mezi buildy.

### 2. Nechte zákazníka vybrat přesně `product_count` produktů

`product_count` je 2–5 a je **závazný**: POST s jiným počtem kódů vrátí 422.

Jak se plní sloty, určuje `list_mode`:

| `list_mode` | `column_number` u kategorií | Co to znamená pro UI |
|---|---|---|
| `same_lists` | všude `null` | Existuje **jeden společný seznam** kategorií a produktů. Zákazník z něj vybírá `product_count` položek. Kategorie jsou jen skupiny (záložky, `<optgroup>`, filtr). |
| `separate_lists` | `1` … `product_count` | Každý slot má **vlastní nabídku**. Kategorie se seskupí podle `column_number`, do slotu *N* patří jen kategorie s `column_number === N`. |

```js
function buildSlots(data) {
  const count = data.product_count;

  if (data.list_mode === 'separate_lists') {
    return Array.from({ length: count }, (_, i) => ({
      index: i + 1,
      categories: data.categories.filter((c) => c.column_number === i + 1),
    }));
  }

  // same_lists – všechny sloty sdílejí kompletní nabídku
  return Array.from({ length: count }, (_, i) => ({
    index: i + 1,
    categories: data.categories,
  }));
}
```

Pro „Kávový balíček" v režimu `separate_lists` vypadají sloty takto:

| Slot | `column_number` | Kategorie |
|---|---|---|
| 1 | 1 | Káva |
| 2 | 2 | Čokoláda |
| 3 | 3 | Sirup |

**Neodvozujte počet slotů z `column_number`.** Autoritativní je `product_count`. Referenční
implementace tuhle chybu dělá a při `product_count: 4` se `same_lists` jí vyrobí jen 3 sloty.

### 3. Identifikujte položky kódem varianty a posílejte je v pořadí slotů

Identifikátor položky je **`code`** (kód varianty), ne `guid`. Varianty jednoho produktu mají
stejný `guid` i `name` — widget klíčovaný podle GUIDu je sloučí do jedné položky a sada se
pak založí z první varianty produktu (viz [03, §5.7](./03-api-reference.md#57-varianty-téhož-produktu-klíčujte-podle-code-ne-podle-guid)).
Protože se varianty jmenují stejně, rozlište je v UI — například kódem v závorce.

```js
const codes = selection.map((p) => p.code); // v pořadí slotů, NEŘADIT
```

Kódy **neřaďte**. Deduplikační klíč si backend skládá sám ze seřazených kódů, takže stejná
kombinace v jiném pořadí vrátí tutéž sadu. V režimu `separate_lists` navíc kód na pozici *N*
musí patřit do sloupce *N + 1* — seřazené kódy by backend odmítl s 422.

Duplicity jsou povolené: v režimu `same_lists` může zákazník vybrat 3× stejný produkt a backend
z toho udělá sadu s `amount: 3`. Pokud to obchodně nechcete, blokujte to ve svém UI.

### 4. Odešlete POST na product-set

```js
const res = await fetch(
  'https://shoptet.webotvurci.cz/eshop-endpoints/123456/multipack/product-set',
  {
    method: 'POST',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ shortcode: 'w-multipack-ABC12', codes }),
  }
);
```

```json
{
  "shortcode": "w-multipack-ABC12",
  "codes": ["KAVA-BR-250", "KAVA-ET-250", "KAVA-KO-250"]
}
```

Odpověď (201 = nová sada, 200 = už existovala; tvar je stejný):

```json
{
  "code": "WT-SET-00042",
  "price": 779.45,
  "products": [
    { "code": "KAVA-BR-250", "name": "Zrnková káva Brazílie 250 g", "image": "1021-1_zrnkova-kava-brazilie-250-g.jpg?ff=1&x=1024&y=768&q=85&ts=6b0c1d2e&sg=1a2b3c4d" },
    { "code": "KAVA-ET-250", "name": "Zrnková káva Etiopie 250 g",  "image": "1022-1_zrnkova-kava-etiopie-250-g.jpg?ff=1&x=1024&y=768&q=85&ts=6b0c1d2f&sg=1a2b3c4d" },
    { "code": "KAVA-KO-250", "name": "Zrnková káva Kolumbie 250 g", "image": "1023-1_zrnkova-kava-kolumbie-250-g.jpg?ff=1&x=1024&y=768&q=85&ts=6b0c1d30&sg=1a2b3c4d" }
  ]
}
```

Vytvoření sady je **synchronní operace, která na pozadí volá Shoptet API třikrát** — počítejte
s latencí stovek milisekund až jednotek sekund. Loading stav a ochrana proti dvojímu odeslání
nejsou volitelné (§6.5).

Chybové stavy stručně: `422` = validace (objekt s error bagem, klíče `codes` / `codes.N` / `shortcode`), `404` = neplatný shortcode
**nebo** chyba serveru (holý JSON string, rozliší je jen text). Detaily v
[03-api-reference.md](./03-api-reference.md).

### 5. Do košíku vkládejte výhradně vrácený `code`

```js
shoptet.cartShared.addToCart({ productCode: data.code, amount: quantity });
```

Ne kódy vybraných variant, ne jejich GUIDy, ne vlastní `fetch` na cart endpoint. Nativní funkce
řeší CSRF token, přepočet košíku a UI feedback šablony — zdůvodnění je v
[02, §6](./02-integrace-do-shoptetu.md#6-vložení-do-košíku).

### 6. Závazná cena je `price` z POST odpovědi

Cokoli, co spočítáte na frontendu, je **orientační náhled**. Ve chvíli, kdy dorazí odpověď z POST,
přepište zobrazenou cenu hodnotou `price`.

Proč se čísla můžou rozejít:

- listing vrací cenu varianty **včetně akčních cen**, sada se počítá ze **základní ceny**
  variant (viz [03, §5.2](./03-api-reference.md#52-cenu-sady-počítá-výhradně-backend)),
- `priceListId` ovlivňuje ceny v listingu, ale **do výpočtu ceny sady nevstupuje** — B2B zákazník
  vidí v nabídce ceníkové ceny, ale sada se vytvoří za běžné,
- cena sady je vždy v **základní měně e-shopu**, listing je přepočtený kurzem.

Na jednoměnovém e-shopu bez ceníků a bez akcí se čísla shodnou a vy si toho nevšimnete. Na e-shopu
klienta ne. Přepis závaznou cenou je tedy pravidlo, ne optimalizace.

**Výjimka — e-shop s víc měnami.** `price` je vždy v základní měně e-shopu, takže ho zákazníkovi
s přepnutou cizí měnou **nezobrazujte jako částku v jeho měně**. Buď ho přepočtěte kurzem
z dataLayeru a označte jako orientační, nebo cenu nepřepisujte a spolehněte se na přepočet
v košíku Shoptetu. Starter na to má přepínač `useApiPriceInSummary`.

### 7. Escapujte data z API před vložením do DOM

Názvy produktů a kategorií jsou uživatelský obsah z administrace e-shopu a můžou obsahovat
`&`, `<`, `"`, uvozovky, emoji. Viz §3.4.

---

## 3. Co nesmíte

### 3.1 Cachovat `code` sady

Vygenerovaná sada **má omezenou životnost**. Každou noc o půlnoci běží úklid, který smaže
**každou** sadu, ke které neexistuje objednávka — bez ohledu na to, jak je stará. `code` uložený
v `localStorage`, v sdíleném odkazu, v „uložených konfiguracích" nebo v e-mailu tedy platí
**nejdéle do nejbližší půlnoci** a pak odkazuje na neexistující produkt.

Pro opakovaný nákup **zavolejte POST znovu** — nový `code` si vyžádejte při každém vložení
do košíku, tedy i po změně výběru a po návratu zákazníka na stránku. Pro stejnou kombinaci kódů
backend vrátí existující sadu, nebo vytvoří novou. Levné to není, ale je to jediná správná cesta.

Cachovat můžete: **odpověď GET endpointu** (v paměti stránky nebo krátce v `sessionStorage`),
výběr zákazníka jako seznam kódů variant, cokoli vlastního. Jen ne `code` sady.

### 3.2 Posílat literál `null` jako `priceListId`

```js
// ŠPATNĚ – v URL vznikne "/null" a endpoint vrátí 500
const url = `${base}/configuration-products/${shortcode}/${ctx.customer?.priceListId ?? null}`;

// SPRÁVNĚ – segment se prostě vynechá
const id = Number.isInteger(ctx.customer?.priceListId) ? ctx.customer.priceListId : null;
const url = `${base}/configuration-products/${shortcode}` + (id !== null ? `/${id}` : '');
```

`priceListId` je volitelný path segment. Když chybí, použijí se běžné ceny. Když tam pošlete
`null`, `undefined` nebo prázdný řetězec, dostanete 500.

### 3.3 Počítat závaznou cenu na frontendu

Viz bod 6 v §2. Lokální výpočet používejte **jen** pro živý náhled během výběru — a i tam ho označte
tak, aby zákazník chápal, že finální cenu uvidí v košíku (nebo ho přepište hned po POSTu, ještě
před přechodem do košíku).

Pozor i na produkty s cenou `0`. Když produkt není v cenové hladině přihlášeného zákazníka,
API vrátí `price_CZK: 0`. Nezobrazujte „0 Kč" jako platnou cenu — buď takový produkt v nabídce
skryjte, nebo místo ceny napište „cena na dotaz".

A cenový klíč **nehardcodujte**:

```js
const priceKey = 'price_' + (ctx.currency || 'CZK');   // ne: product.price_CZK
const price = product[priceKey];
```

E-shop může mít víc měn a odpověď obsahuje klíč pro každou z nich.

### 3.4 Vkládat data z API do DOM bez escapování

Nejčastější díra: `innerHTML` s template literalem.

```js
// ŠPATNĚ
el.innerHTML = `<option value="${p.code}">${p.name}</option>`;
// produkt pojmenovaný  Káva "Brazílie" <b>PREMIUM</b>  rozbije markup nebo vloží cizí HTML

// SPRÁVNĚ – textContent, když jde jen o text
const opt = document.createElement('option');
opt.value = p.code;
opt.textContent = p.name;

// SPRÁVNĚ – escape helper, když opravdu skládáte HTML
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

el.innerHTML = `<span class="wt-multipack__card-name">${esc(p.name)}</span>`;
```

Escapujte **všechno** z API: `name`, `default_category.name`, `url` (a u URL navíc ověřte,
že začíná `http`), názvy v odpovědi POSTu. Data jdou sice z našeho backendu, ale jejich zdrojem
je administrace e-shopu — a tu plní lidé.

### 3.5 Ještě čtyři drobnosti

- **Neposílejte POST při každé změně výběru.** Každé volání může založit reálný produkt v e-shopu.
  POST patří výhradně na klik „do košíku".
- **Nespoléhejte na `pageType`.** Konfigurátor spouštějte podle přítomnosti shortcodu.
- **Nepracujte se `stock` jako s číslem.** Chodí jako string `"12.000"` → `parseFloat`.
- **Nepoužívejte `credentials: 'include'`.** Session pro Multipack nepotřebujete a jen si
  přiděláte problémy s third-party cookies.

---

## 4. Co je čistě na vás

Tohle API nijak neomezuje. U každého bodu je doporučení z praxe — vychází z pozorování dvou
reálných produkčních nasazení, která se v těchhle věcech liší, a je vidět, co funguje líp.

**Layout konfigurátoru.** Tři osvědčené varianty: (a) *sloty vedle sebe* — nejrychlejší pro
zákazníka, který ví, co chce; (b) *průvodce po krocích* — lepší, když je v každém slotu 20+ produktů
nebo když je potřeba vysvětlovat; (c) *mřížka produktů s počítadlem* — přirozená pro `same_lists`,
kde zákazník jen „naklikává do košíku". Pro 2–3 sloty a krátké seznamy sáhněte po (a), jinde
zvažte (b).

**Zobrazení úspory.** Nestačí napsat finální cenu. Nejlíp funguje trojice: přeškrtnutá původní
cena, cena balíčku a **explicitní „ušetříte X"**. Pro „Kávový balíček": ~~917 Kč~~ **779,45 Kč**,
*ušetříte 137,55 Kč (15 %)*. Slevu v procentech dejte i nad konfigurátor jako badge — je to hlavní
důvod, proč zákazník na stránce zůstane.

**Obrázky produktů.** API vrací v poli `image` **jen název souboru**, ne URL. Sestavíte ji z hostu
e-shopu a velikostní varianty Shoptet CDN:

```js
const host = product.url ? new URL(product.url).hostname : window.location.hostname;
const src  = `https://cdn.myshoptet.com/usr/${host}/user/shop/orig/${product.image}`;
```

Varianta v cestě (`orig`, `big`, `related`, …) určuje rozlišení — pro dlaždice ve výběru berte
menší, pro hlavní náhled slotu větší. Přesné sestavení URL včetně okrajových případů je
v [03-api-reference.md](./03-api-reference.md#24-sestavení-url-obrázku). Vždy nastavte `width`/`height` nebo `aspect-ratio`,
ať vám obrázky neskáčou layoutem (CLS), a `loading="lazy"` u všeho pod ohybem. Když `image`
chybí (`null`), mějte připravený vlastní placeholder — prázdný slot je nejčastější stav
konfigurátoru na začátku a stojí za to, aby vypadal dobře.

**Hodnocení.** `rating` (0–5, může být desetinné) a `ratingCount`. Zobrazujte hvězdičky
**jen když `ratingCount > 0`** — „0 hvězdiček" u nového produktu vypadá jako špatné hodnocení, ne
jako chybějící. Pokud používáte ikonový font šablony, ověřte si ho i v jazykových mutacích;
robustnější je vlastní inline SVG.

**Dostupnost.** `stock` je string (`"12.000"`). Doporučený převod na text: `> 5` → „Skladem",
`1–5` → „Skladem N ks" (vytváří tlak), `≤ 0` → „Vyprodáno". Práh si nastavte podle klienta.
Vyprodané produkty **v UI zablokujte** — backend skladovost nekontroluje a zákazníkovi rád vyrobí
sadu z něčeho, co nemáte.

**Množstevní stepper.** Řeší počet **balíčků**, ne kusů uvnitř. Není povinný — na e-shopech, kde
balíček funguje jako dárek, ho klidně vynechte a ušetříte si vysvětlování. Když ho máte, klampujte
hodnotu na `1..N` a ohlídejte ruční zápis do inputu (prázdno, `0`, `-1`, `1e5`, text).

**Animace a vizuální feedback.** Nejsilnější efekt, který jsme viděli: **vizualizace balíčku, která
se plní** — krabice/mřížka nad sloty, kde se po výběru objeví obrázek produktu. Nasazení, které ji
má, působí výrazně hravěji než to bez ní a zákazník vidí postup bez čtení. Nemusí to být 3D;
stačí tři rámečky, které se plní. Držte animace pod 250 ms a respektujte
`prefers-reduced-motion`.

**Prázdné, chybové a loading stavy.** Tohle je v praxi nejčastěji odbytá část:

- *loading* — mezi mountem a odpovědí GETu je několik set milisekund. Bez skeletonu tam zákazník
  vidí prázdno nebo (v nejhorším) holý text shortcodu.
- *prázdný slot* — má vypadat jako pozvánka („Vyberte kávu"), ne jako rozbitý obrázek.
- *chyba načtení* — srozumitelná hláška plus tlačítko „Zkusit znovu". Nikdy neschovávejte chybu
  jen do konzole; zákazník ji nevidí a klient vám nahlásí „nefunguje to".
- *chyba při vytváření sady* — tlačítko vrátit do klikatelného stavu, výběr nezahazovat.

**Mobil.** Většina provozu. Tři sloty vedle sebe se na 360 px nevejdou — přepněte na stack nebo
horizontální carousel se snapem. Souhrn ceny a tlačítko „do košíku" udělejte sticky u spodní
hrany, jinak zákazník po výběru neví, kam kliknout. Cílová plocha tlačítek min. 44 × 44 px.
A vyzkoušejte to na skutečném telefonu, ne jen v device toolbaru.

---

## 5. UX checklist před spuštěním

Odklikejte celý seznam na **testovací konfiguraci**, ideálně na skutečném e-shopu klienta.

1. **Vyprodaný produkt** — je v nabídce zablokovaný nebo skrytý, nejde ho dostat do sady.
2. **Produkt s cenou 0** (mimo cenovou hladinu) — nezobrazuje se jako „0 Kč" a nekazí součet.
3. **Pomalá síť** (Slow 4G) — je vidět skeleton/loading, ne prázdno ani holý shortcode.
4. **API nedostupné při načtení** — srozumitelná chyba + „Zkusit znovu", ne prázdná stránka.
5. **API selže při odeslání** — hláška, tlačítko je znovu klikatelné, výběr zůstal zachovaný.
6. **Opakovaný klik na „Koupit"** (rychlý dvojklik i zuřivé klikání) — odešle se **jeden** POST,
   do košíku spadne **jedna** položka.
7. **Odchod ze stránky během POSTu** — nic se nezasekne, po návratu je stav čistý.
8. **Nekompletní výběr** — tlačítko je `disabled` a je vidět, kolik ještě chybí („Vyberte ještě 1 produkt").
9. **Změna výběru po zobrazení ceny** — cena se přepočítá, nezůstane viset stará hodnota.
10. **Přepnutí měny** (na e-shopu s víc měnami) — ceny se přepočítají podle `price_<CODE>`,
    nikde nesvítí `undefined`.
11. **Přihlášený zákazník s cenovou hladinou** — v GET URL je `priceListId`, ceny odpovídají
    ceníku; ověřte i **odhlášení** (segment zmizí, ne `/null`).
12. **XSS test** — v administraci dočasně přejmenujte testovací produkt na
    `Test <img src=x onerror=alert(1)> "uvozovky" & ampersand` a projděte celý flow: výběr,
    detail slotu, souhrn, košík. Nesmí vyskočit alert ani se rozbít layout.
13. **Duplicitní výběr** (`same_lists`) — 3× stejný produkt buď funguje korektně, nebo je
    záměrně blokovaný. Ne že spadne.
14. **Mobil 360 px** — vejde se vše, sticky lišta nepřekrývá poslední slot, stepper se dá ovládat prstem.
15. **Klávesnice a čtečka** — dá se projít Tabem, sloty mají `<label>`, tlačítko má stav
    `aria-disabled` a chybová hláška je v `role="alert"` nebo `aria-live="polite"`.
16. **Reload uprostřed výběru** — chování je definované (buď se výběr obnoví, nebo se čistě
    resetuje), ne polovičatý stav.
17. **Košík** — položka má rozumný název, správnou cenu, jde změnit množství i odebrat;
    objednávku dokončete až do konce.

---

## 6. Doporučené vzory

Nic z toho není povinné. Jsou to vzory, které se na tomhle konkrétním API osvědčily.
Ukázky jsou vanilla JS, přenos do frameworku je triviální.

### 6.1 Stavový objekt místo DOM-as-state

Nedržte výběr v `<select>`ech a cenu v `textContent`. Držte jeden objekt a z něj renderujte.

```js
const state = {
  config: null,                  // odpověď GET endpointu
  selection: [null, null, null], // kódy variant podle slotů
  quantity: 1,
  status: 'loading',             // loading | ready | submitting | error
  error: null,
  setPrice: null,                // závazná cena z POST odpovědi
};

function setState(patch) {
  Object.assign(state, patch);
  render();
}
```

Proč: jakmile začnete stav číst zpátky z DOM, přijdou nekonzistence — zákazník klikne během
requestu, šablona vám prvek přerenderuje, jiný doplněk přepíše kontejner. Časté „řešení" —
před odesláním si hodnoty **znovu načíst z DOM** — je léčba následku, ne příčiny.

### 6.2 Event delegation

Jeden listener na kořeni konfigurátoru místo N listenerů na dlaždicích. Přežije to překreslení
obsahu a nemusíte nic odvěšovat.

```js
root.addEventListener('click', (e) => {
  const pick = e.target.closest('[data-pick]');
  if (pick) {
    const slot = Number(pick.dataset.slot);
    const next = state.selection.slice();
    next[slot - 1] = pick.dataset.pick;      // code varianty
    return setState({ selection: next, setPrice: null });
  }

  if (e.target.closest('[data-submit]')) submit();
});
```

Všimněte si `setPrice: null` — jakmile se výběr změní, dřívější závazná cena přestává platit.

### 6.3 Orientační cena lokálně, závazná z POSTu

```js
function estimate() {
  const sum = state.selection
    .map(findProduct)
    .filter(Boolean)
    .reduce((acc, p) => acc + (p[priceKey] || 0), 0);

  return sum * (1 - state.config.discount / 100);
}
// 917 × (1 − 0,15) = 779,45

async function submit() {
  setState({ status: 'submitting', error: null });
  const data = await createSet(state.selection); // kódy v pořadí slotů, neřadit
  setState({ status: 'ready', setPrice: data.price });   // ← závazná cena přepíše odhad
  shoptet.cartShared.addToCart({ productCode: data.code, amount: state.quantity });
}
```

Zobrazujte `state.setPrice ?? estimate()`. Zákazník tak vidí okamžitou zpětnou vazbu při výběru
a zároveň nikdy neuvidí jinou cenu, než jakou dostane v košíku.

### 6.4 Debounce tam, kde má smysl

Výběr produktů žádné requesty negeneruje, takže debounce na kliky nepotřebujete. Hodí se na:

- **input množství** (~200 ms) — než přepočítáte a překreslíte souhrn,
- **vyhledávací pole** v nabídce produktů (~150–250 ms), pokud si ho postavíte,
- **resize handler** u carouselu (~100 ms).

```js
const debounce = (fn, ms) => {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
};
```

### 6.5 Single-flight guard proti dvojímu odeslání

Zásadní. Každý POST může založit reálný produkt v e-shopu klienta.

```js
let inFlight = null;

async function createSet(codes) {
  if (inFlight) return inFlight;         // druhý klik dostane tentýž slib

  inFlight = fetch(URL_PRODUCT_SET, {
    method: 'POST',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ shortcode: SHORTCODE, codes }),
  })
    .then(async (res) => {
      if (!res.ok) throw new Error('multipack:' + res.status);
      return res.json();
    })
    .finally(() => { inFlight = null; });

  return inFlight;
}
```

Doplňte to o `disabled` na tlačítku a viditelný spinner — `disabled` sám nestačí, protože mezi
kliknutím a nastavením atributu je několik milisekund.

### 6.6 Escape helper na jednom místě

Mějte jednu funkci (§3.4), importujte ji všude a nikdy neskládejte HTML z API dat bez ní.
V Reactu/Vue to řeší framework za vás — ale jen dokud nesáhnete po `dangerouslySetInnerHTML`
nebo `v-html`.

---

## 7. FAQ pro agentury

**Můžu použít React / Vue / Svelte?**
Ano. API je framework-agnostické — dva HTTP endpointy a jedna funkce Shoptetu. Jediné, co si
ohlídejte, je **velikost bundle**: konfigurátor běží uvnitř cizí šablony, která už načítá jQuery,
slider, analytiku a další doplňky. React + ReactDOM navíc na landing page, kde jde o konverzi,
se na mobilu pozná. Praktické varianty: Preact, Svelte, Alpine, nebo prostě vanilla —
konfigurátor je pár set řádků. Když framework použijete, mountujte ho do vlastního elementu
a nepřepisujte okolní DOM.

**Musím používat váš starter?**
Ne. Je to ukázka, ne závazek. Nemusíte z něj přebírat ani strukturu, ani názvy CSS tříd, ani
texty. Když si napíšete vlastní implementaci a dodržíte kontrakt z §2, funguje to úplně stejně.
Starter neaktualizujeme za vás — když si ho forknete, je váš.

**Jak testovat bez zásahu do produkce?**
Vyžádejte si u nás **testovací konfiguraci** — vlastní shortcode nad testovacími produkty.
POST na ni zakládá reálné produkty stejně jako ostrá konfigurace, ale s izolovaným obsahem
a bez dopadu na ostrou landing page. Sady, na které nedorazí objednávka, se stejně každou noc
uklidí. Frontend si můžete vyvíjet lokálně na `localhost` — CORS je otevřený, proxy nepotřebujete
(viz [02, §8.2](./02-integrace-do-shoptetu.md#82-cors-proč-to-není-váš-problém)).

**Co když Shoptet změní šablonu nebo dataLayer?**
Naše API se tím nemění — je nezávislé na šabloně, na verzi Shoptetu i na tom, co je ve `window`.
Shoptet dataLayer a `shoptet.cartShared` jsou **oficiální rozhraní Shoptetu** pro doplňky, takže
se nemění svévolně a případné změny Shoptet komunikuje. Riziko je jinde: v selektorech, kterými
se váš kód váže na markup šablony (`.content-inner`, řádky košíku, ikonový font). Držte jich
co nejmíň, mějte je na jednom místě v konfiguraci a ošetřete případ, kdy prvek neexistuje.

**Můžu mít na jedné stránce dvě konfigurace?**
Z pohledu API bez problému — jsou to dva nezávislé shortcody. Ve svém kódu ale musíte iterovat
přes všechny nálezy shortcodu a držet stav per instanci, ne v globálních proměnných.

**Můžu si odpověď GET endpointu cachovat u sebe?**
Ano, a u velkých konfigurací (5 slotů × desítky produktů) to doporučujeme — endpoint neposílá
`ETag` ani `Cache-Control`, takže podmíněné požadavky nefungují a každý pageview znamená plný
přenos. Krátká cache v `sessionStorage` (jednotky minut) je bezpečná. Jen pozor: **ceny se
tím zamrazí** — pro přihlášené zákazníky s ceníkem cachujte per `priceListId`, nebo raději vůbec.

**Co se stane s vygenerovanými sadami?**
Každou noc o půlnoci se ze Shoptetu i z naší databáze smaže každá sada, ke které neexistuje
objednávka. Sedmidenní okno, ve kterém se objednávky hledají, **není ochranná lhůta sady** —
neobjednaná sada zmizí už při nejbližším nočním běhu. Proto nesmíte `code` persistovat (§3.1).
Objednané sady zůstávají.

**Kolik requestů API unese?**
Na běžný provoz e-shopu kapacita stačí, ale chovejte se k API šetrně: konfiguraci načtěte
jednou při mountu a POST posílejte výhradně na klik do košíku. Zbytečné volání navíc znamená
pomalejší widget pro zákazníka. Pokud plánujete něco netypického (hromadné generování sad,
vlastní cachovací vrstva), napište nám předem na jsme@webotvurci.cz.

---

## Kam dál

- [02-integrace-do-shoptetu.md](./02-integrace-do-shoptetu.md) — nahrání assetů, HTML vložky, shortcode, troubleshooting.
- [03-api-reference.md](./03-api-reference.md) — kompletní popis polí, chybových stavů a okrajových případů.
- [../examples/starter/README.md](../examples/starter/README.md) — funkční startovací implementace.
