# Multipack – starter widget

Funkční ukázková implementace frontendu doplňku **Sestav si vlastní balíček** pro Shoptet
Premium. Zákazník si na stránce e-shopu poskládá balíček z několika produktů, vidí orientační
cenu se slevou a jedním kliknutím ho vloží do košíku.

Doplněk je **headless** – backend nabízí dva veřejné endpointy a nic víc. Jak bude widget
vypadat a chovat se, je čistě na vás. Tenhle starter je **odrazový můstek, ne povinný základ**:
klidně z něj vezměte jen volání API a zbytek napište po svém (React, Vue, jQuery, cokoliv).
Jediné, co musíte dodržet, je [kontrakt s API](../../docs/03-api-reference.md).

**Co starter umí**

- Vanilla ES6+, žádné závislosti, žádný build step – nahrajete dva soubory a jedete.
- Funguje pro **2 až 5 slotů** (řídí se hodnotou `product_count` z konfigurace). Autoritou je
  vždycky `product_count`; kdyby API vrátilo hodnotu mimo rozsah 2–5, má starter bezpečnostní
  fallback – počet odvodí z `column_number`, jinak použije 2. V běžném provozu nenastane.
- Podporuje oba režimy seznamů: `same_lists` (společná nabídka do všech slotů)
  i `separate_lists` (každý slot má vlastní pojmenovanou nabídku).
- Ceny podle aktivní měny a ceníku přihlášeného zákazníka (`priceListId` z dataLayeru).
- Stav načítání i chyby s tlačítkem „Zkusit znovu" – zákazník nikdy neuvidí holý shortcode.
- Escapování všech dat z API, ošetřený dvojklik, přístupnost (labely, `aria-live`, focus stavy).

**Soubory**

| Soubor | K čemu je |
|---|---|
| [`multipack.js`](multipack.js) | Celý widget – konfigurace, texty, logika, render |
| [`multipack.css`](multipack.css) | Styly, vše zanořené pod `.wt-multipack` |
| [`shoptet-head.html`](shoptet-head.html) | Vložka do hlavičky (registrace CSS) |
| [`shoptet-body.html`](shoptet-body.html) | Vložka do patičky (registrace JS) |

---

## Nasazení ve 4 krocích

### 1. Upravte konfiguraci

Na začátku [`multipack.js`](multipack.js) jsou dva bloky – `MULTIPACK_CONFIG` (technické
nastavení) a `MULTIPACK_TEXTS` (všechny texty pro zákazníka). Minimálně doplňte shortcode
vaší konfigurace z administrace doplňku:

```js
const MULTIPACK_CONFIG = {
    baseUrl: 'https://shoptet.webotvurci.cz',
    shortcode: 'w-multipack-ABC12',   // ← váš shortcode, bez hranatých závorek
    contentSelector: '.content-inner',
    // …
};
```

> `shortcode` z configu je jen výchozí hodnota. Když do stránky vložíte
> `[w-multipack-ABC12]`, vyhrává ID ze stránky – jedním nahraným skriptem tak obsloužíte
> libovolný počet stránek s různými konfiguracemi.
>
> Ve stránce se shortcode hledá **case-sensitive** ve tvaru, který generuje backend:
> prefix + přesně 5 znaků `[A-Z0-9]`. Navíc starter přijímá i **holé `[w-multipack]`**
> bez ID a použije na něj `MULTIPACK_CONFIG.shortcode` – to je konvence tohohle starteru,
> ne součást kontraktu API (administrace doplňku vždy vydá shortcode i s ID).

Zástupný obrázek prázdného slotu je ve výchozím stavu neutrální inline SVG, takže starter
funguje bez dalších souborů. Až budete chtít vlastní, nahrajte ho na FTP a přepište
`placeholderImage` na jeho cestu (např. `/user/documents/multipack/placeholder.svg`).

### 2. Nahrajte soubory na FTP

`multipack.js` i `multipack.css` nahrajte do `/user/documents/multipack/` na FTP e-shopu.
Adresář `/user/documents/` je veřejně dostupný, takže soubory pak najdete na
`https://www.example.cz/user/documents/multipack/multipack.js`.

### 3. Zaregistrujte assety v HTML vložkách

Shoptet administrace → **Vzhled a obsah → Editor vzhledu → HTML kód**. Obsah
[`shoptet-head.html`](shoptet-head.html) vložte do sekce HEAD a obsah
[`shoptet-body.html`](shoptet-body.html) do sekce BODY:

```html
<!-- HEAD -->
<link rel="stylesheet" href="/user/documents/multipack/multipack.css?v=1.0.0">

<!-- BODY -->
<script src="/user/documents/multipack/multipack.js?v=1.0.0" defer></script>
```

Parametr `?v=` je ruční cache busting – **po každé změně souboru ho zvyšte**, jinak
prohlížeči zůstane stará verze.

### 4. Založte stránku se shortcodem

Shoptet administrace → **Obsah → Stránky** → nová stránka (např. `/balicek/`). Do jejího
obsahu vložte shortcode z administrace doplňku jako obyčejný text:

```
[w-multipack-ABC12]
```

Kolem shortcodu můžete mít libovolný marketingový obsah – widget nahradí **jen ten
shortcode**, zbytek stránky zůstane netknutý. Hotovo: otevřete stránku a konfigurátor
se vykreslí.

---

## Co budete chtít upravit

