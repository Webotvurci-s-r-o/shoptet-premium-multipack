# Multipack — jak to funguje

> Doplněk **„Sestav si vlastní balíček"** pro Shoptet Premium (Webotvůrci).
> Tenhle dokument je úvod pro frontend vývojáře nebo agenturu, která integraci teprve zvažuje.
> Chcete vědět, co budete muset naprogramovat, co dostanete hotové a kde jsou hranice odpovědnosti.

---

## Obsah

1. [Co Multipack dělá](#1-co-multipack-dělá)
2. [Slovníček pojmů](#2-slovníček-pojmů)
3. [Architektura](#3-architektura)
4. [Kompletní flow krok za krokem](#4-kompletní-flow-krok-za-krokem)
5. [Kdo za co odpovídá](#5-kdo-za-co-odpovídá)
6. [Proč frontend nikdy nepočítá závaznou cenu](#6-proč-frontend-nikdy-nepočítá-závaznou-cenu)
7. [Životní cyklus sady](#7-životní-cyklus-sady)
8. [Kam dál](#8-kam-dál)

---

## 1. Co Multipack dělá

Shoptet neumí nativně nabídnout „vyber si libovolné 3 produkty z těchhle seznamů a máš je o 15 %
levněji". Multipack tuhle mezeru zavírá.

Zákazník na stránce e-shopu vidí konfigurátor: tolik výběrových slotů, kolik má balíček mít.
Do každého slotu si vybere jeden produkt z nabídky, kterou určil obchodník. Průběžně vidí
orientační cenu — součet vybraných produktů a cenu po slevě. Když klikne na „Vložit do košíku",
stane se to podstatné:

**Backend v tu chvíli založí přes Shoptet API skutečný produkt typu „sada" (`product-set`)** —
se svým vlastním kódem, s cenou po slevě a s položkami, které odpovídají vybraným produktům.
Ten produkt se pak vloží do košíku úplně normálně, jako kdyby ho obchodník založil ručně.

Sleva tedy není kupón ani cenová hladina. Je to reálný produkt v katalogu Shoptetu, vytvořený
na míru jednomu zákazníkovi v okamžiku nákupu. Díky tomu funguje bez výjimek celý zbytek e-shopu:
košík, doprava, platba, objednávka, faktura, sklad, exporty.

### Příklad, který se táhne celou dokumentací

Obchodník s kávou má konfiguraci **„Kávový balíček"**:

- 3 sloty (zákazník vybírá 3 produkty),
- sleva **15 %**,
- nabídka: Zrnková káva Brazílie 250 g (289 Kč), Zrnková káva Etiopie 250 g (329 Kč),
  Zrnková káva Kolumbie 250 g (299 Kč), Espresso směs (249 Kč), Bezkofeinová (269 Kč),
  Guatemala (349 Kč), Hořká čokoláda 70 % (129 Kč), Karamelový sirup (149 Kč).

Zákazník vybere Brazílii, Etiopii a Kolumbii → 289 + 329 + 299 = **917 Kč**, po slevě 15 %
**779,45 Kč**. Backend založí sadu s kódem `WT-SET-00042` za 779,45 Kč a frontend ji vloží
do košíku.

---

## 2. Slovníček pojmů

| Pojem | Význam |
|---|---|
| **Konfigurace** | Jedno nastavení balíčku, které si obchodník založí v administraci doplňku: název, počet slotů (2–5), sleva v %, režim seznamů a nabízené produkty. Jeden e-shop může mít konfigurací víc (např. „Kávový balíček" a „Dárkové trio"). |
| **Slot** | Jedno místo v balíčku, do kterého zákazník vybírá právě jeden produkt. Počet slotů = kolik produktů musí zákazník vybrat. |
| **Kategorie** | Pojmenovaná skupina produktů v nabídce („Zrnkové kávy", „Doplňky"). Ve widgetu z ní typicky vznikne záložka nebo `<optgroup>`. Nemá nic společného s kategoriemi v katalogu Shoptetu — je to čistě organizační prvek uvnitř konfigurace. |
| **Shortcode** | Veřejný identifikátor konfigurace ve tvaru `w-multipack-XXXXX` (celkem 17 znaků), např. `w-multipack-ABC12`. Backend ho vygeneruje při založení konfigurace a v administraci ho ukazuje v hranatých závorkách — `[w-multipack-ABC12]`. Obchodník ho vloží do obsahu stránky, widget si ho odtud přečte. **Do API se posílá bez hranatých závorek.** |
| **`projectId`** | Číselné ID e-shopu v Shoptetu (v dokumentaci používáme `123456`). Frontend ho čte z `dataLayer` e-shopu; v URL našeho API je to segment, který určuje, o který e-shop jde. |
| **Sada (product set)** | Produkt typu `product-set`, který backend založí v Shoptetu v okamžiku, kdy zákazník balíček vkládá do košíku. Má vlastní kód (např. `WT-SET-00042`), cenu po slevě a položky = vybrané produkty. |
| **`list_mode: same_lists`** | Režim „společné seznamy". Všechny sloty nabízejí tutéž nabídku kategorií a produktů. Kategorie nemají přiřazené číslo sloupce (`column_number: null`). Vhodné pro „vyber si libovolné 3 kávy". |
| **`list_mode: separate_lists`** | Režim „jednotlivé seznamy". Každý slot má vlastní nabídku — kategorie nesou `column_number` 1..N. Vhodné pro „1× káva + 1× čokoláda + 1× sirup". |
| **Skrytá kategorie** | Kategorie `multipack-product-set` v katalogu Shoptetu, kterou si doplněk založí po instalaci jako neviditelnou. Všechny generované sady vznikají v ní, takže zákazník je v katalogu ani ve vyhledávání nepotká. |

---

## 3. Architektura

Tři vrstvy, každá s jasně vymezenou rolí:

```
┌──────────────────────────────┐
│  Storefront e-shopu          │   Váš kód: HTML/CSS/JS widget, vložený
│  (widget = váš frontend)     │   do šablony e-shopu přes HTML vložky
└──────────────┬───────────────┘
               │  2 veřejné HTTP endpointy (JSON, bez tokenu, CORS povolen)
               ▼
┌──────────────────────────────┐
│  Multipack backend           │   Náš server: konfigurace balíčků,
│  shoptet.webotvurci.cz       │   synchronizovaná kopie katalogu,
└──────────────┬───────────────┘   výpočet ceny, zakládání a úklid sad
               │  Shoptet API (produkty, kategorie, objednávky, info o e-shopu)
               ▼
┌──────────────────────────────┐
│  Shoptet e-shop obchodníka   │   Katalog, košík, objednávky
└──────────────────────────────┘
```

Dvě věci, které z toho plynou hned na začátku:

1. **Widget nedodáváme jako hotový kus kódu, který si jen nalinkujete.** Multipack je headless —
   backend vrací data a zakládá sady, vzhled a chování si píšete vy. Hotový startovní widget
   k rozjezdu ale máme, viz [`./04-vlastni-frontend.md`](./04-vlastni-frontend.md).
2. **Vložení do košíku neřeší naše API.** Backend vrátí kód sady, vy ho předáte nativní funkci
   Shoptetu (`shoptet.cartShared.addToCart`). Přímý `fetch` na košíkové akce Shoptetu blokuje
   jeho vlastní CSRF ochrana — nativní funkce je jediná spolehlivá cesta.

---

## 4. Kompletní flow krok za krokem

```mermaid
sequenceDiagram
    autonumber
    actor Z as Zákazník
    participant FE as Widget (váš frontend)
    participant BE as Multipack backend
    participant SH as Shoptet — API a e-shop

    Z->>FE: Otevře stránku s balíčkem
    Note over FE: Widget najde v obsahu stránky<br/>shortcode w-multipack-ABC12
    FE->>BE: GET /eshop-endpoints/123456/multipack/<br/>configuration-products/w-multipack-ABC12
    BE-->>FE: 200 — počet slotů, sleva, list_mode,<br/>kategorie a produkty vč. cen ve všech měnách
    FE-->>Z: Vykreslí konfigurátor — 3 sloty

    loop pro každý slot
        Z->>FE: Vybere produkt
        FE-->>Z: Orientační cena: 917 Kč → 779,45 Kč
    end
    Note over FE: Výběr běží čistě v prohlížeči,<br/>žádné requesty na backend

    Z->>FE: Klik „Vložit do košíku"
    FE->>BE: POST /eshop-endpoints/123456/multipack/product-set<br/>tělo: shortcode + codes vybraných variant

    alt Sadu pro tuhle kombinaci už někdo sestavil
        BE-->>FE: 200 — code: WT-SET-00042, price: 779.45
    else Nová kombinace
        BE->>BE: Spočítá závaznou cenu — součet mínus sleva %
        BE->>SH: POST /products — type: product-set,<br/>do skryté kategorie multipack-product-set
        SH-->>BE: guid sady + kód varianty WT-SET-00042
        BE->>SH: POST /products/.../images/shop — obrázek sady
        BE->>SH: PUT /products/.../set — položky sady
        BE->>BE: Zaeviduje sadu pro pozdější úklid
        BE-->>FE: 201 — code: WT-SET-00042, price: 779.45,<br/>products: rozpis položek
    end

    FE->>SH: shoptet.cartShared.addToCart — productCode: WT-SET-00042
    SH-->>Z: Balíček je v košíku jako jedna položka
    Z->>SH: Dokončí objednávku
```

Poznámky k diagramu:

- **`GET` je jediný request při načtení stránky.** Celý výběr produktů pak běží v prohlížeči
  nad daty z první odpovědi — žádné další dotazování backendu.
- **`POST` je synchronní** a stojí backend tři sériová volání Shoptet API. Počítejte s latencí
  ve stovkách milisekund až jednotkách sekund. Ve widgetu je proto nutný loading stav
  a pojistka proti dvojímu odeslání.
- **Položky se identifikují kódem varianty** (`code`), ne GUIDem produktu — varianty jednoho
  produktu mají stejný GUID. Kódy se posílají v pořadí slotů.
- **Deduplikace** funguje podle **kombinace kódů** bez ohledu na pořadí — stejná trojice
  v jiném pořadí vrátí tutéž sadu.

---

## 5. Kdo za co odpovídá

| | Multipack backend | Váš frontend | Obchodník (administrace) |
|---|---|---|---|
| Konfigurace balíčků | drží a servíruje | čte přes API | zakládá a edituje |
| Nabídka produktů | synchronizovaná kopie katalogu | vykresluje | vybírá produkty do kategorií |
| Cena | **počítá závaznou cenu sady** | zobrazuje orientační přepočet | nastavuje slevu v % |
| Sada v Shoptetu | zakládá, eviduje, uklízí | nedotýká se jí | nemusí o ní vědět |
| Košík | neřeší | vkládá kód sady nativní funkcí Shoptetu | — |
| UI a texty | neřeší | celé | vkládá shortcode do stránky |

### Co dělá náš backend

- **Drží konfigurace** — počet slotů, slevu, režim seznamů, kategorie a jejich produkty.
  Konfigurace se identifikuje shortcodem.
- **Synchronizuje produktová data ze Shoptetu** do vlastní kopie a z ní servíruje frontendu
  názvy, obrázky, sklad, hodnocení a ceny. Měnové kurzy tahá živě (s denní cache).
- **Počítá závaznou cenu balíčku** — součet cen vybraných produktů mínus sleva konfigurace.
- **Zakládá sadu v Shoptetu** — produkt typu `product-set` ve skryté kategorii
  `multipack-product-set`, s obrázkem a s položkami odpovídajícími výběru.
- **Deduplikuje** — na stejnou kombinaci produktů vrátí už existující sadu místo zakládání nové.
- **Uklízí neobjednané sady** — denně mimo provozní špičku maže sady, ke kterým nevznikla
  objednávka, aby se v katalogu obchodníka nehromadily.

### Co děláte vy (frontend)

- **Celé UI** — rozvržení slotů, výběr produktů, náhledy, dostupnost, hodnocení, responzivita.
- **Načtení konfigurace** z prvního endpointu a vykreslení podle `list_mode`
  (jeden společný seznam vs. N sloupců podle `column_number`).
- **Orientační přepočet ceny** při každé změně výběru — čistě zobrazovací.
- **Validaci výběru** — dokud není obsazený každý slot, tlačítko do košíku je neaktivní.
  Počet odeslaných kódů musí přesně odpovídat počtu slotů, jinak API vrátí 422.
- **Odeslání výběru** na druhý endpoint a zpracování odpovědi (loading, chyby, zákaz double-submitu).
- **Vložení do košíku** nativní funkcí Shoptetu podle vráceného kódu sady.
- Volitelně **rozpad sady v košíku** — v košíku je balíček jedna položka s generickým názvem;
  hezčí je rozepsat, co obsahuje. Data k tomu dostanete v odpovědi z `POST` (pole `products`).

### Co dělá obchodník

- Nainstaluje doplněk (tím vznikne skrytá kategorie pro sady).
- V administraci doplňku **založí konfiguraci**: název, počet slotů 2–5, slevu 1–100 %,
  režim seznamů, kategorie a produkty do nich.
- Zkopíruje si **shortcode** a vloží ho do obsahu stránky, na které má konfigurátor běžet.
- V nastavení doplňku volitelně nastaví **výchozí obrázek sady** a **způsob pojmenování sad**
  (z názvů nebo z kódů produktů).
- Nahraje váš JS a CSS do úložiště e-shopu a zaregistruje je v HTML vložkách.
  Postup viz [`./02-integrace-do-shoptetu.md`](./02-integrace-do-shoptetu.md).

---

## 6. Proč frontend nikdy nepočítá závaznou cenu

Tohle je nejdůležitější pravidlo celé integrace: **cena, kterou zákazník zaplatí, je vždy ta,
kterou vrátí backend v odpovědi na `POST /product-set`.** Přepočet ve widgetu je jen náhled.

Důvody:

1. **Cena sady se zapisuje do Shoptetu.** Backend zakládá reálný produkt s konkrétní cenou.
   Kdyby ji počítal frontend a posílal ji s sebou, byl by to otevřený veřejný endpoint,
   přes který si kdokoli nastaví libovolnou cenu. Proto frontend posílá jen **co** zákazník
   vybral, nikdy **za kolik**.
2. **Backend a widget počítají z jiných vstupů.** Ceny v listingu jsou přepočtené kurzem měny,
   ve které si zákazník e-shop prohlíží, a mohou zohledňovat akční ceny nebo ceník přihlášeného
   zákazníka. Cena sady se skládá ze **základních cen variant v základní měně e-shopu**.
   U e-shopu s jednou měnou, bez akcí a bez ceníků obě čísla sedí. Jinde se lišit mohou.
   Detaily jsou v [`./05-backend.md`](./05-backend.md).
3. **Zdrojová data mohou být čerstvější na jedné straně.** Widget pracuje s daty načtenými
   při zobrazení stránky; zákazník může konfigurátor nechat otevřený hodinu.

Praktický důsledek pro váš kód:

- Před odesláním zobrazujte orientační cenu a označte ji jako orientační, pokud e-shop
  používá ceníky nebo víc měn.
- **Po** úspěšném `POST` pracujte výhradně s vrácenou hodnotou `price` — do souhrnu, do měření,
  do rozpisu v košíku.
- Nikdy neposílejte cenu v požadavku a nespoléhejte, že vaše číslo bude to, co uvidí zákazník
  v košíku.

---

## 7. Životní cyklus sady

```mermaid
flowchart TD
    A["Zákazník klikne<br/>Vložit do košíku"] --> B["Backend založí sadu<br/>ve skryté kategorii<br/>+ zaeviduje ji"]
    B --> C["Sada v košíku<br/>(kód WT-SET-00042)"]
    C --> D{"Vznikne z ní<br/>objednávka?"}
    D -- Ano --> E["Sada zůstává v Shoptetu<br/>kvůli historii objednávky"]
    D -- Ne --> F["Noční úklid ji smaže<br/>ze Shoptetu i z evidence"]
    F --> G["Kód WT-SET-00042<br/>přestane existovat"]
```

Co z toho plyne pro váš kód:

- **Kód sady je dočasný.** Sada, ke které nevznikla objednávka, je určená ke smazání —
  úklid běží denně a nečeká, až sada „zestárne". Sada založená v podvečer a neobjednaná
  může zmizet už při nejbližším nočním běhu.
- **Kód sady proto necachujte.** Neukládejte ho do `localStorage` jako „uložený balíček",
  nepoužívejte ho ve sdílených odkazech, nepředvyplňujte z něj košík při další návštěvě.
  Klidně si ukládejte, **co** si zákazník vybral (kódy variant) — a když se vrátí, zavolejte
  `POST /product-set` znovu. Deduplikace vrátí existující sadu, nebo se založí nová.
- **Rozpis sady v košíku** stavte primárně na datech z odpovědi (`products`), ne na tom,
  co jste si uložili minule.
- Obchodníka to nemusí trápit: sady jsou ve skryté kategorii, v katalogu se neobjeví,
  a neobjednané se samy uklidí.

---

## 8. Kam dál

| Dokument | Co v něm najdete |
|---|---|
| [`./02-integrace-do-shoptetu.md`](./02-integrace-do-shoptetu.md) | Praktické zapojení: stránka se shortcodem, nahrání JS/CSS do úložiště e-shopu, HTML vložky, cache busting, kontrolní seznam po nasazení. |
| [`./03-api-reference.md`](./03-api-reference.md) | Přesný kontrakt obou endpointů: URL, parametry, tvary odpovědí, chybové stavy, CORS, validace. |
| [`./04-vlastni-frontend.md`](./04-vlastni-frontend.md) | Jak si widget napsat: mount, oba režimy seznamů, skládání URL obrázků, add-to-cart, rozpad v košíku, na co si dát pozor. |
| [`./05-backend.md`](./05-backend.md) | Co přesně dělá backend: odkud jsou data, jak vzniká sada, jak se počítá cena, jak funguje úklid, co se stane v okrajových situacích. |
