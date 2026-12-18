# AGENTS.md

Instrukce pro AI agenty (Cursor, Copilot, Codex, Claude Code, …) pracující s tímhle
repozitářem nebo s integrací doplňku **Multipack („Sestav si vlastní balíček")** pro
Shoptet Premium.

Tohle je zkrácená verze. Podrobné odůvodnění každého pravidla, mapa dokumentace a seznam
častých omylů jsou v **[CLAUDE.md](CLAUDE.md)** — přečti si ho, než začneš psát kód.

## Co je tenhle repozitář

- Dokumentace + startovní widget. **Backend tady není** — Multipack je hostovaná headless
  služba na `https://shoptet.webotvurci.cz`.
- Nic v tomhle repu neovlivňuje chování API. Chybu v API hlas na `jsme@webotvurci.cz`.

## Kam se podívat

- `docs/01-jak-to-funguje.md` — princip, role, životní cyklus sady.
- `docs/02-integrace-do-shoptetu.md` — FTP, HTML vložky, shortcode, dataLayer, košík.
- `docs/03-api-reference.md` — **zdroj pravdy pro kontrakt API.**
- `docs/04-vlastni-frontend.md` — závazný kontrakt widgetu, zákazy, UX checklist.
- `docs/05-backend.md` — chování backendu (ceny, vznik sady, noční úklid).
- `docs/06-faq-a-reseni-problemu.md` — symptom → příčina → řešení.
- `examples/starter/` — funkční vanilla JS ukázka (jedna z možností, ne norma).

## Závazná pravidla — neporušuj

- **Počet slotů ber z `product_count`** (2–5), nikdy z počtu `column_number` ani natvrdo.
- **Respektuj `list_mode`**: `same_lists` = společná nabídka do všech slotů;
  `separate_lists` = do slotu N jen kategorie s `column_number === N`.
- **Položky klíčuj podle `code` (kód varianty), ne podle `guid`**, a do POSTu posílej `codes`
  v pořadí slotů, **neřazené**. Varianty jednoho produktu mají stejný `guid`; deduplikaci
  řeší backend sám a v `separate_lists` musí kód na pozici N patřit do sloupce N + 1.
- **Závazná cena je `price` z odpovědi POSTu.** Lokální výpočet je jen náhled.
- **`code` sady neukládej ani necachuj** — platí nejdéle do nejbližší půlnoci. Ukládej kódy
  variant výběru a volej POST znovu.
- **Nikdy literál `null` v URL jako `priceListId`** — když ceník není celé číslo, segment
  vynech (jinak HTTP 500).
- **Escapuj všechna data z API před vložením do DOM** (`textContent` nebo escape helper).
- **Do košíku výhradně `shoptet.cartShared.addToCart({ productCode, amount })`** — vlastní
  `fetch` na košík blokuje CSRF ochrana Shoptetu.
- **POST posílej jen na klik „do košíku"** a přes single-flight guard. Každé volání může
  založit reálný produkt v e-shopu klienta.

## Nevymýšlej si

- **API má přesně dva endpointy**: `GET …/multipack/configuration-products/{shortcode}[/{priceListId}]`
  a `POST …/multipack/product-set`. Žádné jiné neexistují.
- **Žádná autentizace**: bez API klíče, tokenu, OAuth i CSRF. E-shop identifikuje jen
  `projectId` v cestě URL. Negeneruj hlavičku `Authorization`.
- **Nehardcoduj** 3 sloty, `price_CZK` (klíč je dynamický podle měny), shortcode ani
  `projectId` z příkladů — `w-multipack-ABC12` a `123456` jsou smyšlené hodnoty.
- **`stock` je string** (`"42.000"`) → `parseFloat`. **`image` je jen název souboru**, ne URL.
- Widget spouštěj podle **přítomnosti shortcodu** na stránce, ne podle `pageType`.
- Shortcode nahrazuj **v textovém uzlu**, ne přepsáním `innerHTML` kontejneru obsahu.

## Ověřování

- Každé tvrzení o API ověř proti `docs/03-api-reference.md`. Když tam odpověď není,
  napiš, že ji neznáš, a odkaž na `jsme@webotvurci.cz`. Nedomýšlej.
- `examples/starter/` necituj jako kontrakt — je to implementace, ne specifikace.
- Nezkoušej POST proti ostré konfiguraci: zakládá **reálné produkty** v e-shopu.
  Testovací konfiguraci vydáváme na vyžádání.

## Konvence

- Dokumentace, komentáře i UI texty **česky**; anglicky jen technické identifikátory
  a `LICENSE`.
- Starter je **vanilla JS bez build stepu a bez závislostí** — musí zůstat spustitelný
  bez instalace čehokoli.
- CSS zanořené pod `.wt-multipack`, žádné globální selektory.
- Smyšlená data drž jednotná: `www.example.cz`, `projectId` `123456`,
  shortcode `w-multipack-ABC12`, „Kávový balíček" (3 sloty, 15 %), kód sady `WT-SET-00042`.

## Do repa nepatří

Klientský kód a screenshoty, reálná `projectId`, shortcody a GUIDy z produkce, jména
a domény klientů, přístupové údaje a `.env`, backend kód, osobní údaje. Jediný kontaktní
e-mail v repu je `jsme@webotvurci.cz`. Když si nejsi jistý, nepublikuj a zeptej se člověka.
