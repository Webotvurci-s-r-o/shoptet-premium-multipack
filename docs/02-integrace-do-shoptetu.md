# Integrace doplňku Multipack do Shoptetu

Krok za krokem: jak dostat konfigurátor balíčků na živý e-shop.

Návod je psaný pro **frontend vývojáře nebo agenturu**, která e-shop spravuje. Předpokládá běžnou
znalost Shoptet administrace a DevTools. Backend (naše API) je headless — tenhle dokument popisuje
**instalatérskou část** (kam nahrát soubory, jak je zaregistrovat, kam vložit shortcode).
Jak si postavit vlastní UI, řeší [04-vlastni-frontend.md](./04-vlastni-frontend.md),
detaily polí API najdete v [03-api-reference.md](./03-api-reference.md).

Ve všech ukázkách používáme smyšlený e-shop `www.example.cz` s `projectId` **123456**
a konfiguraci **„Kávový balíček"** se shortcodem `[w-multipack-ABC12]`.

---

## 1. Předpoklady

| Co | Kde to vzít |
|---|---|
| **Shoptet Premium** | doplněk pracuje se Shoptet API a s `shoptet.cartShared` — na nižších tarifech nefunguje |
| **Aktivní licence Multipacku** | doplněk musí být nainstalovaný a aktivní; po instalaci doběhne job, který v e-shopu založí skrytou kategorii pro generované sady — bez ní každý `POST /product-set` selže |
| **Přístup do administrace balíčků** | webová administrace na naší straně, kde se zakládají konfigurace (počet slotů, sleva, kategorie, produkty) |
| **Shortcode konfigurace** | vygeneruje se při založení konfigurace, v administraci se zobrazuje v hranatých závorkách: `[w-multipack-ABC12]` |
| **Testovací konfigurace** | vyžádejte si u nás druhou konfiguraci určenou na testy — `POST /product-set` zakládá **reálné produkty** v e-shopu, takže se na ostré konfiguraci netestuje |
| **FTP nebo souborový manažer Shoptetu** | pro nahrání JS/CSS |

Od nás tedy dostanete: **licenci, přístup do administrace balíčků, shortcode(y)** a případně
startovací kód. Frontend si píšete sami — do vašeho kódu nevidíme a nijak do něj nezasahujeme.

Co **nepotřebujete**: API klíč, token, podpis requestu. Veřejné endpointy Multipacku jsou
neautentizované a e-shop se identifikuje výhradně číslem `projectId` v URL.

---

## 2. Kam nahrát JS a CSS

### 2.1 Shoptet FTP (doporučená varianta)

Shoptet má vlastní úložiště statických souborů dostupné přes FTP; obsah se servíruje z domény
e-shopu pod cestou `/user/documents/…`.

Doporučená struktura:

```
/user/documents/multipack/
├── multipack.js          # logika konfigurátoru
├── multipack.css         # styly konfigurátoru
└── img/
    ├── placeholder.svg   # zástupný obrázek prázdného slotu
    └── cart.svg          # ikony, pokud je nechcete inline
```

Výsledné veřejné URL:

```
https://www.example.cz/user/documents/multipack/multipack.js
https://www.example.cz/user/documents/multipack/multipack.css
```

**Vlastní podadresář použijte vždy.** Kořen `/user/documents/` bývá na starších e-shopech
smetiště po předchozích dodavatelích a je snadné omylem přepsat cizí soubor.

Limity, se kterými počítejte:

- Je to **jen statické úložiště** — žádné PHP, žádné SSR, žádné přepisování cest. Vše, co doplněk
  dělá, musí zvládnout prohlížeč.
- Nahrání se **neprojeví okamžitě** — soubory jdou přes CDN vrstvu Shoptetu s dlouhým TTL.
  Proto cache busting v §3.3.
- Konkrétní limity velikosti souboru a povolené přípony se mezi verzemi Shoptetu liší —
  ověřte si je v aktuální dokumentaci Shoptetu, než tam pošlete 500kB bundle.
