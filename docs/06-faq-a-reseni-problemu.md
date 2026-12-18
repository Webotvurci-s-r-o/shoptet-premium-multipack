# FAQ a řešení problémů

Rychlý index nejčastějších problémů při integraci Multipacku ve formátu
**symptom → příčina → řešení**. Každá položka je krátká a odkazuje na detailní výklad
v ostatních dokumentech — tady se nic nevysvětluje podruhé.

Příklady vycházejí ze smyšleného e-shopu `www.example.cz` (`projectId` **123456**)
a konfigurace **„Kávový balíček"** se shortcodem `w-multipack-ABC12` (3 sloty, sleva 15 %).

---

## Než začnete hledat

Tři kroky, které odfiltrují většinu případů:

1. **DevTools → Network, filtr `multipack`.** Načetly se `multipack.js` a `multipack.css`
   se statusem 200? Proběhl `GET …/configuration-products/…` a jaký vrátil status?
2. **DevTools → Console.** Je tam `Uncaught`? Chyba v renderu vypadá zvenku stejně jako
   „skript se nenačetl".
3. **Podívejte se na skutečnou URL requestu.** Neobsahuje `/null` nebo `/undefined`?
   Je v ní shortcode **bez** hranatých závorek?

## Index

**Widget se nevykreslí** — [1](#1-widget-se-vůbec-nevykreslí) ·
[2](#2-na-stránce-zůstal-viditelný-shortcode) ·
[17](#17-změna-js-nebo-css-se-na-e-shopu-neprojevila)

**Chyby z API** — [3](#3-get-konfigurace-vrací-404) · [4](#4-get-konfigurace-vrací-500) ·
[5](#5-post-vrací-422) · [6](#6-post-vrací-404)

**Ceny** — [7](#7-cena-v-košíku-je-jiná-než-ve-widgetu) ·
[8](#8-b2b-zákazník-s-ceníkem-vidí-jiné-ceny) ·
[9](#9-e-shop-na-cizí-měně-ukazuje-částku-v-korunách) ·
[19](#19-produkt-se-zobrazuje-za-0-kč)

**Data a obsah** — [10](#10-obrázky-produktů-se-nenačítají) ·
[18](#18-počet-slotů-nesedí-nebo-se-sloty-přehazují) ·
[20](#20-vyprodaný-produkt-se-dostane-do-sady)

**Košík** — [11](#11-sada-zmizela-z-katalogu-kód-přestal-platit) ·
[12](#12-dvojklik-založí-dvě-sady) · [13](#13-shoptet-is-not-defined)

**Šablona a zařízení** — [14](#14-widget-rozbil-layout-šablony) ·
[15](#15-konflikt-s-jiným-skriptem-šablony) ·
[16](#16-na-mobilu-se-widget-nedá-pořádně-použít)

---

### 1. Widget se vůbec nevykreslí

**Příčina:** skript se nenačetl (špatná cesta na FTP, neuložená HTML vložka, vložka jen
pro jinou jazykovou mutaci), nebo se načetl a spadl při renderu.

**Řešení:** Network → `multipack.js` musí vrátit 200; žádný request = problém je v HTML
vložce. Když request projde, otevřete Console — typické pády jsou na `null` v `url`
či `default_category` a na `stock` zpracovaném jako číslo (je to string).

**Detail:** [02, §8.1](./02-integrace-do-shoptetu.md#81-konfigurátor-se-nevykreslí-a-na-stránce-je-vidět-holý-shortcode)

---

### 2. Na stránce zůstal viditelný shortcode

**Příčina:** WYSIWYG editor shortcode rozbil — převedl závorky na entity
(`&#91;w-multipack-ABC12&#93;`), rozdělil text na víc uzlů, vložil dovnitř `&nbsp;`,
nebo je shortcode napsaný malými písmeny. Shortcode je **case-sensitive**, formát
`[A-Z0-9]{5}`.

**Řešení:** `Ctrl+U` a najít `w-multipack` ve zdroji stránky. Pak v editoru přepnout do
režimu zdrojového kódu a napsat shortcode ručně jako prostý text na samostatný řádek.

**Detail:** [02, §8.1](./02-integrace-do-shoptetu.md#81-konfigurátor-se-nevykreslí-a-na-stránce-je-vidět-holý-shortcode)
(tabulka typických nálezů)

---

### 3. GET konfigurace vrací 404

**Příčina:** pro dvojici `projectId` + `shortcode` neexistuje konfigurace. Tělo je
**holý JSON string** `"Configuration not found."` — `res.json()` vrátí řetězec, ne objekt.

**Řešení:** zkontrolujte, že v URL je shortcode **bez hranatých závorek**, že testujete
na e-shopu, kde je konfigurace založená, a že ji obchodník mezitím nesmazal (pak shortcode
přestává platit).

**Detail:** [03, §4.1](./03-api-reference.md#41-přehled) · [05, §8](./05-backend.md#8-co-se-stane-když)

---

### 4. GET konfigurace vrací 500

**Příčina:** v naprosté většině případů `/null` nebo `/undefined` na konci URL — naivní
`` `…/${priceListId ?? null}` `` vyrobí neplatný segment cesty.

**Řešení:** segment s ceníkem přidávejte **jen když je to celé číslo**:
`const url = Number.isInteger(id) ? base + '/' + id : base;`. Pozor, na některých
e-shopech vrací dataLayer `priceListId` i nepřihlášeným, takže se to při vývoji vůbec
nemusí projevit.

**Detail:** [03, §2.2](./03-api-reference.md#22-kdy-poslat-pricelistid) ·
[04, §3.2](./04-vlastni-frontend.md#32-posílat-literál-null-jako-pricelistid)

---

### 5. POST vrací 422

**Příčina:** počet kódů v `codes` neodpovídá `product_count` (musí být **přesně** tolik),
některý kód nepatří do konfigurace, v `separate_lists` je kód ve špatném slotu (typicky
proto, že je widget seřadil), nebo shortcode nemá 17 znaků.

**Řešení:** odesílejte až po kompletním výběru a tlačítko do té doby držte `disabled`.
Tělo 422 je **objekt** s klíči `codes`, `codes.N` (N = index slotu od nuly) nebo `shortcode`;
znění hlášek není součástí kontraktu — podle klíče zobrazte vlastní hlášku.

**Detail:** [03, §4.3](./03-api-reference.md#43-tvar-chyby-422)

---

### 6. POST vrací 404

**Příčina:** dvě různé věci se stejným status kódem. `"Configuration not found."` =
neplatný shortcode. `"Create product-set failed."` = chyba na straně serveru (nedostupné
Shoptet API, nedokončená instalace doplňku). Rozliší je **jen text v těle**.

**Řešení:** ve widgetu mějte obecný fallback („Sadu se teď nepodařilo vytvořit, zkuste to
prosím znovu"), výběr zákazníka zachovejte a tlačítko vraťte do klikatelného stavu. Text
odpovědi si logujte spolu s `projectId` a shortcodem. Když `"Create product-set failed."`
vidíte na čerstvě nainstalovaném e-shopu, ozvěte se nám.

**Detail:** [03, §4.2](./03-api-reference.md#42-pozor-404-znamená-dvě-různé-věci)

---

### 7. Cena v košíku je jiná než ve widgetu

**Příčina:** widget zobrazuje vlastní orientační výpočet z listingových cen, ale závazná je
cena, kterou spočítal backend. Listing vrací cenu varianty včetně akčních cen, sada se počítá
ze základní ceny variant v základní měně.

**Řešení:** po úspěšném POSTu přepište zobrazenou cenu hodnotou `price` z odpovědi. Během
výběru cenu označte jako orientační. Produkty v akci do balíčku raději nedávejte, nebo si to
předem vyjasněte s obchodníkem.

**Detail:** [03, §5.2](./03-api-reference.md#52-cenu-sady-počítá-výhradně-backend) ·
[05, §3](./05-backend.md#3-odkud-se-berou-ceny)

---

### 8. B2B zákazník s ceníkem vidí jiné ceny

**Příčina:** `priceListId` ovlivňuje **jen ceny ve výpisu** z GET endpointu. Do výpočtu ceny
sady nevstupuje — sada se založí z běžných cen se slevou konfigurace.

**Řešení:** na e-shopech s aktivními cenovými hladinami to řešte domluvou s obchodníkem
(balíček se pro B2B nenabízí, nebo se sleva nastaví tak, aby dávala smysl i pro ně)
a ve widgetu vždy zobrazte závaznou cenu z POST odpovědi.

**Detail:** [05, §3](./05-backend.md#3-odkud-se-berou-ceny) ·
[03, §5.2](./03-api-reference.md#52-cenu-sady-počítá-výhradně-backend)

---

### 9. E-shop na cizí měně ukazuje částku v korunách

**Příčina:** `price` z POST odpovědi je **vždy v základní měně e-shopu**, zatímco listing je
přepočtený kurzem podle měny, kterou má zákazník přepnutou.

**Řešení:** na vícemenových e-shopech `price` zákazníkovi nezobrazujte jako částku v jeho
měně — buď ho přepočtěte kurzem z dataLayeru a označte jako orientační, nebo cenu
nepřepisujte a spolehněte se na přepočet v košíku Shoptetu (starter na to má přepínač
`useApiPriceInSummary`). Zároveň nehardcodujte `price_CZK`, klíč skládejte podle
`shoptet.currency`.

**Detail:** [04, §2 bod 6](./04-vlastni-frontend.md#2-minimální-kontrakt-který-musíte-dodržet) ·
[05, §8](./05-backend.md#8-co-se-stane-když)

---

### 10. Obrázky produktů se nenačítají

**Příčina:** pole `image` **není URL**, ale jen název souboru včetně podepsaného query
stringu. Typicky se query string odstraní nebo znovu zaenkóduje, případně se použije
hostname stránky místo hostname z `product.url`.

**Řešení:** URL skládejte jako
`https://cdn.myshoptet.com/usr/{host}/user/shop/orig/{image}`, kde `{host}` je
`new URL(product.url).hostname` (fallback `window.location.hostname`). Query string
nechte beze změny a počítejte s tím, že `image` může být `null` → placeholder.

**Detail:** [03, §2.4](./03-api-reference.md#24-sestavení-url-obrázku)

---

### 11. Sada zmizela z katalogu, kód přestal platit

**Příčina:** není to chyba. Každou noc se maže **každá** sada, ke které neexistuje
objednávka — bez ohledu na stáří. Kód sady tedy platí **nejdéle do nejbližší půlnoci**.

**Řešení:** `code` nikdy neukládejte do `localStorage`, do sdílených odkazů ani do e-mailů.
Ukládejte si **kódy variant** vybraných produktů a při návratu zákazníka zavolejte POST znovu —
deduplikace vrátí existující sadu, nebo se založí nová.

**Detail:** [03, §5.3](./03-api-reference.md#53-code-sady-je-dočasný) ·
[05, §7](./05-backend.md#7-co-se-stane-s-neobjednanými-sadami)

---

### 12. Dvojklik založí dvě sady

**Příčina:** chybí ochrana proti dvojímu odeslání. Když se navíc mezi kliknutími změní
výběr, backend to vyhodnotí jako jinou kombinaci a založí v katalogu druhý produkt.

**Řešení:** single-flight guard (druhý klik dostane tentýž `Promise`) **plus** `disabled`
na tlačítku a viditelný spinner — samotné `disabled` nestačí, mezi kliknutím a nastavením
atributu je několik milisekund.

**Detail:** [04, §6.5](./04-vlastni-frontend.md#65-single-flight-guard-proti-dvojímu-odeslání) ·
[03, §3.2](./03-api-reference.md#32-posílejte-codes-v-pořadí-slotů--neřaďte-je)

---

### 13. `shoptet is not defined`

**Příčina:** váš skript běží dřív než šablonové skripty Shoptetu — typicky je vložený
do hlavičky nebo bez atributu `defer`.

**Řešení:** `<script … defer>` v patičkové HTML vložce, init navázaný na `DOMContentLoaded`,
a před voláním si dostupnost ověřte
(`typeof shoptet !== 'undefined' && shoptet.cartShared?.addToCart`). Když funkce chybí,
zobrazte srozumitelnou chybu místo tichého selhání. Vlastním `fetch`em na košíkové akce
to neobcházejte — blokuje ho CSRF ochrana.

**Detail:** [02, §6](./02-integrace-do-shoptetu.md#6-vložení-do-košíku) ·
[02, §8.3](./02-integrace-do-shoptetu.md#83-konfigurátor-se-vykreslí-ale-nejde-přidat-do-košíku)

---

### 14. Widget rozbil layout šablony

**Příčina:** globální CSS. Pravidla na holých selektorech (`h2`, `select`, `.rating-star`,
`:root`) se propíšou do celého e-shopu.

**Řešení:** všechna pravidla zanořte pod kořenovou třídu widgetu (`.wt-multipack …`),
včetně `scroll-behavior` a `max-width` na kontejnerech. Obrázkům nastavte `width`/`height`
nebo `aspect-ratio`, ať neskáče layout (CLS).

**Detail:** [02, §8.4](./02-integrace-do-shoptetu.md#84-konflikty-s-jinými-skripty-šablony)

---

### 15. Konflikt s jiným skriptem šablony

**Příčina:** typicky přepis `innerHTML` kontejneru obsahu (váš nebo cizí skript), který
zabije event listenery všeho uvnitř; dvojí načtení vašeho skriptu ze dvou HTML vložek;
nebo jQuery plugin šablony, který se na později vložený DOM nenaváže.

**Řešení:** nahrazujte **jen textový uzel** se shortcodem a mount si držte jako referenci,
ne jako selektor. Init chraňte příznakem
(`if (window.__wmMultipackLoaded) return;`) a obalte ho `try/catch`, ať chyba nezabije
skripty pod vámi.

**Detail:** [02, §4.1](./02-integrace-do-shoptetu.md#41-jak-skript-shortcode-najde) ·
[02, §8.4](./02-integrace-do-shoptetu.md#84-konflikty-s-jinými-skripty-šablony)

---

### 16. Na mobilu se widget nedá pořádně použít

**Příčina:** sloty vedle sebe se na 360 px nevejdou a souhrn s tlačítkem odjede pod ohyb,
takže zákazník po výběru neví, kam kliknout.

**Řešení:** na mobilu přepněte sloty do stacku nebo carouselu se snapem, souhrn a tlačítko
udělejte sticky u spodní hrany, cílová plocha tlačítek min. 44 × 44 px. Otestujte na
skutečném telefonu, ne jen v device toolbaru.

**Detail:** [04, §4](./04-vlastni-frontend.md#4-co-je-čistě-na-vás) ·
[04, §5](./04-vlastni-frontend.md#5-ux-checklist-před-spuštěním) (body 14–15)

---

### 17. Změna JS nebo CSS se na e-shopu neprojevila

**Příčina:** soubory z `/user/documents/` jdou přes CDN a browser cache s dlouhým TTL.
Deploy je dvoukrokový — nahrát soubor **a** bumpnout `?v=` v HTML vložce.

**Řešení:** při každé změně zvyšte verzi u **obou** souborů společně; rozjeté verze
(CSS `1.02`, JS `1.07`) jsou klasický zdroj „u mě to vypadá jinak". Ideálně použijte hash
obsahu z buildu, na vlastní CDN verzi v cestě (`/1.4.2/multipack.js`).

**Detail:** [02, §3.3](./02-integrace-do-shoptetu.md) (cache busting parametrem `?v=`)

---

### 18. Počet slotů nesedí nebo se sloty přehazují

**Příčina:** počet slotů odvozený z `column_number` místo z `product_count` (v režimu
`same_lists` jsou všechna `column_number` `null`), případně spoléhání na pořadí
`categories[]` — to **není garantované**.

**Řešení:** počet slotů ber vždy z `product_count` (2–5). Kategorie si seřaďte sami:
podle `column_number`, pak podle `name` s `localeCompare(…, 'cs')`. Totéž platí pro pořadí
produktů uvnitř kategorie.

**Detail:** [04, §2](./04-vlastni-frontend.md#2-minimální-kontrakt-který-musíte-dodržet) ·
[03, §5.1](./03-api-reference.md)

---

### 19. Produkt se zobrazuje za 0 Kč

**Příčina:** produkt není v ceníku přihlášeného zákazníka — API v takovém případě vrátí
cenu `0`.

**Řešení:** nulovou cenu ošetřete: produkt v nabídce skryjte, nebo místo ceny zobrazte
„cena na dotaz". Nikdy ji nezobrazujte jako platnou cenu a nepouštějte ji do součtu.

**Detail:** [03, §2.2](./03-api-reference.md#22-kdy-poslat-pricelistid) ·
[04, §3.3](./04-vlastni-frontend.md#33-počítat-závaznou-cenu-na-frontendu)

---

### 20. Vyprodaný produkt se dostane do sady

**Příčina:** backend při zakládání sady **nekontroluje sklad ani viditelnost** produktu.
Hlídat nabídku je odpovědnost frontendu.

**Řešení:** ve výběru vyprodané produkty zablokujte nebo skryjte. `stock` je **string**
(`"12.000"`) → porovnávejte přes `parseFloat(p.stock) > 0`. Finální kontrola dostupnosti
pak proběhne v košíku Shoptetu podle nastavení e-shopu.

**Detail:** [03, §5.4](./03-api-reference.md#54-dostupnost-se-při-zakládání-sady-nevaliduje) ·
[05, §8](./05-backend.md#8-co-se-stane-když)

---

## Když nic z toho nepomůže

Napište na **jsme@webotvurci.cz** a přiložte:

- `projectId` a shortcode konfigurace,
- přesnou URL requestu, status kód a **tělo odpovědi**,
- čas (i s časovou zónou), kdy se to stalo,
- co jste už vyzkoušeli.

Bez `projectId` a shortcodu se problém na naší straně nedohledá.

## Kam dál

- [02-integrace-do-shoptetu.md](./02-integrace-do-shoptetu.md) — nasazení a rozšířený troubleshooting (§8).
- [03-api-reference.md](./03-api-reference.md) — kompletní kontrakt, chybové stavy, okrajové případy.
- [04-vlastni-frontend.md](./04-vlastni-frontend.md) — kontrakt widgetu, UX checklist, FAQ pro agentury.
- [05-backend.md](./05-backend.md) — chování backendu v okrajových situacích.
