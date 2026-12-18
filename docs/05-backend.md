# Multipack — co dělá backend

> Doplněk **„Sestav si vlastní balíček"** pro Shoptet Premium (Webotvůrci).
> Tenhle dokument popisuje **chování** našeho backendu — co drží, odkud bere data, jak počítá cenu,
> jak zakládá sadu v Shoptetu a co se stane v okrajových situacích. Není to popis implementace;
> je to popis toho, s čím musíte při integraci počítat.
>
> Přesné tvary requestů a odpovědí najdete v [`./03-api-reference.md`](./03-api-reference.md),
> celkový přehled rolí v [`./01-jak-to-funguje.md`](./01-jak-to-funguje.md).

Příklady v celém dokumentu vycházejí z konfigurace **„Kávový balíček"**: e-shop `123456`
(`www.example.cz`), shortcode `w-multipack-ABC12`, 3 sloty, sleva 15 %.

---

## Obsah

1. [Co backend drží](#1-co-backend-drží)
2. [Odkud se berou produktová data?](#2-odkud-se-berou-produktová-data)
3. [Odkud se berou ceny?](#3-odkud-se-berou-ceny)
4. [Jak přesně vzniká sada?](#4-jak-přesně-vzniká-sada)
5. [Jak se sada jmenuje?](#5-jak-se-sada-jmenuje)
6. [Proč zákazník sady nevidí v katalogu?](#6-proč-zákazník-sady-nevidí-v-katalogu)
7. [Co se stane s neobjednanými sadami?](#7-co-se-stane-s-neobjednanými-sadami)
8. [Co se stane, když…](#8-co-se-stane-když)
9. [Co backend nedělá](#9-co-backend-nedělá)

---

## 1. Co backend drží

Z pohledu obchodníka i frontendu je datový model jednoduchý — tři úrovně.

### Konfigurace

Jedna konfigurace = jeden balíček, který si zákazník může sestavit. E-shop jich může mít víc.

| Nastavení | Rozsah | Poznámka |
|---|---|---|
| Název | 3–100 znaků | Jen pro orientaci v administraci, zákazník ho nevidí. Musí být v rámci e-shopu unikátní. |
| Počet slotů | **2–5** | Kolik produktů zákazník vybírá. Frontend ho dostane jako `product_count` a musí odeslat přesně tolik kódů variant. |
| Sleva | **1–100 %** | Procentní sleva z celkové ceny balíčku. |
| Režim seznamů | `same_lists` / `separate_lists` | Viz níže. |
| Shortcode | generuje backend | `w-multipack-XXXXX`, 17 znaků. Obchodník ho nezadává a nemůže ho změnit. |

Shortcode vzniká automaticky při založení konfigurace a je jediný veřejný identifikátor,
kterým se konfigurace v API dohledává (vždy v rámci konkrétního e-shopu).

### Kategorie a sloty

Uvnitř konfigurace jsou **pojmenované kategorie** — skupiny produktů, které se zákazníkovi
zobrazí pohromadě („Zrnkové kávy", „Doplňky"). Nejde o kategorie katalogu Shoptetu, je to
organizace nabídky uvnitř balíčku. Jak se kategorie mapují na sloty, určuje režim seznamů:

**`same_lists` — společné seznamy**

Všechny sloty nabízejí totéž. Kategorie nemají číslo sloupce (`column_number: null`).
Zákazník si vybírá N produktů z jedné společné nabídky.

```
Kávový balíček (3 sloty, 15 %)
├── Zrnkové kávy: Brazílie 289, Etiopie 329, Kolumbie 299, Espresso směs 249,
│                 Bezkofeinová 269, Guatemala 349
└── Doplňky:      Hořká čokoláda 70 % 129, Karamelový sirup 149

Slot 1 ─┐
Slot 2 ─┼── stejná nabídka (obě kategorie) v každém slotu
Slot 3 ─┘
```

**`separate_lists` — jednotlivé seznamy**

Každý slot má vlastní nabídku. Kategorie nesou `column_number` 1..N a frontend je seskupuje
do sloupců. Zákazník vybírá právě jeden produkt do každého sloupce.

```
Kávový balíček (3 sloty, 15 %)
├── column_number 1 — „Káva":      Brazílie 289, Etiopie 329, Kolumbie 299
├── column_number 2 — „Čokoláda":  Hořká čokoláda 70 % 129
└── column_number 3 — „Sirup":     Karamelový sirup 149
```

Režim se volí při zakládání konfigurace a je její trvalou vlastností — počítejte s tím, že
změna režimu u existující konfigurace znamená založit ji znovu.

### Evidence založených sad

Ke každé sadě, kterou backend v Shoptetu založí, si drží záznam: kód sady, její cenu, název,
identifikátor v Shoptetu a kombinaci produktů, ze které vznikla. Tahle evidence slouží ke dvěma
věcem — k deduplikaci (kapitola 4) a k nočnímu úklidu (kapitola 7).

---

## 2. Odkud se berou produktová data?

**Ze synchronizované kopie katalogu, ne živě ze Shoptetu.**

Backend si drží vlastní kopii produktů e-shopu a `GET`ový endpoint ji servíruje z ní. Znamená to,
že načtení konfigurátoru je rychlé a nezatěžuje Shoptet API ani při vysoké návštěvnosti —
i kdyby na stránku s balíčkem přišlo tisíc lidí za minutu, Shoptet se o tom nedozví.

Z téhle kopie pochází vše, co frontend v listingu dostane:

| Údaj | Poznámka |
|---|---|
| `code` | Kód varianty. Jednoznačně identifikuje položku nabídky a posílá se zpět při zakládání sady. |
| `guid`, `name`, `url` | GUID je stejný identifikátor, jaký Shoptet používá na detailu produktu — dá se podle něj párovat. Varianty jednoho produktu ho ale mají stejný, jako klíč položky proto slouží `code`. |
| `image` | **Jen název souboru na CDN**, ne celá URL. Widget si ji skládá sám, viz [`./04-vlastni-frontend.md`](./04-vlastni-frontend.md). |
| `stock` | Sklad varianty `code`. Chodí jako **řetězec** (např. `"12.000"`). |
| `rating`, `ratingCount` | Průměrné hodnocení a počet hodnocení. |
| `default_category` | Výchozí kategorie produktu v katalogu (název, GUID, viditelnost). |
| `price_<MĚNA>` | Cena pro každou měnu e-shopu zvlášť (`price_CZK`, `price_EUR`, …). Klíče jsou dynamické — nehardcodujte je. |

### Jak často se kopie aktualizuje?

Dvěma způsoby:

1. **Periodická synchronizace** — běží automaticky, v průběhu dne opakovaně a jednou denně
   plošně přes celý katalog.
2. **Ruční obnovení z administrace** — obchodník má v administraci doplňku lištu se stavem
   produktů a tlačítkem k vyžádání čerstvého snapshotu. Používá se, když je potřeba změnu
   propsat hned nebo když do konfigurace přidává právě založený produkt.

Dokud kopie není připravená (typicky hned po instalaci doplňku nebo během obnovení),
administrace nepustí obchodníka do formuláře konfigurace a vyzve ho, aby produkty obnovil.

### Co z toho plyne

- **Změna ceny v Shoptetu se ve widgetu neprojeví v milisekundě.** Projeví se po nejbližší
  synchronizaci, případně hned po ručním obnovení z administrace. Při plánovaných změnách cen
  na to obchodníka upozorněte.
- Totéž platí pro **sklad, název, obrázek i hodnocení** — jsou to hodnoty z posledního snapshotu.
  Pro rozhodování „vyprodáno / skladem" je to v pořádku u běžného obrátkového zboží; u kusového
  sortimentu počítejte s tím, že údaj může být chvíli starý.
- **Nově založený produkt** se v nabídce konfigurace objeví až po synchronizaci. Obchodník ho
  do konfigurace nemůže vybrat dřív, než se objeví v seznamu.
- **Produkt smazaný v Shoptetu** z nabídky zmizí po nejbližší synchronizaci — tiše, bez upozornění
  v administraci. Stojí za to obchodníkovi doporučit, aby po větších zásazích do katalogu
  konfigurace zkontroloval.

---

## 3. Odkud se berou ceny?

Tohle je místo, které je potřeba pochopit přesně, protože ceny ve widgetu a cena sady
nevznikají stejnou cestou.

### Ceny v listingu (co vidí zákazník při výběru)

Backend je počítá z kopie katalogu a doplňuje o měnový přepočet:

- **Měny a kurzy** se tahají **živě ze Shoptetu**, s cache na **1 den**. Pro každou měnu e-shopu
  vznikne v odpovědi jeden klíč `price_<KÓD>`.
- Bez `priceListId` se použije běžná cena produktu (zohledňuje platné akční ceny).
- S `priceListId` (cenová hladina přihlášeného zákazníka) se použije **cena z daného ceníku**.
  Pokud produkt v tom ceníku není, vrátí se **0** — widget na to musí být připravený
  a takový produkt raději nenabízet.

Změna kurzu v Shoptetu se tedy ve widgetu projeví nejpozději do 24 hodin.

### Cena sady (co zákazník zaplatí)

Když zákazník odešle výběr, backend spočítá cenu takto:

```
součet základních cen vybraných variant (v základní měně e-shopu)
− sleva konfigurace v %
= cena sady, zaokrouhlená na 2 desetinná místa
```

Pro náš příklad: 289 + 329 + 299 = 917 Kč, sleva 15 % → **779,45 Kč**. Tahle částka se zapíše
jako cena nově založené sady v Shoptetu a vrátí se frontendu v poli `price`.

### V čem se obojí může rozejít

| Situace | Listing (widget) | Cena sady |
|---|---|---|
| E-shop v jedné měně, bez akcí a ceníků | základní cena | základní cena — **shoda** |
| Zákazník si prohlíží e-shop v EUR | přepočteno kurzem | vždy v **základní měně** e-shopu |
| Produkt má platnou akční cenu | zohledněna | nezohledněna, počítá se základní cena |
| Zákazník má vlastní ceník (`priceListId`) | ceníková cena | nezohledněn, počítá se běžná cena |

**Závazná je vždy `price` z odpovědi `POST /product-set`.** Přepočet ve widgetu je náhled.
U e-shopů s jednou měnou, bez ceníků a bez akcí na produktech v balíčku obě čísla sedí —
a to je většina nasazení. Pokud e-shop používá cenové hladiny nebo běžně dává zboží do akce,
řekněte si to s obchodníkem předem: buď se do balíčku nedávají produkty v akci, nebo se
zákazníkovi zobrazuje cena výslovně jako orientační.

---

## 4. Jak přesně vzniká sada?

Když frontend odešle výběr (shortcode + seznam kódů variant), proběhne tohle:

### 1. Kontrola vstupů

Ověří se, že shortcode odpovídá existující konfiguraci daného e-shopu, že počet kódů
**přesně** odpovídá počtu slotů konfigurace a že každý kód patří do nabídky konfigurace —
v režimu `separate_lists` navíc do sloupce, na jehož pozici v poli stojí.
Dvakrát vybraný stejný produkt se v sadě projeví množstvím 2.

Původní tvar požadavku s GUIDy produktů (`guids`) backend přijímá dál, ale z produktu
s více variantami do sady vždy vezme první variantu.

### 2. Deduplikace

Podle **kombinace kódů** se hledá, jestli už taková sada existuje. Pokud ano, backend
**nic v Shoptetu nezakládá** a vrátí kód a cenu už existující sady (odpověď `200` místo `201`,
tvar je shodný).

Klíč skládá backend ze **seřazených** kódů, takže na pořadí nezáleží: `[A, B, C]`
a `[C, B, A]` vrátí tutéž sadu. Frontend kódy neřadí a posílá je v pořadí slotů.

### 3. Výpočet ceny

Součet základních cen variant mínus sleva v % (viz kapitola 3), zaokrouhleno na 2 desetinná místa.

### 4. Založení produktu v Shoptetu

Backend zavolá Shoptet API a založí produkt typu **`product-set`**:

- viditelný produkt,
- výchozí kategorie = skrytá kategorie `multipack-product-set`,
- jedna varianta s vypočtenou cenou,
- příznaky **atypické dopravy a atypické fakturace** se přenesou z vybraných produktů —
  stačí jeden atypický produkt a celá sada je označená jako atypická. Doprava se tedy
  u balíčku chová stejně jako u nejnáročnější položky v něm.

Z odpovědi si backend odnese identifikátor sady a **kód varianty** — to je ten `code`,
který dostane frontend a kterým se sada vkládá do košíku (v příkladech `WT-SET-00042`).

### 5. Obrázek sady

K sadě se přiřadí obrázek. Použije se **výchozí obrázek nahraný obchodníkem v nastavení
doplňku** (jeden pro celý e-shop, JPG nebo PNG do 2 MB). Pokud obchodník žádný nenahrál,
použije se neutrální zástupný obrázek. Obrázek se objeví v košíku a v objednávce, takže
nahrát vlastní se vyplatí — je to jediné, co zákazník u položky vidí kromě názvu.

### 6. Položky sady

Vybrané produkty se zapíšou jako položky sady. Stejné produkty se seskupí a nastaví se jim
množství podle počtu výskytů. Díky tomu Shoptet ví, z čeho se balíček skládá — projeví se to
ve skladové evidenci i v detailu objednávky.

### 7. Zaevidování a návrat

Backend si sadu zaeviduje (kvůli deduplikaci a úklidu) a vrátí frontendu `code`, `price`
a rozpis vybraných produktů pro zobrazení v košíku.

> **Latence:** kroky 4–6 jsou tři sériová volání Shoptet API a probíhají synchronně během
> požadavku. Počítejte se stovkami milisekund až jednotkami sekund. Ve widgetu je proto nutný
> loading stav a blokace tlačítka proti dvojímu odeslání.

---

## 5. Jak se sada jmenuje?

Název generuje backend spojením vybraných produktů řetězcem `" + "`. Obchodník v nastavení
doplňku volí jeden ze dvou režimů pojmenování:

| Režim | Výsledný název sady |
|---|---|
| **Z názvů produktů** (výchozí) | `Zrnková káva Brazílie 250 g + Zrnková káva Etiopie 250 g + Zrnková káva Kolumbie 250 g` |
| **Z kódů produktů** | `KAVA-BR-250 + KAVA-ET-250 + KAVA-KO-250` |

Nastavení je společné pro celý e-shop, ne pro jednotlivé konfigurace. Tenhle název vidí zákazník
v košíku a v objednávce, takže volba není kosmetická:

- **Názvy** jsou pro zákazníka srozumitelné, ale u 4–5 dlouhých produktů vznikne velmi dlouhý
  řetězec, který se v košíku špatně zalamuje.
- **Kódy** jsou kompaktní a přehledné pro sklad a expedici, zákazníkovi ale nic neřeknou.

Praktické doporučení: u balíčků z 2–3 produktů s krátkými názvy nechte názvy; u pěti slotů
zvažte kódy a rozpad balíčku vykreslete ve widgetu košíku sami z pole `products`, které
dostanete v odpovědi.

---

## 6. Proč zákazník sady nevidí v katalogu?

Po instalaci si doplněk v katalogu Shoptetu založí **neviditelnou kategorii
`multipack-product-set`** a všechny generované sady zakládá do ní.

Sady samotné jsou nastavené jako viditelné produkty — jinak by nešly vložit do košíku —
ale protože jejich jediná kategorie je skrytá, nezobrazí se v navigaci, ve výpisech kategorií
ani ve výchozích exportech postavených na viditelných kategoriích. Zákazník se k nim dostane
jen tou cestou, kterou jste mu připravili: přes konfigurátor.

Obchodník tu kategorii v administraci Shoptetu uvidí a najde v ní generované sady. Je to
očekávaný stav — obsah kategorie se sám průběžně čistí (viz další kapitola). Ručně z ní
nic mazat nemusí a neměl by: ručně smazaná sada, která je zrovna v něčím košíku, vloženou
položku rozbije.

---

## 7. Co se stane s neobjednanými sadami?

Každý nákupní pokus zakládá v Shoptetu produkt. Bez úklidu by se katalog obchodníka
zaplevelil — proto backend **denně o půlnoci** projde všechny evidované sady a u každé se
zeptá Shoptetu, jestli k jejímu kódu existuje objednávka **z posledních 7 dní**:

- **Objednávka existuje** → sada zůstává. Musí zůstat, jinak by se rozpadla historie objednávky.
- **Objednávka neexistuje** → sada se smaže ze Shoptetu i z evidence. Její kód přestane platit.
- Sada, která už v Shoptetu není (třeba ji obchodník smazal ručně), se odstraní jen z evidence.

**Rozhoduje existence objednávky, ne stáří sady.** Sada založená v podvečer a neobjednaná
tedy může zmizet už při nejbližším nočním běhu, ne až za týden.

### Důsledky pro frontend

- **Kód sady je dočasný — necachujte ho.** Neukládejte ho do `localStorage` jako „uložený
  balíček", nepoužívejte ho ve sdílených odkazech ani v e-mailech typu „dokončete nákup".
- Ukládejte si klidně **kódy vybraných variant** a při návratu zákazníka zavolejte
  `POST /product-set` znovu — deduplikace vrátí existující sadu, nebo se vytvoří nová.
- Rozpis balíčku v košíku stavte primárně na datech z aktuální odpovědi.

### Důsledky pro obchodníka

- Balíček ponechaný v košíku přes noc a neobjednaný se může stát neplatným. Pokud e-shop
  cílí na zákazníky, kteří si nechávají košík ležet dny, řekněte si to předem — dá se to
  ošetřit na straně widgetu (znovuvytvoření sady při návratu do košíku).
- Sady, ze kterých vznikla objednávka, v katalogu zůstávají. Skrytá kategorie tedy nebude
  nikdy úplně prázdná a její obsah zhruba odpovídá počtu prodaných balíčků.

---

## 8. Co se stane, když…

### … zákazník vybere vyprodaný produkt

Backend při zakládání sady **nekontroluje sklad ani viditelnost** produktu. Sada se založí
i z vyprodaných položek a co se stane dál, závisí na nastavení e-shopu (jestli obchodník
povoluje prodej do mínusu).

Rozhodnutí je tedy na widgetu: v listingu dostanete `stock` a `default_category.visible`
u každého produktu a je na vás, jestli vyprodané zboží vůbec nabídnete, nebo ho zobrazíte
jako nedostupné. Doporučujeme vyprodané produkty ve výběru blokovat.

### … se změní cena produktu v Shoptetu

Ve widgetu se změna projeví po nejbližší synchronizaci katalogu (nebo hned po ručním obnovení
z administrace), ne okamžitě. Cena sady se počítá z téže synchronizované kopie, takže widget
i sada zůstávají navzájem konzistentní — obojí může být krátce pozadu za katalogem.

### … se změní měnový kurz

Kurzy se cachují na 1 den, takže přepočtené ceny v cizích měnách mohou být až 24 hodin staré.
Cena sady se počítá vždy v základní měně e-shopu, takže kurz do ní nevstupuje.

### … má e-shop víc měn

Listing vrací cenu pro **každou měnu e-shopu** jako samostatný klíč (`price_CZK`, `price_EUR`, …)
a widget si vybere podle měny, ve které zákazník nakupuje. **Cena sady je ale vždy v základní
měně** — Shoptet si ji do ostatních měn přepočítá sám podle svých kurzů. Drobný rozdíl mezi
orientačním součtem ve widgetu a částkou v košíku je proto u cizích měn možný.

### … má zákazník vlastní ceník (B2B)

Když widget předá `priceListId`, listing vrací ceny z toho ceníku. **Do výpočtu ceny sady
ale ceník nevstupuje** — sada se založí za běžnou cenu se slevou konfigurace. U e-shopů
s aktivními cenovými hladinami to řešte domluvou s obchodníkem: buď se balíček pro B2B
nenabízí, nebo se sleva konfigurace nastaví tak, aby výsledek dával smysl i pro ně.

Zvláštní případ: pokud produkt v předaném ceníku vůbec není, vrátí se v listingu cena **0**.
Widget by měl takový produkt vynechat, ať zákazník nevidí nulovou cenu.

### … obchodník smaže konfiguraci

Konfigurace i s kategoriemi zmizí a shortcode přestane platit — `GET` na něj začne vracet 404.
Shortcode ale zůstane napsaný v obsahu stránky, takže widget musí mít ošetřenou chybu načtení,
jinak na stránce zůstane viset holý text `[w-multipack-ABC12]`.

Už založené sady se nemažou hned: zůstanou v Shoptetu a zmizí normálním nočním úklidem,
pokud k nim nevznikla objednávka.

### … obchodník smaže produkt, který je v konfiguraci

Po nejbližší synchronizaci produkt z nabídky konfigurace tiše vypadne — widget ho přestane
nabízet, ostatní produkty fungují dál. Administrace na to obchodníka neupozorní, takže
u konfigurací s malým počtem produktů se vyplatí po zásazích do katalogu zkontrolovat,
že v každém slotu pořád něco je.

### … dva zákazníci sestaví stejný balíček

Druhý dostane díky deduplikaci **tutéž sadu** — v Shoptetu nic nového nevzniká a odpověď
je `200` místo `201`, a to i když zákazníci vybrali produkty do slotů v jiném pořadí.

### … zákazník klikne na „do košíku" dvakrát rychle za sebou

Druhý požadavek se stejnými kódy vrátí tutéž sadu. Přesto ve widgetu tlačítko
po prvním kliknutí zablokujte — ušetříte zbytečné volání Shoptet API a vyhnete se
situacím, kdy se výběr mezi kliknutími změní.

### … je Shoptet API nedostupné

Zakládání sady selže a frontend dostane chybu. Widget musí zobrazit srozumitelnou hlášku
a nechat zákazníka akci zopakovat — po obnovení dostupnosti proběhne bez problémů.
Přesné chybové stavy a jejich tvary jsou v [`./03-api-reference.md`](./03-api-reference.md).

---

## 9. Co backend nedělá

Ať je hranice jasná:

- **Nevkládá nic do košíku.** Vrátí kód sady, vložení řeší frontend nativní funkcí Shoptetu.
- **Nedodává widget.** Žádné HTML, CSS ani JS pro storefront — vzhled a chování jsou vaše.
  Startovní implementaci k rozjezdu najdete v [`./04-vlastni-frontend.md`](./04-vlastni-frontend.md).
- **Nekontroluje dostupnost ani viditelnost** produktů při zakládání sady.
- **Nehlídá za vás skladbu balíčku.** Že zákazník vybírá jen z povolené nabídky a ve správném
  slotu, je odpovědnost widgetu — posílejte výhradně kódy z odpovědi konfiguračního endpointu.
  Kód mimo nabídku nebo ze špatného sloupce backend odmítne s 422, ale zákazník na to v UI
  nemá vůbec narazit.
- **Neposílá webhooky ani notifikace** o vzniku či úklidu sady.
- **Nedělá analytiku.** Měření (zobrazení konfigurátoru, výběr, add-to-cart) si zapojte
  vlastními prostředky e-shopu.

---

## Odkazy

- [`./01-jak-to-funguje.md`](./01-jak-to-funguje.md) — přehled, role, celkové flow
- [`./02-integrace-do-shoptetu.md`](./02-integrace-do-shoptetu.md) — nasazení na e-shop
- [`./03-api-reference.md`](./03-api-reference.md) — přesný kontrakt endpointů
- [`./04-vlastni-frontend.md`](./04-vlastni-frontend.md) — jak si napsat widget