- FTP nemá verzování ani rollback. Držte soubory v gitu na své straně a na FTP je jen deployujte.

### 2.2 Vlastní CDN (alternativa)

Nic vám nebrání hostovat assety u sebe (vlastní CDN, S3+CloudFront, Netlify…):

```html
<script src="https://cdn.vase-agentura.cz/multipack/1.4.2/multipack.js" defer></script>
```

Kdy to dává smysl:

- máte build pipeline (bundler, TypeScript, framework) a nechcete commitovat výstupy přes FTP,
- spravujete stejný doplněk na víc e-shopech a chcete jeden zdroj pravdy,
- chcete immutable verzování v cestě (`/1.4.2/`) místo `?v=` parametru.

Co si ohlídat:

- **Dostupnost.** Váš CDN je nově SPOF pro e-shop klienta. Když spadne, konfigurátor se nevykreslí.
- **CORS pro assety.** `<script src>` a `<link rel=stylesheet>` CORS neřeší, ale pokud budete
  cokoli načítat `fetch`em, musí to váš CDN povolit.
- **Content Security Policy.** Pokud si e-shop CSP nastavuje, doménu je nutné povolit.
- **Mixed content.** Jen HTTPS.

Naše API (`https://shoptet.webotvurci.cz`) volejte přímo z prohlížeče — proxovat ho přes vlastní
backend není potřeba (viz §8.2).

---

## 3. Registrace assetů v administraci Shoptetu

Shoptet umožňuje vložit vlastní HTML do hlavičky a do patičky **každé stránky e-shopu**.
V administraci to najdete pod vzhledem e-shopu jako **HTML vložky / HTML kód**
(přesný název položky menu se mezi verzemi administrace liší) — jsou tam dvě textová pole:
jedno se vkládá před `</head>`, druhé před `</body>`.

### 3.1 Hlavička — CSS

```html
<!-- Multipack – konfigurátor balíčků -->
<link rel="stylesheet" href="/user/documents/multipack/multipack.css?v=1.00">
```

Používejte **relativní cestu** (`/user/documents/…`), ne absolutní s doménou. E-shop může běžet
na víc doménách (jazykové mutace, testovací doména `…myshoptet.com`) a absolutní URL by je rozbila.

### 3.2 Patička — JS

```html
<!-- Multipack – konfigurátor balíčků -->
<script src="/user/documents/multipack/multipack.js?v=1.00" defer></script>
```

`defer` používejte i v patičce:

- skript se stáhne paralelně s parsováním dokumentu,
- spustí se až po dokončení parsování, takže `.content-inner` i `shoptet.*` už existují,
- neblokuje rendering, takže nezhoršíte LCP.

Uvnitř skriptu se stejně navažte na `DOMContentLoaded` (nebo zkontrolujte `document.readyState`) —
pokud by někdo `defer` odstranil nebo skript vložil jinam, kód se nerozbije:

```js
function boot() { /* … init konfigurátoru … */ }

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
```