| Kde | Co se tím mění | Typicky |
|---|---|---|
| `MULTIPACK_CONFIG` v `multipack.js` | Shortcode, selektor obsahu, varianta obrázků na CDN, práh skladu, maximální množství, měnové fallbacky, `debug` | Vždy – aspoň shortcode |
| `MULTIPACK_TEXTS` v `multipack.js` | Všechny texty viditelné zákazníkovi včetně pluralizace a přístupnostních popisků | Skoro vždy – tón hlasu e-shopu |
| Proměnné `--wtm-*` na `.wt-multipack` v `multipack.css` | Barvy, rádiusy, mezery, stíny. Primární barva se čte jako `var(--color-primary, …)`, takže na většině šablon sedne sama | Skoro vždy |
| Metody `render*()` v `multipack.js` | Samotný markup – `renderSlot()`, `renderCard()`, `renderSummary()`, `renderRating()`. Vrací HTML řetězce, mění se snadno | Když chcete jiný layout (dlaždice místo roletek, náhledy produktů, obrázková vizualizace balíčku) |
| Zbytek `multipack.css` | Rozvržení mřížky slotů, karty, responzivní breakpointy | Podle šablony |

**Na co si dát pozor při úpravách**

- **Escapujte data z API.** Názvy produktů a kategorií zadává provozovatel e-shopu.
  Ve starteru jde všechno přes helper `esc()` – když přidáte vlastní markup, použijte ho taky.
- **Nestylujte podle textu.** Prázdný slot poznáte podle atributu `data-empty`, ne podle
  `alt="Vyberte produkt"` – jinak vám lokalizace tiše rozbije CSS.
- **Nechte selektory pod `.wt-multipack`.** Widget běží uvnitř cizí šablony; globální
  pravidla by rozbila zbytek e-shopu.
- **Ceny z listingu jsou orientační.** Závazná je až `price` z odpovědi
  `POST /product-set`, viz [API reference](../../docs/03-api-reference.md).
- **Do košíku jen přes `shoptet.cartShared.addToCart()`.** Vlastní `fetch` na košíkové
  akce Shoptetu blokuje CSRF ochrana.

---

## Jak to funguje uvnitř

```
DOMContentLoaded
   └─ Multipack.init()
        ├─ mount()               najde [w-multipack-…] v .content-inner a nahradí
        │                        JEN ten shortcode elementem <div class="wt-multipack">
        ├─ readContext()         projectId, currency, currencyInfo, customer.priceListId
        │                        z Shoptet dataLayeru
        ├─ load()                GET …/configuration-products/{shortcode}[/{priceListId}]
        │    └─ applyConfiguration()  → product_count, discount, list_mode, kategorie
        └─ render()              sloty + shrnutí; stav drží instance, ne DOM

klik na „Vložit balíček do košíku"
   └─ submit()
        ├─ POST …/product-set   { shortcode, codes: [kódy variant v pořadí slotů] }
        └─ shoptet.cartShared.addToCart({ productCode: code, amount: quantity })
```

Pár rozhodnutí, která stojí za vysvětlení:

- **Mount přes dělení textového uzlu.** Shortcode se nahrazuje pomocí `splitText()`, ne
  přepsáním `innerHTML` celého obsahu stránky. Kdybyste přepsali `.content-inner`, přišli
  byste o event listenery a stav všeho ostatního, co v obsahu je (jiné doplňky, komponenty
  Shoptetu).
- **`priceListId` se do URL dává jen když existuje.** Literál `null` v cestě vrací HTTP 500;
  bez posledního segmentu endpoint normálně odpoví běžnými cenami.
- **Položky se klíčují kódem varianty (`code`), ne GUIDem.** Varianty jednoho produktu mají
  stejný GUID i název; widget je rozliší kódem a u stejných názvů ho připíše do závorky.
- **Kódy se posílají v pořadí slotů, neřazené.** Deduplikaci řeší backend sám a v režimu
  `separate_lists` musí kód na pozici N patřit do sloupce N + 1.
- **Stav je v instanci, ne v DOM.** Po výběru se překresluje jen karta příslušného slotu,
  posluchače jsou delegované na kořeni widgetu.

Příklad dat, se kterými widget pracuje (konfigurace pro tři sloty s kávou):

```jsonc
{ "data": {
  "product_count": 3,
  "discount": 15,
  "list_mode": "same_lists",
  "categories": [
    { "name": "Jednodruhová káva", "column_number": null, "products": [
      { "guid": "a1b2c3d4-0001-4000-9000-000000000001",
        "code": "KAVA-BR-250",
        "name": "Zrnková káva Brazílie 250 g",
        "url": "https://www.example.cz/zrnkova-kava-brazilie-250-g/",
        "image": "1021-1_zrnkova-kava-brazilie-250-g.jpg?ff=1&x=1024&y=768&q=85&ts=6b0c1d2e&sg=1a2b3c4d",
        "stock": "42.000", "rating": 4.6, "ratingCount": 18,
        "price_CZK": 289, "price_EUR": 11.56 }
    ]}
  ]
}}
```

---

## Co starter záměrně neřeší

Vynechali jsme věci, které jsou spíš doménou konkrétního e-shopu než ukázky:

- **Rozpad sady v košíku.** Sada je v košíku jeden produkt s vygenerovaným názvem.
  Rozepsat ji na jednotlivé položky jde – odpověď `POST /product-set` obsahuje pole
  `products` – ale je to zásah do šablony košíku.
- **Vstup z detailu produktu.** Banner „Přidat do balíčku" u konkrétních produktů
  s předvyplněním prvního slotu.
- **Vlastní cache konfigurace.** Endpoint neposílá `Cache-Control` ani `ETag`, takže
  u rozsáhlých konfigurací může dávat smysl výsledek cachovat na straně klienta.

---

## Další dokumentace

- [Integrace do Shoptetu](../../docs/02-integrace-do-shoptetu.md) – FTP, HTML vložky,
  založení stránky, dataLayer, práce s košíkem.
- [API reference](../../docs/03-api-reference.md) – oba endpointy, tvary odpovědí,
  chybové stavy, limity a gotchas.
