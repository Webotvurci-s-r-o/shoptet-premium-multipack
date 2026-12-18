# CLAUDE.md — instrukce pro AI agenty

Tenhle soubor čte Claude Code (a jakýkoli jiný agent, který si ho načte) při práci
**s tímhle repozitářem** i při **integraci Multipacku do konkrétního e-shopu**.
Kratší, univerzální variantu pro ostatní nástroje najdeš v [AGENTS.md](AGENTS.md).

Cíl: aby agent, kterého pustí frontend vývojář nad svým projektem, udělal integraci
správně **podle dokumentace** — a nedomýšlel si chování, které tady není popsané.

---

## 1. Co tenhle repozitář je

Veřejná **dokumentace + startovní ukázka** doplňku **Multipack („Sestav si vlastní
balíček")** pro Shoptet Premium od agentury Webotvůrci.

Co tady **je**:

- `docs/` — jak doplněk funguje, jak se nasazuje, přesný kontrakt API, jak si napsat
  vlastní frontend, co dělá backend, řešení potíží,
- `examples/starter/` — funkční vanilla JS widget k převzetí a úpravě.

Co tady **není a nikdy nebude**:

- **zdrojový kód backendu** — Multipack je hostovaná headless služba na
  `https://shoptet.webotvurci.cz`, běží u nás a její kód není veřejný,
- **administrace doplňku** — webová aplikace na naší straně, kde obchodník zakládá
  konfigurace,
- **klientské implementace** — konkrétní widgety konkrétních e-shopů.

Z toho plyne praktický důsledek pro agenta: **v tomhle repu nejde nic „opravit
v backendu".** Když se něco chová jinak, než dokumentace říká, je to buď chyba
integrace, nebo věc na e-mail `jsme@webotvurci.cz` — ne úprava kódu tady.

---

## 2. Mapa repozitáře — když řešíš X, čti Y

| Když řešíš… | Čti |
|---|---|
| Co doplněk vlastně dělá, kdo za co odpovídá, životní cyklus sady | [docs/01-jak-to-funguje.md](docs/01-jak-to-funguje.md) |
| Nasazení na e-shop: FTP, HTML vložky, shortcode ve stránce, cache busting, dataLayer, košík | [docs/02-integrace-do-shoptetu.md](docs/02-integrace-do-shoptetu.md) |
| **Přesný tvar requestů, odpovědí, polí a chyb** — zdroj pravdy pro kontrakt | [docs/03-api-reference.md](docs/03-api-reference.md) |
| Stavbu vlastního widgetu: závazný kontrakt, zákazy, UX checklist, doporučené vzory, FAQ | [docs/04-vlastni-frontend.md](docs/04-vlastni-frontend.md) |
| Chování backendu: odkud jsou data, jak vzniká cena a sada, noční úklid, okrajové situace | [docs/05-backend.md](docs/05-backend.md) |
| „Nefunguje mi to" — symptom → příčina → řešení | [docs/06-faq-a-reseni-problemu.md](docs/06-faq-a-reseni-problemu.md) |
| Hotový kód k převzetí a jeho konfiguraci | [examples/starter/README.md](examples/starter/README.md) |
| Hlášení chyb, PR, styl | [CONTRIBUTING.md](CONTRIBUTING.md) |
| Licenci kódu v repu | [LICENSE](LICENSE) |

Doporučené pořadí čtení pro agenta, který má udělat integraci od nuly:
**01 → 02 → 03 → 04**, `examples/starter/` podle potřeby, `06` až když něco nejde.

---

## 3. Kritická pravidla integrace, která NESMÍŠ porušit

Tohle je závazný kontrakt z [docs/04, §2](docs/04-vlastni-frontend.md#2-minimální-kontrakt-který-musíte-dodržet)
a [§3](docs/04-vlastni-frontend.md#3-co-nesmíte). Porušení kteréhokoli bodu se v praxi
projeví až na e-shopu klienta, ne při vývoji.

1. **Počet slotů ber výhradně z `product_count`** (2–5) z odpovědi GET endpointu.
   *Proč:* v režimu `same_lists` mají všechny kategorie `column_number: null`, takže
   z nich počet slotů nezjistíš — a POST s jiným počtem kódů vrátí 422.

2. **Respektuj `list_mode`.** `same_lists` = všechny sloty sdílejí kompletní nabídku;
   `separate_lists` = do slotu *N* patří jen kategorie s `column_number === N`.
   *Proč:* v `separate_lists` je rozdělení nabídky obchodní záměr obchodníka — zobrazit
   všude všechno znamená prodat balíček v jiném složení, než měl obchodník v plánu.

3. **Položky identifikuj kódem varianty `code` a do POSTu posílej `codes` v pořadí slotů —
   neřaď je.** `guid` produktu jako klíč nepoužívej a `guids` neposílej.
   *Proč:* varianty jednoho produktu mají stejný `guid` — widget klíčovaný podle GUIDu je
   sloučí do jedné položky a sada se přes `guids` založí vždy z první varianty. Deduplikační
   klíč si backend skládá sám ze seřazených kódů, a v `separate_lists` musí kód na pozici *N*
   patřit do sloupce *N + 1*, takže řazení na frontendu by vedlo na 422.

4. **Závazná cena je `price` z odpovědi POSTu.** Cokoli spočítáš na frontendu je náhled;
   po úspěšném POSTu zobrazenou cenu přepiš (výjimka u cizích měn viz
   [docs/04, §2 bod 6](docs/04-vlastni-frontend.md#2-minimální-kontrakt-který-musíte-dodržet)).
   *Proč:* listing a cena sady vznikají z jiných vstupů (akční ceny, ceník zákazníka,
   měnový přepočet), takže se čísla můžou legitimně rozejít.

5. **`code` sady neukládej a necachuj** — ani do `localStorage`, ani do sdílených odkazů,
   ani do e-mailů. Ukládej si maximálně **kódy variant** výběru a POST zavolej znovu.
   *Proč:* sady bez objednávky maže noční úklid, takže `code` platí **nejdéle do nejbližší
   půlnoci** a pak ukazuje na neexistující produkt.

6. **Nikdy nedávej do URL literál `null` jako `priceListId`** — když ceník není celé číslo,
   poslední segment cesty prostě vynech.
   *Proč:* `…/w-multipack-ABC12/null` je neplatná cesta, endpoint vrátí 500, widget tiše
   nenaběhne a na stránce zůstane viditelný holý shortcode.

7. **Escapuj všechna data z API před vložením do DOM** (`textContent`, nebo escape helper,
   když opravdu skládáš HTML). Týká se `name`, `default_category.name`, `url` i názvů
   z odpovědi POSTu.
   *Proč:* názvy produktů plní lidé v administraci e-shopu — `innerHTML` s neescapovaným
   názvem je XSS díra a rozbitý markup.

8. **Do košíku výhradně přes `shoptet.cartShared.addToCart({ productCode, amount })`.**
   Ne vlastní `fetch` na košíkové akce Shoptetu.
   *Proč:* nativní funkce dodá rotující CSRF token, přepočítá košík (doprava zdarma, dárky,
   slevy) a zobrazí standardní feedback šablony; přímý request ochrana zablokuje.

9. **POST posílej jen na skutečné potvrzení zákazníkem a přes single-flight guard.**
   *Proč:* každé volání může v katalogu klienta založit reálný produkt — spekulativní POST
   při každé změně výběru je zaplevelení e-shopu, dvojklik bez guardu odešle dvakrát.

Když si nejsi jistý, jestli tvoje řešení některý bod porušuje, **ověř si tvar dat proti
[docs/03-api-reference.md](docs/03-api-reference.md)** a teprve pak piš kód.

---

## 4. Časté omyly agentů

Chyby, kterých se jazykové modely na tomhle API dopouštějí opakovaně. Než je zopakuješ,
přečti si odpovídající pasáž.

- **Vymýšlení endpointů.** Celé veřejné API jsou **dva** endpointy: `GET
  …/configuration-products/{shortcode}[/{priceListId}]` a `POST …/product-set`. Neexistuje
  `/validate`, `/price`, `/cart`, `/products`, `/configurations`, `/health` ani nic dalšího.
  Když potřebuješ chování, které tyhle dva endpointy nemají, je to práce pro frontend —
  ne pro nový endpoint. Přehled: [docs/03, §1](docs/03-api-reference.md#1-základní-informace).
- **Předpoklad autentizace.** Není API klíč, token, OAuth ani podpis requestu a CSRF token
  se neposílá. E-shop se identifikuje **jen** číslem `projectId` v cestě. Negeneruj hlavičky
  `Authorization`, nevymýšlej `.env` s klíčem k Multipacku.
  Viz [docs/03, §1.4](docs/03-api-reference.md#14-autentizace-a-cors).
- **Počítání závazné ceny na frontendu.** Lokální výpočet je výhradně náhled — viz pravidlo 4
  výše a [docs/03, §5.2](docs/03-api-reference.md#52-cenu-sady-počítá-výhradně-backend).
- **Hardcode 3 slotů.** Příklady v dokumentaci mají 3 sloty, protože 3 má „Kávový balíček".
  Reálná konfigurace má 2–5 slotů a řídí ji `product_count`.
- **Hardcode `price_CZK`.** Klíč je dynamický podle měn e-shopu. Skládej ho:
  `product['price_' + (ctx.currency || 'CZK')]`.
- **Hardcode shortcodu z příkladů.** `w-multipack-ABC12` je **smyšlená hodnota** z dokumentace.
  Skutečný shortcode dostane klient v administraci doplňku; ber ho z konfigurace widgetu
  nebo ze stránky, nikdy ho nezapisuj do kódu jako fakt.
- **`projectId` natvrdo.** `123456` je rovněž smyšlené. Čte se ze Shoptet dataLayeru —
  [docs/02, §5](docs/02-integrace-do-shoptetu.md#5-odkud-frontend-bere-kontext).
- **`stock` jako číslo.** Chodí jako **string** `"42.000"` → `parseFloat(p.stock) > 0`.
- **`image` jako URL.** Je to **jen název souboru včetně query stringu**; URL se skládá —
  [docs/03, §2.4](docs/03-api-reference.md#24-sestavení-url-obrázku). Query string neodstraňuj
  ani neenkóduj znovu.
- **Spouštění widgetu podle `pageType`.** Podmínkou je **přítomnost shortcodu** v obsahu,
  ne typ stránky — [docs/02, §4.2](docs/02-integrace-do-shoptetu.md#42-shortcode-nemusí-být-jen-na-stránce).
- **Přepis `innerHTML` celého kontejneru obsahu.** Zabije listenery a stav všeho ostatního
  na stránce. Nahrazuje se **jen textový uzel** se shortcodem —
  [docs/02, §4.1](docs/02-integrace-do-shoptetu.md#41-jak-skript-shortcode-najde).

---

## 5. Jak si ověřit tvrzení

**Zdroj pravdy pro kontrakt API je [docs/03-api-reference.md](docs/03-api-reference.md).**
Cokoli o URL, polích, typech, status kódech a tvaru chyb ověřuj proti němu — ne proti
starteru, ne proti příkladům v ostatních dokumentech, ne proti své paměti.

Hierarchie zdrojů, když si dokumenty zdánlivě odporují:

1. `docs/03-api-reference.md` — kontrakt (co API vrací a přijímá),
2. `docs/05-backend.md` — chování backendu (proč to tak vrací),
3. `docs/04-vlastni-frontend.md` a `docs/02-integrace-do-shoptetu.md` — doporučené postupy,
4. `examples/starter/` — jedna z možných implementací, **ne** norma.

Pravidla pro agenta:

- **Netvrď nic, co v dokumentaci není.** Když odpověď na otázku nenajdeš, řekni to
  a odkaž uživatele na `jsme@webotvurci.cz` — nedomýšlej si limity, hlavičky, parametry
  ani chování.
- **Necituj starter jako kontrakt.** Např. podpora holého `[w-multipack]` bez ID je
  konvence starteru, ne vlastnost API.
- **Testuj proti testovací konfiguraci, ne proti ostré.** POST zakládá **reálné produkty**
  v e-shopu klienta. Testovací konfiguraci vydáváme na vyžádání.
- **Nespouštěj POST „na zkoušku"** proti cizímu `projectId`. Když nemáš vlastní testovací
  konfiguraci, ověřuj čtením dokumentace, ne voláním API.

---

## 6. Konvence repozitáře

- **Čeština** v dokumentaci, komentářích i UI textech. Anglicky zůstávají jen technické
  identifikátory (`product_count`, `same_lists`, `codes`) a soubor `LICENSE`.
- **Vanilla JS bez build stepu** ve starteru. Žádné závislosti, žádný bundler, žádný
  `package.json`, žádný transpiler — soubory se nahrávají na FTP tak, jak jsou.
  Klient si samozřejmě může postavit vlastní widget v čemkoli, ale **ukázka v tomhle repu
  musí zůstat spustitelná bez instalace**.
- CSS ve starteru je celé zanořené pod kořenovou třídou `.wt-multipack`, barvy přes
  proměnné `--wtm-*`. Nestylujeme holé selektory — widget běží uvnitř cizí šablony.
- Markdown: nadpisy číslované (`## 3. …`, `### 3.1 …`), odkazy mezi dokumenty relativní,
  příklady kompletní a spustitelné.
- **Jednotná smyšlená data napříč celou dokumentací** — drž se jich i v nových textech:

  | Co | Hodnota |
  |---|---|
  | e-shop | `www.example.cz` |
  | `projectId` | `123456` |
  | shortcode | `w-multipack-ABC12` |
  | konfigurace | „Kávový balíček" — 3 sloty, sleva 15 % |
  | kód sady | `WT-SET-00042` |
  | příklad ceny | 289 + 329 + 299 = 917 Kč → **779,45 Kč** |

---

## 7. Co do tohohle repozitáře nepatří

Repo je veřejné. Než sem cokoli zapíšeš, projdi tenhle seznam:

- **Klientské implementace** — kód, styly ani screenshoty konkrétních e-shopů.
- **Jména, domény a identifikátory reálných klientů** — žádná reálná `projectId`, reálné
  shortcody, GUIDy z produkce ani odkazy na živé e-shopy. Používej smyšlená data z §6.
- **Jakékoli přístupové údaje** — hesla, FTP přístupy, tokeny, `.env` soubory, obsah
  administrace. `.gitignore` `.env*` ignoruje, ale spoléhat se na to nestačí.
- **Backend kód** — implementace API, migrace, joby, konfigurace serverů.
- **Osobní údaje** — jména a e-maily jednotlivců. Jediný kontakt v repu je
  `jsme@webotvurci.cz`.
- **Interní poznámky** — roadmapa, ceník partnerských podmínek, provozní detaily
  infrastruktury.

Když si nejsi jistý, jestli něco patří ven: **nepublikuj to a zeptej se člověka.**