> **Pozor:** HTML vložky se aplikují na **všechny stránky e-shopu**, včetně košíku a objednávky.
> Skript proto musí sám poznat, jestli má na dané stránce co dělat (typicky: „je v obsahu
> shortcode?"), a jinak se okamžitě ukončit. Nikdy nedělejte těžkou práci nebo API volání
> „pro jistotu" na každém pageview.

### 3.3 Cache busting parametrem `?v=`

Soubory z `/user/documents/` jdou přes CDN a browser cache s dlouhým TTL. Bez změny URL se nová
verze nemusí projevit hodiny a klient bude tvrdit, že „jste nic nenasadili".

Řešení: při **každé** změně souboru bumpněte verzi v HTML vložce.

```html
<link rel="stylesheet" href="/user/documents/multipack/multipack.css?v=1.03">
<script src="/user/documents/multipack/multipack.js?v=1.03" defer></script>
```

Praktická doporučení:

- **Verzujte JS a CSS společně** jedním číslem. Rozjeté verze (CSS `1.02`, JS `1.07`) jsou
  klasický zdroj „u mě to vypadá jinak" — přesně tenhle rozjezd se v praxi na živých nasazeních
  objevuje pravidelně.
- Ideálně použijte **hash obsahu** (`?v=8f3ac1`) generovaný buildem, ne ručně psané číslo.
- Deploy je tedy vždy dvoukrokový: nahrát soubor na FTP **a** upravit HTML vložku.
  Když zapomenete na druhý krok, nic se nestane — a to je ta nejhorší varianta.
- Při hostování na vlastní CDN můžete verzi dát do cesty (`/1.4.2/multipack.js`), pak je
  cache immutable a `?v=` nepotřebujete.

---

## 4. Založení stránky s konfigurátorem

Konfigurátor **nemá vlastní šablonu ani routu**. Renderuje se do obsahu běžné stránky.

1. V administraci Shoptetu založte novou **stránku** (Obsah → Stránky), např. `/kavovy-balicek/`.
2. Do WYSIWYG editoru napište shortcode **jako prostý text**:

   ```
   [w-multipack-ABC12]
   ```

3. Kolem shortcodu si můžete napsat libovolné marketingové HTML — nadpis, bullety, badge se
   slevou, fotky. Doplněk nahradí jen samotný shortcode, zbytek obsahu stránky zůstane.
4. Uložte a otevřete stránku na frontendu.

### 4.1 Jak skript shortcode najde

Shortcode je jen text v HTML stránky. Skript ho hledá v kontejneru obsahu:

```js
const SHORTCODE_RE = /\[w-multipack-([A-Z0-9]{5})\]/;

const host = document.querySelector('.content-inner') || document.body;
const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);

let node;
while ((node = walker.nextNode())) {
  const match = node.nodeValue.match(SHORTCODE_RE);
  if (!match) continue;

  const mount = document.createElement('div');
  mount.className = 'wt-multipack';
  node.parentNode.replaceChild(mount, node);   // nahradíme JEN textový uzel se shortcodem
  init(mount, 'w-multipack-' + match[1]);
  break;
}
```

Dvě věci, na kterých záleží:

- **Nahrazujte textový uzel, ne `innerHTML` celého kontejneru.** Přepis
  `contentInner.innerHTML = contentInner.innerHTML.replace(…)` funguje, ale zabije všechny event
  listenery a stav všeho ostatního uvnitř — jiných doplňků i nativních Shoptet komponent.
  Tuhle chybu dělá starší referenční implementace a stojí za částí konfliktů z §8.4.
- **Shortcode je case-sensitive.** Vygenerovaný kód má vždy velká písmena a číslice
  (`[A-Z0-9]{5}`). `[w-multipack-abc12]` se nenajde.

### 4.2 Shortcode nemusí být jen na stránce

Shortcode funguje **kdekoli, kde se renderuje uživatelský obsah**:

- statická stránka (nejčastější),
- článek v blogu,
- popis kategorie,
- textový blok na homepage,
- v některých šablonách i rozšířený popis produktu.

Praktické důsledky:

- **Neváhejte se na `pageType`.** Statické stránky mají v dataLayeru `pageType: "article"`, ale
  kategorie, homepage a článek mají jiný. Podmínkou pro spuštění ať je **přítomnost shortcodu**,
  ne typ stránky.
- **Počítejte s víc shortcody na jedné stránce.** Pokud chcete podporovat dvě konfigurace vedle
  sebe, iterujte přes všechny nálezy a každý mountujte zvlášť (a nesdílejte mezi nimi globální
  stav). Starter v tomhle repu zpracovává jen první výskyt — pokud vám to stačí, zdokumentujte
  to klientovi, ať shortcody nemnoží.
- **Skrytí sidebaru / H1** na landing page řešte CSS navázaným na ID stránky, které Shoptet
  dává do `body` (`body.id-123 .sidebar { display: none }`). Je to volitelný kosmetický krok,
  ne součást integrace.

---

## 5. Odkud frontend bere kontext

Doplněk nemá vlastní konfigurační objekt. Vše potřebné je ve **Shoptet dataLayeru**, což je
oficiální a stabilní rozhraní Shoptetu.

| Hodnota | Co s ní | Poznámka |
|---|---|---|
| `projectId` | jde do cesty URL obou endpointů | číslo, identifikuje e-shop |
| `currency` | vybírá klíč `price_<CODE>` v odpovědi | `"CZK"`, `"EUR"`, … |
| `currencyInfo` | formátování cen | `symbol`, `symbolLeft`, `decimalSeparator`, `thousandSeparator`, `priceDecimalPlaces` |
| `customer.priceListId` | volitelný poslední segment GET URL | **může chybět nebo být `null`** |
| `pageType` | volitelně pro ladění | nepoužívejte jako podmínku spuštění (viz §4.2) |

Čtení s fallbacky:

```js
function getShoptetContext() {
  // 1) oficiální helper Shoptetu
  if (typeof getShoptetDataLayer === 'function') {
    const data = getShoptetDataLayer();
    if (data) return data;
  }
  // 2) fallback: syrové pole dataLayer
  if (Array.isArray(window.dataLayer)) {
    const entry = window.dataLayer.find(
      (item) => item && item.shoptet && item.shoptet.projectId !== undefined
    );
    if (entry) return entry.shoptet;
  }
  return {};
}

const ctx = getShoptetContext();

const projectId = ctx.projectId;                 // 123456
const currency  = ctx.currency || 'CZK';         // "CZK"
const priceKey  = 'price_' + currency;           // "price_CZK"

// priceListId MŮŽE být null / undefined – pak se poslední segment URL vynechá.
const rawPriceList = ctx.customer && ctx.customer.priceListId;
const priceListId  = Number.isInteger(rawPriceList) ? rawPriceList : null;

if (!projectId) {
  // dataLayer nedorazil – nemá smysl volat API, vypište diskrétní chybu a skončete
  return;
}

const base = 'https://shoptet.webotvurci.cz/eshop-endpoints/' + projectId + '/multipack';
const url  = base + '/configuration-products/w-multipack-ABC12'
           + (priceListId !== null ? '/' + priceListId : '');

const res = await fetch(url, {
  headers: { Accept: 'application/json' },
  credentials: 'omit',
});
```

> **Nejčastější chyba integrace:** `priceListId ?? null` vložené přímo do šablonového řetězce.
> V URL vznikne literál `/null` a endpoint vrátí **HTTP 500**. Widget pak tiše nenaběhne a na
> stránce zůstane viditelný holý shortcode. Na některých e-shopech dataLayer vrací `priceListId: 1`
> i pro nepřihlášené zákazníky, takže se to při vývoji vůbec nemusí projevit — a rozbije se to
> až na e-shopu klienta. **Když `priceListId` není celé číslo, segment prostě vynechte.**

Formátování cen berte také z dataLayeru, ne natvrdo:

```js
const info = ctx.currencyInfo || {};
function formatPrice(value) {
  const decimals = typeof info.priceDecimalPlaces === 'number' ? info.priceDecimalPlaces : 2;
  const parts = value.toFixed(decimals).split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, info.thousandSeparator || ' ');
  const num = parts.join(info.decimalSeparator || ',');
  return info.symbolLeft ? (info.symbol || '') + ' ' + num : num + ' ' + (info.symbol || '');
}
// 779.45 → "779,45 Kč" nebo "779 Kč" podle nastavení e-shopu
```

Je to detail, na který se snadno zapomene: widget pak zobrazuje `779,45 Kč` na e-shopu, který
všude jinde píše `779 Kč`. Zákazník si toho nevšimne, klient na první schůzce ano.

---

## 6. Vložení do košíku

Backend vrátí z `POST /product-set` **kód** nově vytvořeného produktu typu *product set*
(v našem příkladu `WT-SET-00042`). Ten kód vložte do košíku **nativní funkcí Shoptetu**:

```js
function addSetToCart(code, amount) {
  const ok = typeof shoptet !== 'undefined'
    && shoptet.cartShared
    && typeof shoptet.cartShared.addToCart === 'function';

  if (!ok) {
    // Shoptet API není k dispozici (jiná verze šablony, chyba v načtení skriptů e-shopu)
    showError('Košík se nepodařilo otevřít, zkuste stránku načíst znovu.');
    return false;
  }

  shoptet.cartShared.addToCart({ productCode: code, amount: amount });
  return true;
}
```

**Proč nativní funkce a ne vlastní `fetch` na cart endpoint:**

1. **CSRF.** Shoptet chrání košíkové akce tokenem, který se rotuje. Přímé volání
   `/action/Cart/addCartItem/` vám ochrana zablokuje. `shoptet.cartShared.addToCart()` token
   dodá za vás.
2. **Přepočet košíku.** Nativní funkce po přidání aktualizuje mezisoučet, dopravu zdarma,
   dárky, slevové mechaniky a widget košíku v hlavičce. Vlastní request tohle neudělá a
   zákazník uvidí nesouhlasící čísla.
3. **UI feedback.** Šablona zobrazí standardní potvrzovací modal / notifikaci „přidáno do košíku".
   Zákazník dostane to, co zná ze zbytku e-shopu, a vy nemusíte nic stavět.
4. **Odolnost proti změnám.** Interní cart endpointy Shoptetu se můžou změnit, veřejné
   `shoptet.cartShared` je součást šablonového API.

Pokud potřebujete na přidání zareagovat (např. zavřít konfigurátor, poslat GA4 event),
poslouchejte Shoptet DOM eventy — např. `ShoptetDOMCartContentLoaded` — místo abyste si stavěli
vlastní callback.

---

## 7. Checklist ověření nasazení

Všechno kontrolujte v DevTools na **testovací konfiguraci**, ne na ostré.

**Načtení assetů**

- [ ] Network → filtr `multipack`: `multipack.css` i `multipack.js` vrací **200** (ne 404, ne 304 na starou verzi).
- [ ] URL obou souborů obsahuje aktuální `?v=`.
- [ ] Skript se načítá jen jednou (žádný duplicitní `<script>` z jiné HTML vložky).

**Mount**

- [ ] Na stránce s konfigurátorem **není vidět holý text** `[w-multipack-ABC12]`.
- [ ] V DOM existuje mount element konfigurátoru a zbytek obsahu stránky zůstal nedotčený (obrázky, odkazy, jiné doplňky).
- [ ] Console je čistá — žádné `Uncaught`, žádné vaše `console.log` s dumpem API odpovědi.

**Načtení konfigurace**

- [ ] Network: **právě jeden** `GET …/configuration-products/w-multipack-ABC12[/…]` → 200.
- [ ] URL neobsahuje `/null` ani `/undefined`.
- [ ] Odpověď obsahuje `product_count`, `discount`, `list_mode`, `categories[]`.
- [ ] Počet slotů v UI odpovídá `product_count`, nabídka ve slotech odpovídá `list_mode`.
- [ ] Zkuste totéž jako **přihlášený zákazník s cenovou hladinou** — v URL přibude `/…`, ceny se změní.

**Výběr produktů**

- [ ] Během výběru neproběhne **žádný** síťový request (vše je v paměti z prvního GETu).
- [ ] Orientační cena sedí: součet vybraných × `(1 − discount/100)`.
  Pro „Kávový balíček": 289 + 329 + 299 = 917 Kč, po 15 % → **779,45 Kč**.
- [ ] Tlačítko do košíku je nedostupné, dokud není vybráno přesně `product_count` produktů.
- [ ] Formát ceny odpovídá zbytku e-shopu (desetinná místa, oddělovače, pozice symbolu).

**Přidání do košíku (TESTOVACÍ konfigurace!)**

- [ ] Klik → Network: `OPTIONS` (preflight) + `POST …/product-set` → 200 nebo 201.
- [ ] Request body obsahuje `shortcode` bez hranatých závorek a `codes` (kódy variant) v **pořadí slotů**, neseřazené.
- [ ] Odpověď obsahuje `code`, `price`, `products[]`.
- [ ] Zobrazená závazná cena = `price` z odpovědi (ne váš lokální výpočet).
- [ ] Košík v hlavičce se aktualizoval, položka je v košíku, cena sedí.
- [ ] Opakovaný rychlý dvojklik na tlačítko nevytvoří dvě položky (viz single-flight guard).
- [ ] Objednávku dokončete a zkontrolujte, že se sada správně propsala do objednávky.

**Napříč**

- [ ] Mobil (skutečné zařízení nebo device toolbar): sloty, stepper i tlačítko jsou použitelné.
- [ ] Throttling „Slow 4G": mezi načtením stránky a vykreslením konfigurátoru je vidět loading stav, ne prázdno.
- [ ] Vypnutá síť po načtení stránky: klik na tlačítko zobrazí chybu, ne zaseknutý spinner.
- [ ] Přepnutí měny (pokud e-shop má víc měn): ceny se přepočítají, `price_<CODE>` klíč sedí.

---

## 8. Řešení potíží

### 8.1 Konfigurátor se nevykreslí a na stránce je vidět holý shortcode

Postupujte odshora:

**a) Skript se vůbec nenačetl.**
Network → filtr `multipack.js`. 404 = špatná cesta (překlep v `/user/documents/…`, soubor nahraný
o adresář jinam). Žádný request = HTML vložka není uložená, nebo je uložená jen pro jinou
jazykovou mutaci / doménu e-shopu.

