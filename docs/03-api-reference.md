# API reference — Multipack („Sestav si vlastní balíček")

Referenční popis veřejného HTTP API doplňku **Multipack** pro Shoptet Premium.
Dokument je určený vývojářům, kteří si nad tímto backendem staví **vlastní frontend**
(widget na stránce e-shopu). Popsané je celé rozhraní — nic dalšího z doplňku není
z prohlížeče volatelné.

Backend řeší: uložení konfigurace balíčku, seznam nabízených produktů s cenami
a vytvoření produktu typu *sada* (`product-set`) v Shoptetu.
Backend **neřeší**: UI konfigurátoru ani vložení do košíku — to je plně na frontendu.

---

## 1. Základní informace

### 1.1 Base URL

```
https://shoptet.webotvurci.cz
```

Všechny veřejné cesty mají tvar:

```
/eshop-endpoints/{projectId}/multipack/…
```

### 1.2 Identifikace e-shopu (`projectId`)

E-shop se identifikuje **výhradně číslem `{projectId}` v cestě URL**. Je to Shoptet
`projectId` (v administraci Shoptetu též „ID projektu"). Žádný jiný identifikátor
se neposílá.

Frontend ho bere ze standardního Shoptet dataLayeru, který je na každé stránce e-shopu:

```js
const shoptet = dataLayer.find((d) => d?.shoptet?.projectId !== undefined)?.shoptet;
const projectId = shoptet.projectId; // číslo, např. 123456
```

Ve stejném objektu je i vše ostatní, co se pro widget hodí:

| Klíč v dataLayeru | Použití |
|---|---|
| `shoptet.projectId` | segment `{projectId}` v URL |
| `shoptet.customer.priceListId` | volitelný segment `{priceListId}` (viz §2.2) |
| `shoptet.currency` | výběr správného klíče `price_{CODE}` z odpovědi |
| `shoptet.currencyInfo` | formátování ceny (symbol, oddělovače, počet desetinných míst) |

### 1.3 Identifikace konfigurace (`shortcode`)

Konkrétní balíček je identifikován **shortcodem**. Formát:

```
w-multipack-XXXXX
```

- prefix `w-multipack-` + 5 znaků `[A-Z0-9]`, **celkem vždy 17 znaků**
- v administraci doplňku se zobrazuje v hranatých závorkách (`[w-multipack-ABC12]`),
  protože v tomto tvaru ho provozovatel vkládá do obsahu stránky
- **do API se posílá bez hranatých závorek**

Frontend shortcode typicky najde v obsahu stránky (viz
[02-integrace-do-shoptetu.md](./02-integrace-do-shoptetu.md)) nebo ho má natvrdo
v konfiguraci widgetu.

Shortcode je unikátní v rámci jednoho e-shopu — vyhledání je vždy scopované
na `projectId`, takže stejný shortcode na jiném e-shopu je jiná konfigurace.

### 1.4 Autentizace a CORS

| Vlastnost | Stav |
|---|---|
| API klíč / token | **není** — endpointy jsou veřejné |
| CSRF token | **neposílá se** (endpointy běží mimo `web` middleware) |
| Cookies / session | pro funkci API nepotřebné |
| CORS | otevřený pro libovolný origin |
| Cachovací hlavičky (`ETag`, `Cache-Control` s TTL) | **neposílají se** |

CORS server odpovídá odzrcadlením konkrétní hlavičky `Origin` z požadavku
(`Access-Control-Allow-Origin: https://www.example.cz`) spolu s
`Access-Control-Allow-Credentials: true`. Volání z libovolné domény tedy projde.

**Doporučení: používejte `credentials: 'omit'`.** Session pro Multipack k ničemu není
a vyhnete se problémům s cookies třetích stran a `SameSite`.

```js
fetch(url, { credentials: 'omit', headers: { Accept: 'application/json' } });
```

Preflight (`OPTIONS`) se **necachuje** (`Access-Control-Max-Age: 0`), takže každý
`POST` s `Content-Type: application/json` znamená dva round-tripy. Počítejte s tím
při návrhu loading stavu.

Protože API neposílá validační hlavičky, **podmíněné požadavky nefungují**.
Konfiguraci si načtěte jednou při inicializaci widgetu a držte ji v paměti stránky;
opakované volání při každé interakci není potřeba (výběr produktů se počítá
čistě klientsky).

### 1.5 Přehled endpointů

| # | Metoda | Cesta | Účel |
|---|---|---|---|
| 1 | `GET` | `/eshop-endpoints/{projectId}/multipack/configuration-products/{shortcode}` | Načtení konfigurace a nabídky produktů |
| 1b | `GET` | `/eshop-endpoints/{projectId}/multipack/configuration-products/{shortcode}/{priceListId}` | Totéž s cenami z ceníku zákazníka |
| 2 | `POST` | `/eshop-endpoints/{projectId}/multipack/product-set` | Vytvoření (nebo dohledání) sady → `code` pro košík |

---

## 2. `GET /eshop-endpoints/{projectId}/multipack/configuration-products/{shortcode}[/{priceListId}]`

Vrátí kompletní konfiguraci balíčku i všechny nabízené produkty **v jedné odpovědi**.
Je to jediný požadavek, který widget při načtení stránky potřebuje.

### 2.1 Parametry (path)

| Parametr | Typ | Povinný | Popis |
|---|---|---|---|
| `projectId` | int | ano | Shoptet `projectId` (viz §1.2). Musí být číslo — nečíselná hodnota vede na chybu serveru. |
| `shortcode` | string | ano | Např. `w-multipack-ABC12`, **bez** hranatých závorek. |
| `priceListId` | int | ne | ID ceníku (cenové hladiny) přihlášeného zákazníka. Viz §2.2. |

Query parametry: **žádné.** Tělo požadavku: **žádné.**

### 2.2 Kdy poslat `priceListId`

Segment `priceListId` posílejte **jen tehdy, když má přihlášený zákazník přiřazený
ceník** — tedy když `dataLayer[].shoptet.customer.priceListId` obsahuje číslo.
Ceny v odpovědi pak odpovídají tomuto ceníku.

> ⚠️ **Nikdy do URL nedávejte literál `null`.** Naivní zápis
> `` `…/${priceListId ?? null}` `` vyrobí cestu končící `/null`, což není platná
> hodnota parametru a vede na chybu. Bez ceníku **segment jednoduše vynechte**:

```js
const base = `${BASE}/eshop-endpoints/${projectId}/multipack/configuration-products/${shortcode}`;
const url = priceListId ? `${base}/${priceListId}` : base;
```

Dvě další věci, které je potřeba o ceníku vědět:

- Pokud produkt v daném ceníku **není**, vrátí se jeho cena jako `0`. Frontend
  musí umět nulovou cenu ošetřit (skrýt produkt, zobrazit „cena na dotaz", …).
- `priceListId` ovlivňuje **pouze ceny v tomto výpisu**. Do výpočtu ceny sady
  v `POST /product-set` nevstupuje — viz §5.2.

### 2.3 Odpověď (`200 OK`)

Kořen odpovědi je obálka `{"data": { … }}`.

#### Kořenová úroveň

| Pole | Typ | Popis |
|---|---|---|
| `data.product_count` | int (2–5) | Kolik produktů musí zákazník vybrat. **Zdroj pravdy pro počet slotů.** |
| `data.discount` | int (1–100) | Sleva na celý balíček **v procentech**. |
| `data.list_mode` | string | `same_lists` \| `separate_lists` — viz níže. |
| `data.categories` | array | Kategorie (skupiny) nabízených produktů. Pole není prázdné. |

#### `list_mode`

| Hodnota | Význam | `column_number` v kategoriích |
|---|---|---|
| `same_lists` | Všechny sloty nabízejí **stejný** seznam produktů. Zákazník vybírá `product_count` produktů ze společné nabídky. | vždy `null` |
| `separate_lists` | Každý slot má **vlastní** nabídku. Zákazník vybírá právě 1 produkt do každého slotu. | `1` … `product_count` |

Praktický dopad na render:

- `same_lists` → vykreslete `product_count` slotů a do každého dejte **všechny**
  kategorie i produkty.
- `separate_lists` → seskupte `categories` podle `column_number` a slot *N*
  naplňte jen kategoriemi s `column_number === N`.

> **Počet slotů odvozujte vždy z `product_count`**, ne z počtu unikátních
> `column_number` — v režimu `same_lists` jsou všechna `column_number` `null`
> a nedají žádnou informaci.

#### `data.categories[]`

| Pole | Typ | Popis |
|---|---|---|
| `name` | string | Název kategorie zobrazený zákazníkovi (např. popisek `<optgroup>`). |
| `column_number` | int \| null | Číslo slotu 1…`product_count` v režimu `separate_lists`, jinak `null`. |
| `products` | array | Produkty v kategorii, minimálně 1. |

Pořadí prvků v `categories` **není garantované** — viz §5.1.

#### `data.categories[].products[]`

| Pole | Typ | Popis |
|---|---|---|
| `code` | string (max. 64 znaků) | Kód varianty produktu v e-shopu. **Jednoznačný identifikátor položky — tato hodnota se posílá do `POST /product-set` v poli `codes`.** |
| `guid` | string(36) | Shoptet GUID produktu, s pomlčkami. **Není jednoznačný** — varianty téhož produktu mají stejný `guid` a liší se jen `code` (viz §5.7). |
| `name` | string | Název produktu. |
| `url` | string \| null | Absolutní URL detailu produktu na e-shopu. |
| `image` | string \| null | **Pouze název souboru včetně query stringu**, ne URL. Sestavení viz §2.4. |
| `stock` | **string** | Skladová zásoba varianty `code`, např. `"42.000"`. Pozor — je to řetězec s desetinnou částí, ne číslo. |
| `rating` | float | Průměrné hodnocení 0–5. `0` znamená „nehodnoceno" (současně s `ratingCount: 0`). |
| `ratingCount` | int | Počet hodnocení. |
| `default_category` | object | Výchozí kategorie produktu v e-shopu — `{ guid, name, visible }`. Jednotlivá pole mohou být `null`. |
| `price_{CODE}` | float | Cena varianty `code`. **Dynamický klíč** — jeden pro každou měnu e-shopu (`price_CZK`, `price_EUR`, …). |

Ke klíčům `price_{CODE}`:

- Jsou generované z měn nastavených v e-shopu, takže se liší e-shop od e-shopu.
  **Nehardcodujte `price_CZK`** — vybírejte podle aktuální měny:
  `product['price_' + shoptet.currency]`.
- Ceny v neprimárních měnách jsou přepočtené kurzem e-shopu a zaokrouhlené
  na 2 desetinná místa.
- Hodnota může být `0` (produkt není v požadovaném ceníku, viz §2.2).

### 2.4 Sestavení URL obrázku

Pole `image` obsahuje jen název souboru na Shoptet CDN — **včetně query stringu
s podpisem** (`ff`, `x`, `y`, `q`, `ts`, `sg`). Query string se nesmí odstraňovat
ani znovu enkódovat, jinak CDN obrázek nevydá.

Výsledná URL:

```
https://cdn.myshoptet.com/usr/{hostname}/user/shop/{velikost}/{image}
```

| Část | Hodnota |
|---|---|
| `{hostname}` | hostname e-shopu — berte ho z pole `url` produktu (`new URL(product.url).hostname`), s fallbackem na `window.location.hostname` |
| `{velikost}` | velikostní varianta Shoptetu; referenční implementace používá `orig`, použitelné je i `big` |
| `{image}` | hodnota pole `image` beze změny |

```js
const imageUrl = (product) => {
  if (!product.image) return PLACEHOLDER_IMAGE;
  const host = product.url ? new URL(product.url).hostname : window.location.hostname;
  return `https://cdn.myshoptet.com/usr/${host}/user/shop/orig/${product.image}`;
};
```

Na testovacích doménách `*.myshoptet.com` a v jazykových mutacích se hostname stránky
a hostname v `product.url` můžou lišit — zdrojem pravdy je proto `product.url`.

Vždy počítejte s tím, že `image` může být `null` — mějte připravený placeholder.

### 2.5 Příklad — `curl`

```bash
# bez ceníku (nepřihlášený zákazník / zákazník bez cenové hladiny)
curl -H 'Accept: application/json' \
  'https://shoptet.webotvurci.cz/eshop-endpoints/123456/multipack/configuration-products/w-multipack-ABC12'

# s ceníkem č. 2
curl -H 'Accept: application/json' \
  'https://shoptet.webotvurci.cz/eshop-endpoints/123456/multipack/configuration-products/w-multipack-ABC12/2'
```

### 2.6 Plný příklad odpovědi — `same_lists`

Konfigurace „Kávový balíček": zákazník vybírá 3 libovolné produkty ze společné
nabídky, sleva 15 %.

```json
{
  "data": {
    "product_count": 3,
    "discount": 15,
    "list_mode": "same_lists",
    "categories": [
      {
        "name": "Jednodruhová káva",
        "column_number": null,
        "products": [
          {
            "guid": "a1b2c3d4-0001-4000-9000-000000000001",
            "code": "KAVA-BR-250",
            "name": "Zrnková káva Brazílie 250 g",
            "url": "https://www.example.cz/zrnkova-kava-brazilie-250-g/",
            "image": "1021-1_zrnkova-kava-brazilie-250-g.jpg?ff=1&x=1024&y=768&q=85&ts=6b0c1d2e&sg=1a2b3c4d",
            "stock": "42.000",
            "rating": 4.6,
            "ratingCount": 18,
            "default_category": {
              "guid": "b1000000-0001-4000-9000-000000000101",
              "name": "Jednodruhová káva",
              "visible": true
            },
            "price_CZK": 289,
            "price_EUR": 11.56
          },
          {
            "guid": "a1b2c3d4-0002-4000-9000-000000000002",
            "code": "KAVA-ET-250",
            "name": "Zrnková káva Etiopie 250 g",
            "url": "https://www.example.cz/zrnkova-kava-etiopie-250-g/",
            "image": "1022-1_zrnkova-kava-etiopie-250-g.jpg?ff=1&x=1024&y=768&q=85&ts=6b0c1d2f&sg=1a2b3c4d",
            "stock": "17.000",
            "rating": 4.9,
            "ratingCount": 31,
            "default_category": {
              "guid": "b1000000-0001-4000-9000-000000000101",
              "name": "Jednodruhová káva",
              "visible": true
            },
            "price_CZK": 329,
            "price_EUR": 13.16
          },
          {
            "guid": "a1b2c3d4-0003-4000-9000-000000000003",
            "code": "KAVA-KO-250",
            "name": "Zrnková káva Kolumbie 250 g",
            "url": "https://www.example.cz/zrnkova-kava-kolumbie-250-g/",
            "image": "1023-1_zrnkova-kava-kolumbie-250-g.jpg?ff=1&x=1024&y=768&q=85&ts=6b0c1d30&sg=1a2b3c4d",
            "stock": "8.000",
            "rating": 4.4,
            "ratingCount": 12,
            "default_category": {
              "guid": "b1000000-0001-4000-9000-000000000101",
              "name": "Jednodruhová káva",
              "visible": true
            },
            "price_CZK": 299,
            "price_EUR": 11.96
          },
          {
            "guid": "a1b2c3d4-0006-4000-9000-000000000006",
            "code": "KAVA-GU-250",
            "name": "Zrnková káva Guatemala 250 g",
            "url": "https://www.example.cz/zrnkova-kava-guatemala-250-g/",
            "image": "1026-1_zrnkova-kava-guatemala-250-g.jpg?ff=1&x=1024&y=768&q=85&ts=6b0c1d33&sg=1a2b3c4d",
            "stock": "0.000",
            "rating": 0,
            "ratingCount": 0,
            "default_category": {
              "guid": "b1000000-0001-4000-9000-000000000101",
              "name": "Jednodruhová káva",
              "visible": true
            },
            "price_CZK": 349,
            "price_EUR": 13.96
          }
        ]
      },
      {
        "name": "Směsi a bezkofeinová",
        "column_number": null,
        "products": [
          {
            "guid": "a1b2c3d4-0004-4000-9000-000000000004",
            "code": "SMES-ESP-250",
            "name": "Espresso směs 250 g",
            "url": "https://www.example.cz/espresso-smes-250-g/",
            "image": "1024-1_espresso-smes-250-g.jpg?ff=1&x=1024&y=768&q=85&ts=6b0c1d31&sg=1a2b3c4d",
            "stock": "126.000",
            "rating": 4.2,
            "ratingCount": 47,
            "default_category": {
              "guid": "b1000000-0002-4000-9000-000000000102",
              "name": "Kávové směsi",
              "visible": true
            },
            "price_CZK": 249,
            "price_EUR": 9.96
          },
          {
            "guid": "a1b2c3d4-0005-4000-9000-000000000005",
            "code": "KAVA-BEZ-250",
            "name": "Bezkofeinová 250 g",
            "url": "https://www.example.cz/bezkofeinova-250-g/",
            "image": "1025-1_bezkofeinova-250-g.jpg?ff=1&x=1024&y=768&q=85&ts=6b0c1d32&sg=1a2b3c4d",
            "stock": "35.000",
            "rating": 3.8,
            "ratingCount": 6,
            "default_category": {
              "guid": "b1000000-0002-4000-9000-000000000102",
              "name": "Kávové směsi",
              "visible": true
            },
            "price_CZK": 269,
            "price_EUR": 10.76
          }
        ]
      }
    ]
  }
}
```

### 2.7 Příklad odpovědi — `separate_lists`

Tatáž mechanika, ale každý slot má vlastní nabídku: 1× káva + 1× čokoláda + 1× sirup.
Produkty jsou pro přehlednost zkrácené — tvar polí je identický s §2.6.

```json
{
  "data": {
    "product_count": 3,
    "discount": 15,
    "list_mode": "separate_lists",
    "categories": [
      {
        "name": "Káva",
        "column_number": 1,
        "products": [
          {
            "guid": "a1b2c3d4-0001-4000-9000-000000000001",
            "code": "KAVA-BR-250",
            "name": "Zrnková káva Brazílie 250 g",
            "url": "https://www.example.cz/zrnkova-kava-brazilie-250-g/",
            "image": "1021-1_zrnkova-kava-brazilie-250-g.jpg?ff=1&x=1024&y=768&q=85&ts=6b0c1d2e&sg=1a2b3c4d",
            "stock": "42.000",
            "rating": 4.6,
            "ratingCount": 18,
            "default_category": {
              "guid": "b1000000-0001-4000-9000-000000000101",
              "name": "Jednodruhová káva",
              "visible": true
            },
            "price_CZK": 289,
            "price_EUR": 11.56
          }
        ]
      },
      {
        "name": "Čokoláda",
        "column_number": 2,
        "products": [
          {
            "guid": "a1b2c3d4-0007-4000-9000-000000000007",
            "code": "COKO-H70-100",
            "name": "Hořká čokoláda 70 % 100 g",
            "url": "https://www.example.cz/horka-cokolada-70-100-g/",
            "image": "1031-1_horka-cokolada-70-100-g.jpg?ff=1&x=1024&y=768&q=85&ts=6b0c1d34&sg=1a2b3c4d",
            "stock": "88.000",
            "rating": 4.7,
            "ratingCount": 22,
            "default_category": {
              "guid": "b1000000-0003-4000-9000-000000000103",
              "name": "Čokolády",
              "visible": true
            },
            "price_CZK": 129,
            "price_EUR": 5.16
          }
        ]
      },
      {
        "name": "Sirup",
        "column_number": 3,
        "products": [
          {
            "guid": "a1b2c3d4-0008-4000-9000-000000000008",
            "code": "SIRUP-KAR-250",
            "name": "Karamelový sirup 250 ml",
            "url": "https://www.example.cz/karamelovy-sirup-250-ml/",
            "image": "1041-1_karamelovy-sirup-250-ml.jpg?ff=1&x=1024&y=768&q=85&ts=6b0c1d35&sg=1a2b3c4d",
            "stock": "54.000",
            "rating": 0,
            "ratingCount": 0,
            "default_category": {
              "guid": "b1000000-0004-4000-9000-000000000104",
              "name": "Sirupy",
              "visible": true
            },
            "price_CZK": 149,
            "price_EUR": 5.96
          }
        ]
      }
    ]
  }
}
```

---

## 3. `POST /eshop-endpoints/{projectId}/multipack/product-set`

Odešle výběr zákazníka. Backend z něj v Shoptetu založí (nebo dohledá už existující)
produkt typu **sada** se zlevněnou cenou a vrátí jeho kód. Frontend pak tento kód
vloží do košíku standardními prostředky Shoptetu.

### 3.1 Požadavek

```
POST /eshop-endpoints/123456/multipack/product-set
Content-Type: application/json
Accept: application/json
```

```json
{
  "shortcode": "w-multipack-ABC12",
  "codes": ["KAVA-BR-250", "KAVA-ET-250", "KAVA-KO-250"]
}
```

| Pole | Typ | Povinné | Pravidla |
|---|---|---|---|
| `shortcode` | string | ano | Přesně **17 znaků** (`w-multipack-` + 5 znaků). Bez hranatých závorek. |
| `codes` | array | ano | **Přesně `product_count`** položek — ani víc, ani míň. **V pořadí slotů**, viz §3.2. |
| `codes[]` | string | ano | Kód varianty (`code`) tak, jak přišel z `GET`. |

Validace probíhá ve dvou kolech: nejdřív se ověří `shortcode` a dohledá konfigurace,
teprve pak se validuje `codes` (počet položek závisí na `product_count` nalezené
konfigurace). Při špatném `shortcode` tedy v odpovědi 422 uvidíte chybu jen
u `shortcode`, chyby v `codes` až v dalším pokusu.

U `codes` backend ověřuje, že:

- jich je přesně `product_count`,
- každý kód patří do nabídky této konfigurace,
- v režimu `separate_lists` patří kód na pozici *N* (od nuly) do sloupce *N + 1*.

Porušení kteréhokoli bodu vrátí `422` (§4.3). Hlídat tohle v UI je přesto odpovědnost
frontendu — zákazník nemá na 422 vůbec narazit.

Co se **nevaliduje**:

- **Dostupnost a viditelnost produktu si ohlídejte v UI** — viz §5.4.

#### Původní tvar s `guids`

Před zavedením kódů variant se výběr posílal jako pole GUIDů produktů. Tento tvar
funguje dál beze změny, ale **pro nové integrace ho nepoužívejte**:

```json
{
  "shortcode": "w-multipack-ABC12",
  "guids": [
    "a1b2c3d4-0001-4000-9000-000000000001",
    "a1b2c3d4-0002-4000-9000-000000000002",
    "a1b2c3d4-0003-4000-9000-000000000003"
  ]
}
```

- `guids[]` je GUID produktu, přesně **36 znaků**, `guids` má přesně `product_count` položek.
- **Z produktu s více variantami se do sady vždy dostane jeho první varianta** — i když je
  v administraci doplňku vybraná jiná. Konkrétní variantu přes `guids` prodat nejde.
- Pokud request obsahuje `codes`, pole `guids` se ignoruje.
- Duplicitní GUIDy jsou povolené — v sadě se sloučí do jedné položky s odpovídajícím množstvím.
- V režimu `separate_lists` platí i pro `guids` pořadí podle slotů (§3.2).

### 3.2 Posílejte `codes` v pořadí slotů — neřaďte je

Kódy posílejte **v pořadí slotů**, tak jak je zákazník vybral: první slot na pozici 0,
druhý na pozici 1 atd. **Neřaďte je.**

- **Deduplikaci řeší backend sám.** Klíč sady skládá ze **seřazených** kódů, takže
  stejná kombinace v jiném pořadí (`[A, B, C]` i `[C, B, A]`) vrátí tutéž sadu.
  Řazení na frontendu je zbytečné.
- **V režimu `separate_lists` na pořadí záleží.** Kód na pozici *N* musí patřit
  do sloupce *N + 1* — seřazené kódy by skončily ve špatných sloupcích a backend
  by vrátil `422`.

```js
// selection = kódy variant podle slotů, např. ['KAVA-BR-250', 'KAVA-ET-250', 'KAVA-KO-250']
body: JSON.stringify({ shortcode, codes: selection });
```

### 3.3 Odpověď — `201 Created` vs `200 OK`

| Kód | Význam |
|---|---|
| `201 Created` | Sada s tímto výběrem ještě neexistovala — byla právě vytvořena v Shoptetu. |
| `200 OK` | Sada se stejnou kombinací kódů (v libovolném pořadí) už existuje — vrací se uložená. |

**Tvar těla je v obou případech identický** a pro frontend se s nimi zachází stejně —
stačí tedy testovat `response.ok`. Rozlišení má význam nanejvýš pro analytiku.

Odpověď **není** obalená do `data`:

| Pole | Typ | Popis |
|---|---|---|
| `code` | string | Kód varianty vytvořeného produktu-sady v Shoptetu. **Tohle se předává do košíku.** |
| `price` | float | Finální cena sady po slevě, v základní měně e-shopu, na 2 desetinná místa. **Závazná hodnota** — viz §5.2. |
| `products` | array | Rozpis položek sady, v pořadí odeslaných `codes`. Hodí se pro potvrzovací obrazovku nebo rozpad v košíku. |
| `products[].code` | string \| null | Kód varianty produktu v e-shopu. |
| `products[].name` | string | Název produktu. |
| `products[].image` | string \| null | Opět **jen název souboru** — URL se skládá stejně jako v §2.4. |

### 3.4 Plný příklad

Požadavek (výběr 289 + 329 + 299 Kč = 917 Kč, sleva 15 %):

```bash
curl -i -X POST \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json' \
  -d '{
        "shortcode": "w-multipack-ABC12",
        "codes": ["KAVA-BR-250", "KAVA-ET-250", "KAVA-KO-250"]
      }' \
  'https://shoptet.webotvurci.cz/eshop-endpoints/123456/multipack/product-set'
```

Odpověď `201 Created`:

```json
{
  "code": "WT-SET-00042",
  "price": 779.45,
  "products": [
    {
      "code": "KAVA-BR-250",
      "name": "Zrnková káva Brazílie 250 g",
      "image": "1021-1_zrnkova-kava-brazilie-250-g.jpg?ff=1&x=1024&y=768&q=85&ts=6b0c1d2e&sg=1a2b3c4d"
    },
    {
      "code": "KAVA-ET-250",
      "name": "Zrnková káva Etiopie 250 g",
      "image": "1022-1_zrnkova-kava-etiopie-250-g.jpg?ff=1&x=1024&y=768&q=85&ts=6b0c1d2f&sg=1a2b3c4d"
    },
    {
      "code": "KAVA-KO-250",
      "name": "Zrnková káva Kolumbie 250 g",
      "image": "1023-1_zrnkova-kava-kolumbie-250-g.jpg?ff=1&x=1024&y=768&q=85&ts=6b0c1d30&sg=1a2b3c4d"
    }
  ]
}
```

Opakované odeslání téže kombinace kódů (i v jiném pořadí) vrátí `200 OK` s naprosto
stejným tělem.

### 3.5 Latence a dvojité odeslání

Vytvoření sady probíhá **synchronně** a zahrnuje několik sériových volání Shoptet API
(založení produktu, přiřazení obrázku, naplnění položek sady). Reálná doba odpovědi
je řádově **stovky milisekund až jednotky sekund**.

Z toho plyne:

- Tlačítko „Do košíku" hned po kliknutí **zablokujte** a zobrazte loading stav.
- Zabraňte dvojitému odeslání. Druhé volání se stejnou kombinací kódů vrátí `200`
  s toutéž sadou (nic se nerozbije), ale zbytečně zdržuje.
- Nevolejte endpoint spekulativně při každé změně výběru — pouze při skutečném
  potvrzení zákazníkem.

---

## 4. Chybové stavy

### 4.1 Přehled

| Endpoint | Kód | Tělo | Kdy nastane |
|---|---|---|---|
| `GET` konfigurace | `404` | `"Configuration not found."` (holý JSON **string**) | Pro danou kombinaci `projectId` + `shortcode` neexistuje konfigurace. |
| `GET` konfigurace | `500` | `"Failed to get configuration products."` (holý JSON string) | Interní chyba — např. nedostupné Shoptet API při načítání měn, neexistující e-shop, poškozená produktová data. |
| `POST` product-set | `422` | Objekt s chybami validace, viz §4.3 | `shortcode` nemá 17 znaků; `codes` nemá přesně `product_count` položek; některý kód nepatří do konfigurace nebo v `separate_lists` do svého sloupce. U původního tvaru s `guids` navíc GUID, který nemá 36 znaků. |
| `POST` product-set | `404` | `"Configuration not found."` (holý JSON string) | `shortcode` neodpovídá žádné konfiguraci daného e-shopu. |
| `POST` product-set | `404` | `"Create product-set failed."` (holý JSON string) | **Jakákoli jiná chyba** — neznámý GUID (u `guids`), selhání Shoptet API, nedokončená instalace doplňku, nedostupné navazující služby. |

### 4.2 Pozor: 404 znamená dvě různé věci

U `POST /product-set` se **selhání serveru vrací také jako `404`**, ne jako `500`.
Interní chyby jsou zachyceny obecným handlerem, který mapuje všechno na `404`.
Endpoint tedy v praxi `500` prakticky nevrací.

Podle status kódu se proto **nedá odlišit** „neplatný shortcode" od „něco na backendu
selhalo". Jediné vodítko je text v těle odpovědi:

| Tělo | Interpretace |
|---|---|
| `"Configuration not found."` | Chyba konfigurace — shortcode je špatný nebo konfigurace byla smazána. Zpráva pro provozovatele. |
| `"Create product-set failed."` | Dočasná/interní chyba. Zákazníkovi nabídněte opakování akce. |

Rozlišování podle textu je křehké, takže **primární strategií frontendu má být
obecný fallback**: „Sadu se teď nepodařilo vytvořit, zkuste to prosím znovu."
Rozlišení textu použijte nanejvýš pro logování a diagnostiku.

### 4.3 Tvar chyby 422

Tělo je **objekt** mapující název pole na pole textových chybových hlášek.
Chyba celého pole má klíč `codes`, chyba konkrétní položky klíč `codes.N`, kde *N*
je index v odeslaném poli (od nuly) — tedy slot, ve kterém je problém:

```json
{
  "codes": [
    "codes musí obsahovat právě 3 prvků."
  ]
}
```

```json
{
  "codes.2": [
    "Zvolená hodnota pro codes.2 je neplatná."
  ]
}
```

```json
{
  "shortcode": [
    "The shortcode field must be 17 characters."
  ]
}
```

Znění ani jazyk hlášek nejsou součástí kontraktu — **nepoužívejte je jako text pro
zákazníka.** Podle klíče (`codes`, `codes.N`, `shortcode`; u původního tvaru `guids`)
si zobrazte vlastní hlášku.

### 4.4 Doporučené robustní zpracování

Chybová těla nemají jednotný tvar: `404`/`500` vracejí **holý JSON string**,
`422` vrací **objekt**. Frontend musí zvládnout obojí (a taky odpověď, která
vůbec není JSON — např. při výpadku proxy).

```js
async function parseError(response) {
  let body = null;
  try {
    body = await response.json(); // string i objekt projdou stejně
  } catch {
    /* není JSON — ponecháme null */
  }

  if (response.status === 422 && body && typeof body === 'object') {
    return { type: 'validation', fields: Object.keys(body) };
  }
  if (typeof body === 'string' && body.startsWith('Configuration not found')) {
    return { type: 'config', detail: body };
  }
  return { type: 'server', detail: typeof body === 'string' ? body : null };
}
```

Doporučení k UX:

- **Chyba `GET` konfigurace** → widget vůbec nevykreslujte a nechte na stránce
  původní obsah (nebo srozumitelnou hlášku). Nesnažte se pokračovat s prázdnými daty.
- **Chyba `POST`** → nechte výběr zákazníka zachovaný a nabídněte opakování.
  Nikdy neopakujte automaticky ve smyčce.
- Chyby si logujte i s `projectId` a `shortcode` — bez nich se problém
  na naší straně nedohledá.

---

## 5. Co API negarantuje (gotchas)

### 5.1 Pořadí `categories[]` není zaručené

Kategorie se vracejí v pořadí, které určí databáze — **není definované ani stabilní**.
Pokud na pořadí záleží (a v UI zpravidla ano), **seřaďte si je sami**:

```js
const categories = [...data.categories].sort(
  (a, b) => (a.column_number ?? 0) - (b.column_number ?? 0) || a.name.localeCompare(b.name, 'cs'),
);
```

Totéž platí pro pořadí produktů uvnitř kategorie.

### 5.2 Cenu sady počítá výhradně backend

Cena, kterou zákazník skutečně zaplatí, se počítá **na backendu** při `POST /product-set`
a vrací se jako pole `price`. **Závazná je vždy tato hodnota.**

Frontend si samozřejmě může průběžně zobrazovat orientační cenu z cen v konfiguraci:

```
orientační původní cena = Σ price_{CODE} vybraných produktů
orientační cena balíčku = původní cena × (1 − discount / 100)
```

Musí ale počítat s tím, že se od finální ceny může lišit, protože obě čísla vznikají
jinak:

| | Ceny ve výpisu (`GET`) | Cena sady (`POST`) |
|---|---|---|
| Základ | cena varianty `code`, včetně akčních cen | cena variant z `codes` (u původního tvaru `guids` cena první varianty produktu) |
| Měna | přepočtená pro každou měnu e-shopu (`price_CZK`, `price_EUR`, …) | vždy **základní měna e-shopu** |
| Ceník (`priceListId`) | zohledněn | **nezohledněn** |

Prakticky nejdůležitější důsledek: **u B2B zákazníka s ceníkem uvidíte ve výpisu
ceníkové ceny položek, ale sada se vytvoří z běžných cen.** U vícemenových e-shopů
navíc `price` z `POST` odpovědi je vždy v základní měně, ne v měně, kterou má
zákazník přepnutou.

Proto: po úspěšném `POST` **zobrazte cenu z odpovědi** (nebo se spolehněte na to,
že ji zákazník uvidí v košíku Shoptetu) a nedělejte nad orientační cenou
žádné obchodní sliby.

### 5.3 `code` sady je dočasný

Vytvořené sady, které nikdo neobjednal, **maže noční úklidový proces** — běží každou noc
o půlnoci a smaže **každou** sadu, ke které neexistuje objednávka. Sedm dní je jen okno,
ve kterém se objednávky hledají, **ne ochranná lhůta sady**: sada založená v podvečer
a neobjednaná zmizí už při nejbližším nočním běhu. Praktické pravidlo pro frontend —
**`code` platí nejdéle do nejbližší půlnoci.**

Z toho plyne tvrdé pravidlo: **`code` si neukládejte ani necachujte.**
Konkrétně nefunguje:

- uložení `code` do `localStorage` a pozdější přidání do košíku,
- „sdílený odkaz na sestavený balíček" nesoucí `code`,
- uložené konfigurace v zákaznickém účtu odkazující na `code`.

Pokud potřebujete zákazníkovi umožnit návrat k výběru, **ukládejte si kódy variant**
vybraných produktů (`codes`, ne GUIDy) a `POST /product-set` zavolejte znovu. Díky
deduplikaci (§3.2) buď dostanete `200` s existující sadou, nebo se vytvoří nová —
v obou případech dostanete platný `code` sady.

(Pro krátkodobé UI účely — např. rozpad sady na položky v košíku během téže
návštěvy — je uložení odpovědi do `localStorage` v pořádku; jen se na jeho
platnost nespoléhejte při dalším příchodu zákazníka.)

### 5.4 Dostupnost se při zakládání sady nevaliduje

`POST /product-set` **nekontroluje sklad ani viditelnost** vybraných produktů.
Sadu lze založit i z produktu, který je vyprodaný.

Dostupnost je tedy odpovědností dvou vrstev:

1. **Frontend** — nenabízejte nedostupné produkty, nebo je alespoň označte a zablokujte
   jejich výběr. Podklad máte v poli `stock`.
2. **Košík Shoptetu** — finální kontrola dostupnosti proběhne až tam, standardními
   pravidly e-shopu.

### 5.5 Formáty polí, na které se naráží

| Pole | Očekávání | Realita |
|---|---|---|
| `stock` | number | **string** s desetinnou částí: `"42.000"`. Před porovnáním převádějte: `parseFloat(product.stock) > 0`. |
| `rating` | 1–5 | float **0–5**, kde `0` znamená „bez hodnocení" (spolu s `ratingCount: 0`). Nezobrazujte 0 jako „nejhorší hodnocení". |
| `ratingCount` | | int, může být `0`. |
| `image` | URL | jen **název souboru + query string** (§2.4). Může být `null`. |
| `url` | vždy vyplněno | může být `null`. |
| `guid` produktu | jednoznačný v nabídce | **není** — varianty jednoho produktu mají stejný `guid`. Identifikátor položky je `code` (§5.7). |
| `default_category.*` | vždy vyplněno | `guid`, `name` i `visible` mohou být `null`. |
| `price_{CODE}` | fixní klíč | **dynamický** podle měn e-shopu; hodnota může být `0` (chybí ceníková cena). |
| `column_number` | vždy číslo | `null` v režimu `same_lists`. |
| tělo chyby | vždy objekt | u `404`/`500` je to **holý JSON string** (§4.4). |

### 5.6 Ostatní

- **Sada je běžný produkt ve skryté kategorii.** Je to viditelný produkt katalogu, jen
  jeho jediná kategorie je skrytá. V košíku se proto zobrazí jako jedna položka se spojeným
  názvem; rozpad na jednotlivé produkty (pokud ho chcete) si musí vykreslit frontend
  z pole `products`. Neobjednané sady se z katalogu samy uklízejí (§5.3).
- **Název sady a její obrázek určuje nastavení doplňku** v administraci
  (názvy vs. kódy produktů, výchozí obrázek). Frontend tyto hodnoty z API nedostane —
  projeví se až v košíku a objednávce. U produktů s více variantami je v názvu sady
  kód varianty v závorce, např. `Kávový hrnek 300 ml (HRNEK-300-BIL) + …`.
- **API neposílá cachovací hlavičky.** Konfiguraci si držte v paměti stránky
  po dobu jedné návštěvy.
- **Bez dokončené instalace doplňku** (`POST /product-set` potřebuje strukturu
  vytvořenou při instalaci) endpoint vždy selže s `404` a textem
  `"Create product-set failed."`. Pokud to vidíte na čerstvě nainstalovaném e-shopu,
  není to chyba integrace — dejte nám vědět.

### 5.7 Varianty téhož produktu: klíčujte podle `code`, ne podle `guid`

Jeden produkt může být v konfiguraci vícekrát, pokaždé s jinou variantou. Všechny
takové položky mají **stejný `guid` i `name`** a liší se `code`, `stock` a cenou:

```json
[
  { "guid": "a1b2c3d4-0009-4000-9000-000000000009", "code": "HRNEK-300-BIL", "name": "Kávový hrnek 300 ml", "stock": "12.000", "price_CZK": 199 },
  { "guid": "a1b2c3d4-0009-4000-9000-000000000009", "code": "HRNEK-300-CER", "name": "Kávový hrnek 300 ml", "stock": "0.000", "price_CZK": 219 }
]
```

Widget, který produkty klíčuje podle `guid` (`Map` podle GUID, `<option value>`
s GUIDem, odeslání přes `guids`), má dva problémy:

- **dvě varianty mu splynou do jedné položky** — zákazník uvidí jen jednu z nich,
- **sada se založí z první varianty produktu**, i když zákazník (a obchodník
  v administraci) vybral jinou.

Řešení: jako identifikátor položky ve widgetu používejte **`code`** a do `POST`
posílejte `codes`. Protože `name` je u variant stejný, doplňte do UI rozlišení —
například kód varianty v závorce, jako to dělá backend v názvu sady.

---

## 6. Kompletní minimální příklad

Vanilla JS, bez závislostí. Ukazuje celý flow: načtení konfigurace → výběr kódů variant
podle slotů → vytvoření sady → vložení do košíku Shoptetu.

```js
const BASE = 'https://shoptet.webotvurci.cz';
const SHORTCODE = 'w-multipack-ABC12';

const dl = dataLayer.find((d) => d?.shoptet?.projectId !== undefined).shoptet;
const projectId = dl.projectId;
const priceListId = dl.customer?.priceListId ?? null;

// 1) Konfigurace — segment s ceníkem přidáme JEN když ceník existuje (nikdy "/null")
const cfgBase = `${BASE}/eshop-endpoints/${projectId}/multipack/configuration-products/${SHORTCODE}`;
const cfgRes = await fetch(priceListId ? `${cfgBase}/${priceListId}` : cfgBase, {
  credentials: 'omit',
  headers: { Accept: 'application/json' },
});
if (!cfgRes.ok) throw new Error('Konfiguraci balíčku se nepodařilo načíst.');
const { data } = await cfgRes.json();

// data.product_count | data.discount | data.list_mode | data.categories[]
// → vykreslení konfigurátoru je na vás (viz 04-vlastni-frontend.md)

// 2) Výběr zákazníka — přesně data.product_count kódů variant (product.code), v pořadí slotů
const selectedCodes = getSelectedCodesFromUi();
if (selectedCodes.length !== data.product_count) {
  throw new Error(`Vyberte přesně ${data.product_count} produkty.`);
}

// 3) Vytvoření sady — codes NEŘADIT (v separate_lists musí sedět na sloupce, deduplikaci řeší BE)
const setRes = await fetch(`${BASE}/eshop-endpoints/${projectId}/multipack/product-set`, {
  method: 'POST',
  credentials: 'omit',
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  body: JSON.stringify({ shortcode: SHORTCODE, codes: selectedCodes }),
});
if (!setRes.ok) throw new Error('Sadu se nepodařilo vytvořit, zkuste to prosím znovu.');

// 201 = nová sada, 200 = existující; tělo je v obou případech stejné
const set = await setRes.json(); // { code, price, products[] }

// 4) Do košíku Shoptetu — závazná cena je set.price
shoptet.cartShared.addToCart({ productCode: set.code, amount: 1 });
```

Funkční, ošetřenou variantu včetně UI najdete v
[`../examples/starter/`](../examples/starter/).

---

## 7. Související dokumenty

| Dokument | Obsah |
|---|---|
| [01-jak-to-funguje.md](./01-jak-to-funguje.md) | Princip doplňku, role backendu a frontendu, mechanika slevy |
| [02-integrace-do-shoptetu.md](./02-integrace-do-shoptetu.md) | Vložení shortcodu do stránky, nahrání skriptů, nastavení v administraci |
| [04-vlastni-frontend.md](./04-vlastni-frontend.md) | Stavba vlastního konfigurátoru nad tímto API — doporučené vzory a úskalí |
| [`../examples/starter/`](../examples/starter/) | Minimální funkční implementace k převzetí |
