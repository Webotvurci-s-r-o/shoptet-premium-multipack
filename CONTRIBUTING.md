# Jak přispět

Tenhle repozitář je primárně **naše dokumentace** doplňku Multipack („Sestav si vlastní
balíček") pro Shoptet Premium. Píšeme ji my, ale opravy a doplnění od vás vítáme —
nejlíp víte, kde vám při integraci chyběla informace.

## Našli jste chybu?

**Chyba v dokumentaci nebo ve starteru** (překlep, špatný odkaz, zavádějící postup,
nefunkční ukázka kódu) → **založte issue v tomhle repozitáři**. Ideálně napište:

- který soubor a která sekce,
- co dokumentace tvrdí a jak se to chová ve skutečnosti,
- u kódu minimální ukázka, na které je problém vidět.

**Chyba v API nebo v doplňku** (endpoint vrací něco jiného, než dokumentace popisuje;
sada se nezaloží; administrace se chová divně) → napište na **jsme@webotvurci.cz**.
Backend v tomhle repu není, takže issue tady problém neposune. Do e-mailu přiložte
`projectId`, shortcode, čas a odpověď serveru — bez nich se to na naší straně nedohledá.

**Licence, ceník, přístup k API, testovací konfigurace** → taky **jsme@webotvurci.cz**,
ne issue. Obchodní věci v issue trackeru neřešíme.

## Pull requesty

Vítané, zvlášť u dokumentace. Prosíme:

- jeden PR = jedna věc, popsaná česky,
- u změn ve starteru napište, na jaké šabloně a v jakých prohlížečích jste to ověřili,
- větší přepisy si nejdřív domluvte v issue, ať nepíšete něco, co nezařadíme.

## Co do repa nepatří

- **Klientský kód a data** — implementace konkrétních e-shopů, screenshoty administrace
  klienta, jména a domény klientů.
- **Reálné identifikátory** — produkční `projectId`, shortcody, GUIDy. V příkladech
  používáme smyšlená data (viz níže).
- **Jakékoli přístupové údaje** — hesla, FTP přístupy, tokeny, `.env` soubory.
- **Backend kód** — Multipack je hostovaná služba, její kód veřejný není.

## Styl

- **Česky** — dokumentace, komentáře i texty pro zákazníka. Anglicky zůstávají technické
  identifikátory (`product_count`, `same_lists`) a soubor `LICENSE`.
- **Vanilla JS bez build stepu** — starter nemá závislosti, bundler ani `package.json`
  a musí zůstat spustitelný tak, jak je (nahrát dva soubory na FTP a jet). PR, který
  přidává build pipeline, nezařadíme.
- **CSS pod `.wt-multipack`** — widget běží uvnitř cizí šablony, globální selektory
  rozbíjejí e-shop.
- **Jednotná smyšlená data** napříč dokumentací: e-shop `www.example.cz`, `projectId`
  `123456`, shortcode `w-multipack-ABC12`, konfigurace „Kávový balíček" (3 sloty,
  sleva 15 %), kód sady `WT-SET-00042`.
- **Odkazy mezi dokumenty relativní**, nadpisy číslované jako ve stávajících souborech.

Píšete-li s pomocí AI agenta, dejte mu přečíst [CLAUDE.md](CLAUDE.md) —
je tam kontrakt integrace i seznam omylů, kterých se modely na tomhle API dopouštějí.

## Licence příspěvků

Odesláním PR souhlasíte s tím, že váš příspěvek bude šířen pod licencí
[MIT](LICENSE) jako zbytek repozitáře.