**b) WYSIWYG shortcode rozbil.**
Nejčastější příčina. Otevřete zdrojový kód stránky (`Ctrl+U`) a najděte `w-multipack`.
Typické nálezy:

| Co v HTML uvidíte | Co se stalo | Řešení |
|---|---|---|
| `&#91;w-multipack-ABC12&#93;` | editor převedl hranaté závorky na entity | přepsat v HTML režimu editoru |
| `[w-multipack-<span>ABC12</span>]` | editor rozbil text na víc uzlů (typicky po copy-paste z Wordu) | smazat, napsat ručně jako prostý text |
| `[w-multipack-ABC12]` s `&nbsp;` uvnitř | nezlomitelná mezera z formátování | smazat a napsat znovu |
| `[w-multipack-abc12]` | malá písmena | shortcode je case-sensitive, `[A-Z0-9]{5}` |

Spolehlivý postup: v editoru přepnout do režimu zdrojového kódu, shortcode napsat ručně na
samostatný řádek, uložit, zkontrolovat v `Ctrl+U`.

**c) Shortcode nesedí na žádnou konfiguraci.**
GET vrací **404** s tělem `"Configuration not found."` (pozor, je to holý JSON string, ne objekt —
`res.json()` vrátí string, ne `{message: …}`). Znamená to, že dvojice `projectId` + `shortcode`
neexistuje. Zkontrolujte, že v URL je shortcode **bez hranatých závorek** a že testujete na tom
e-shopu, kde je konfigurace založená.

