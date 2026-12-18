# Multipack — Sestav si vlastní balíček

Dokumentace pro frontend vývojáře a agentury, kteří si nad naším backendem staví
vlastní frontend doplňku **[Sestav si vlastní balíček](https://www.webotvurci.cz/sluzby/shoptet/shoptet-premium-e-shop-bez-limitu/dynamicke-sady-balicky-na-miru/)**
pro Shoptet Premium.

## Co Multipack dělá

Zákazník si přímo na e-shopu poskládá balíček z povoleného sortimentu — u každé
položky vidí fotku, cenu, hodnocení a dostupnost, cena a úspora se přepočítávají
při každé změně. V okamžiku nákupu z výběru vznikne přes Shoptet API **skutečná
produktová sada** se zvýhodněnou cenou, která projde košíkem, fakturací, dopravou
i exportem do ERP jako každý jiný produkt.

## Pro koho tenhle repozitář je

Backend je **headless**: drží konfiguraci balíčků, synchronizuje produktová data,
počítá závaznou cenu a zakládá sady v Shoptetu. Frontend — vzhled, chování,
UX — je celý váš.

Typicky jste:

- **agentura nebo vývojář, který se stará o klientův e-shop** a chce mít frontend
  plně pod kontrolou (a nikoho cizího nepouštět do šablony ani ke kódu),
- **e-shop s vlastním vývojářem**, který si chce widget vyladit přesně podle
  své šablony.

My dodáme licenci, backend, API a tuhle dokumentaci. Vy si postavíte frontend —
klidně na našem starteru, klidně úplně po svém.

## Kudy do toho

| Dokument | Co v něm najdete |
|---|---|
| [Jak to funguje](docs/01-jak-to-funguje.md) | Pojmy, architektura FE ↔ BE ↔ Shoptet, životní cyklus sady. Začněte tady. |
| [Integrace do Shoptetu](docs/02-integrace-do-shoptetu.md) | Krok za krokem: FTP, HTML vložky, stránka se shortcodem, dataLayer, košík. |
| [API reference](docs/03-api-reference.md) | Oba endpointy pole po poli, chybové stavy, kompletní příklady. |
| [Vlastní frontend](docs/04-vlastni-frontend.md) | Závazný kontrakt, co je čistě na vás, UX checklist, doporučené vzory, FAQ. |
| [Backend](docs/05-backend.md) | Co přesně dělá naše strana: odkud jsou data, jak vzniká sada, úklid. |
| [FAQ a řešení problémů](docs/06-faq-a-reseni-problemu.md) | Rychlý index „symptom → příčina → řešení". Sem koukněte, když něco nefunguje. |
| [Starter](examples/starter/README.md) | Hotový vanilla JS widget k převzetí a úpravě. Odrazový můstek, ne povinnost. |

Pracujete s AI agentem (Claude Code, Cursor, Copilot)? Repo pro něj obsahuje
[CLAUDE.md](CLAUDE.md) a [AGENTS.md](AGENTS.md) — mapu dokumentace, závazná pravidla
integrace a seznam omylů, kterých se modely na tomhle API dopouštějí. Dejte mu je přečíst
dřív, než začne psát kód.

## Rychlý start

1. Od nás dostanete **shortcode konfigurace** (např. `w-multipack-ABC12`) a přístup
   do administrace balíčků.
2. Nahrajete [starter](examples/starter/) (nebo vlastní implementaci) na Shoptet
   FTP a zaregistrujete přes HTML vložky — viz
   [integrace](docs/02-integrace-do-shoptetu.md).
3. Do obsahu libovolné stránky vložíte shortcode `[w-multipack-ABC12]`.
4. Widget si přes [API](docs/03-api-reference.md) načte konfiguraci a produkty,
   zákazník poskládá balíček a vrácený kód sady putuje nativně do košíku.

Celé FE API jsou **dva endpointy** — jeden GET na konfiguraci s produkty, jeden
POST na založení sady. Bez API klíčů, bez OAuth, CORS je otevřený.

```js
const cfg = await fetch(
  `https://shoptet.webotvurci.cz/eshop-endpoints/${projectId}/multipack/configuration-products/w-multipack-ABC12`,
  { credentials: "omit" }
).then((r) => r.json());
// … zákazník vybere produkty …
const res = await fetch(
  `https://shoptet.webotvurci.cz/eshop-endpoints/${projectId}/multipack/product-set`,
  {
    method: "POST",
    credentials: "omit",
    headers: { "Content-Type": "application/json" },
    // kódy variant (product.code) v pořadí slotů, neřadit
    body: JSON.stringify({ shortcode: "w-multipack-ABC12", codes: vybraneKody }),
  }
);
if (!res.ok) throw new Error(`Sadu se nepodařilo založit (HTTP ${res.status})`);
const { code, price } = await res.json();
window.shoptet.cartShared.addToCart({ productCode: code });
```

## Předpoklady

- **[Shoptet Premium](https://www.shoptetpremium.cz/)** — doplněk potřebuje otevřené
  Shoptet API kvůli synchronizaci katalogu (ceny, sklad, hodnocení) a zakládání sad.
  Na nižších tarifech Shoptetu Multipack nefunguje.
- **Aktivní licence Multipack** od Webotvůrců.

## Licence

**Kód a dokumentace v tomhle repozitáři jsou pod licencí [MIT](LICENSE)** — vezměte si je,
upravte, nasaďte u klienta, forkněte. Starter je váš, jakmile ho stáhnete.

**Samotný doplněk Multipack** — backend, API a administrace balíčků — je **komerční služba
provozovaná Webotvůrci**. MIT se na něj nevztahuje: k provozu na e-shopu potřebujete
aktivní licenci od nás.

## Přispívání

Chybu v dokumentaci nebo ve starteru hlaste jako issue, chybu v API na e-mail níž.
Podrobnosti v [CONTRIBUTING.md](CONTRIBUTING.md).

## Kontakt a podpora

Licence, testovací konfigurace, dotazy k API: **jsme@webotvurci.cz**

- [Sestav si vlastní balíček](https://www.webotvurci.cz/sluzby/shoptet/shoptet-premium-e-shop-bez-limitu/dynamicke-sady-balicky-na-miru/) — produktová stránka: co doplněk umí, ceník, ukázka
- [Webotvůrci mezi Shoptet profesionály](https://partneri.shoptet.cz/profesionalove/webotvurci/) — náš profil v oficiálním katalogu partnerů Shoptetu
- [Shoptet Premium](https://www.shoptetpremium.cz/) — tarif, který doplněk vyžaduje

Všechna data v příkladech (produkty, ceny, identifikátory) jsou smyšlená.