**d) GET vrací 500.**
Tělo `"Failed to get configuration products."`. Nejčastěji `/null` v URL (viz §5), méně často
dočasná nedostupnost Shoptet API při načítání měn e-shopu. Zkontrolujte URL, zkuste zavolat
endpoint bez posledního segmentu.

**e) Skript našel shortcode, ale spadl při renderu.**
Console → `Uncaught`. Typicky chybějící ošetření produktu s cenou `0` (produkt není v daném
ceníku), `null` v `url` nebo `default_category`, nebo `stock` očekávaný jako číslo — ono je to
**string** `"12.000"`.

### 8.2 CORS: proč to není váš problém

Naše API má CORS otevřený pro všechny origins a povoluje credentials. Server v odpovědi zrcadlí
konkrétní `Origin` requestu a přidá `Access-Control-Allow-Credentials: true`. Volat ho jde
z jakékoli domény, včetně vašeho lokálního `localhost:3000`. **Nemusíte stavět proxy.**

Když přesto uvidíte v konzoli CORS hlášku, je to skoro vždy jeden z těchhle případů:

- **Server vrátil 500.** Chybová odpověď někdy neprojde CORS middlewarem a prohlížeč vám místo
  „500" ukáže „blocked by CORS policy". Podívejte se na Network → skutečný status kód.
- **Překlep v URL** (jiná doména, `http` místo `https`, chybějící segment).
- **`credentials: 'include'`** ve vašem fetchi. Session pro Multipack nepotřebujete —
  používejte `credentials: 'omit'`, ušetříte si problémy s third-party cookies a SameSite.

Ještě jedna praktická poznámka: preflight se **necachuje**, takže každý `POST` s
`Content-Type: application/json` má dva round-tripy (`OPTIONS` + `POST`). Je to normální,
neoptimalizujte to na úkor čitelnosti kódu.

### 8.3 Konfigurátor se vykreslí, ale nejde přidat do košíku

- **`shoptet.cartShared` není definovaný** — váš skript běží dřív než šablonové skripty Shoptetu.
  Zkontrolujte `defer` a to, že jste v patičce, ne v hlavičce.
- **POST vrací 422** — počet kódů neodpovídá `product_count` (musí být **přesně** tolik),
  některý kód nepatří do konfigurace (v `separate_lists` do svého sloupce), nebo shortcode
  nemá požadovanou délku 17 znaků (`w-multipack-` + 5 znaků).
- **POST vrací 404 s tělem `"Create product-set failed."`** — to **není** neplatný shortcode,
  ale serverová chyba (výpadek Shoptet API, nedokončená instalace doplňku).
  Odlišíte ji od `"Configuration not found."` jen podle textu v těle. Ozvěte se nám.
- **Sada se přidá, ale košík se neaktualizuje** — nevoláte `shoptet.cartShared.addToCart()`,
  ale vlastní request. Viz §6.

### 8.4 Konflikty s jinými skripty šablony

- **Přepis `innerHTML` kontejneru obsahu.** Pokud váš (nebo cizí) skript přepíše
  `.content-inner.innerHTML`, zaniknou event listenery všeho uvnitř — včetně vašeho
  konfigurátoru, pokud je tam už namountovaný. Na e-shopech s víc doplňky od různých dodavatelů
  je to nejčastější příčina „ono to fungovalo a teď ne". Nahrazujte jen textový uzel se
  shortcodem (§4.1) a mount si držte jako referenci, ne jako selektor.
- **Pořadí HTML vložek.** Všechny doplňky v patičce sdílí jedno textové pole. Když někdo přidá
  skript, který hodí výjimku, může zabít vykonání toho, co je pod ním. Držte svůj `<script>`
  co nejvýš a kód mějte v `try/catch` na úrovni initu.
- **jQuery pluginy šablony** (slick, swiper, lightbox) se váží na prvky při načtení stránky.
  Když do DOM vložíte konfigurátor později, na jeho obsah se nenavážou — a naopak, když
  konfigurátor vloží do stránky `<img>` do galerie, lightbox o něm neví. Buď plugin reinicializujte,
  nebo se do jeho scope netrefujte.
- **Globální CSS.** Nestylujte holé selektory (`h2`, `.rating-star`, `select`, `html`) —
  přepíšete je na celém e-shopu. Vše zanořte pod kořenovou třídu konfigurátoru
  (`.wt-multipack …`). Stejně tak `scroll-behavior`, `max-width` na kontejnerech obsahu apod.
  patří dovnitř widgetu, ne do `:root`.
- **Dvojí načtení skriptu.** Když je `<script>` omylem ve dvou HTML vložkách, konfigurátor se
  namountuje dvakrát a POST se odešle dvakrát. Ochrana: na začátku initu nastavte příznak
  (`if (window.__wmMultipackLoaded) return; window.__wmMultipackLoaded = true;`).

---

## Kam dál

- [03-api-reference.md](./03-api-reference.md) — kompletní kontrakt obou endpointů, všechna pole, chybové stavy.
- [04-vlastni-frontend.md](./04-vlastni-frontend.md) — jak si postavit vlastní UI nad tímhle API.
- [../examples/starter/README.md](../examples/starter/README.md) — funkční startovací implementace k rozebrání.
