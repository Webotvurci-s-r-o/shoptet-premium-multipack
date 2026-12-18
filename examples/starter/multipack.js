/*!
 * Multipack – ukázková („starter") implementace frontendového widgetu
 * doplňku „Sestav si vlastní balíček" pro Shoptet Premium.
 *
 * Doplněk je headless: backend poskytuje dva veřejné endpointy, vzhled a chování
 * widgetu si píše e-shop sám. Tenhle soubor je funkční odrazový můstek, ne dogma –
 * klidně ho přepište, jen si pohlídejte kontrakt s API (viz ../../docs/03-api-reference.md).
 *
 * Vanilla ES6+, žádné závislosti, žádný build step. Nahrává se přes FTP
 * do /user/documents/multipack/ a registruje se HTML vložkou v patičce.
 *
 * Autor: Webotvůrci s.r.o. – https://www.webotvurci.cz/
 * Licence: MIT (dělejte si s tím, co potřebujete)
 */
(function () {
    'use strict';

    /* ==================================================================
     * 1) KONFIGURACE – jediné místo, kde měníte technické nastavení
     * ================================================================== */

    const MULTIPACK_CONFIG = {
        /**
         * Základ URL našeho API. Měňte jen tehdy, když od nás dostanete jinou adresu.
         * @type {string}
         */
        baseUrl: 'https://shoptet.webotvurci.cz',

        /**
         * Výchozí shortcode konfigurace balíčku BEZ hranatých závorek.
         * Najdete ho v administraci doplňku, má vždy 17 znaků (např. `w-multipack-ABC12`).
         *
         * Použije se jen tehdy, když provozovatel vloží do stránky holý `[w-multipack]`
         * bez ID. Když je ve stránce `[w-multipack-ABC12]`, vyhrává ID ze stránky –
         * jeden nahraný skript tak obslouží libovolný počet stránek a konfigurací.
         * @type {string|null}
         */
        shortcode: 'w-multipack-ABC12',

        /**
         * Selektor kontejneru, ve kterém widget hledá shortcode.
         * `.content-inner` je v Shoptetu obsah stránky (Obsah → Stránky).
         * @type {string}
         */
        contentSelector: '.content-inner',

        /**
         * Obrázky produktů. API vrací jen název souboru včetně query stringu
         * (`"1021-1_zrnkova-kava-brazilie-250-g.jpg?ff=1&x=1024&y=768&q=85&ts=…&sg=…"`),
         * výslednou URL skládáme jako `{imageCdnBase}/{doména}/user/shop/{imageVariant}/{soubor}`.
         * Varianty, které Shoptet generuje: orig | big | detail | related | small.
         * @type {string}
         */
        imageCdnBase: 'https://cdn.myshoptet.com/usr',
        /** @type {string} */
        imageVariant: 'orig',

        /**
         * Zástupný obrázek prázdného slotu. Výchozí hodnota je neutrální inline SVG,
         * aby starter fungoval bez dalších souborů – klidně ji nahraďte cestou
         * k vlastnímu obrázku (např. `/user/documents/multipack/placeholder.svg`).
         * @type {string}
         */
        placeholderImage:
            "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 96 96'%3E" +
            "%3Crect width='96' height='96' fill='%23f1f3f5'/%3E" +
            "%3Cpath d='M48 32v32M32 48h32' stroke='%23c2c8d0' stroke-width='4' stroke-linecap='round'/%3E%3C/svg%3E",

        /**
         * Měnové fallbacky pro případ, že Shoptet dataLayer není k dispozici
         * (např. při lokálním testování mimo e-shop).
         * @type {string}
         */
        currency: 'CZK',
        /** @type {string} */
        currencySymbol: 'Kč',
        /** Počet desetinných míst v ceně, když ho dataLayer neuvede. @type {number} */
        priceDecimals: 0,
        /** Locale pro `Intl.NumberFormat` (oddělovače tisíců a desetin). @type {string} */
        locale: 'cs-CZ',

        /**
         * Sleva v procentech použitá, než dorazí odpověď API. Reálnou hodnotu
         * vždy přepíše `data.discount` z konfigurace. @type {number}
         */
        fallbackDiscount: 0,

        /**
         * Nad tímhle počtem kusů se místo přesného čísla zobrazí „skladem více než X ks".
         * @type {number}
         */
        stockThreshold: 5,

        /** Maximální počet balíčků v jedné objednávce. @type {number} */
        maxQuantity: 99,

        /** Vyprodané produkty (stock = 0) nepůjde vybrat. @type {boolean} */
        disableSoldOut: true,

        /**
         * Po úspěšném vytvoření sady přepsat orientační cenu závaznou cenou z API.
         * Pozor: API vrací cenu v ZÁKLADNÍ měně e-shopu. Na e-shopech s více měnami
         * tohle vypněte, jinak byste zákazníkovi v cizí měně ukázali částku v korunách.
         * @type {boolean}
         */
        useApiPriceInSummary: true,

        /** Ladicí výpisy do konzole. V produkci nechte `false`. @type {boolean} */
        debug: false,
    };

    /* ==================================================================
     * 2) TEXTY – všechny řetězce viditelné zákazníkovi na jednom místě
     * ================================================================== */

    const MULTIPACK_TEXTS = {
        /** Nadpis nad konfigurátorem. */
        heading: 'Sestavte si vlastní balíček',
        /** Podtitulek. `count` = počet slotů, `discount` = sleva v %. */
        lead: (count, discount) =>
            discount > 0
                ? `Vyberte ${count} ${plural(count, 'produkt', 'produkty', 'produktů')} a máte je se slevou ${discount} %.`
                : `Vyberte ${count} ${plural(count, 'produkt', 'produkty', 'produktů')} a vložte si je do košíku jedním kliknutím.`,

        /** Popisek slotu, když kategorie nemá vlastní název (režim `same_lists`). */
        slotLabel: (index) => `Produkt ${index}`,
        /** První (prázdná) položka v roletce. */
        selectPlaceholder: 'Vyberte produkt',
        /** Název v kartě prázdného slotu. */
        emptySlotName: 'Zatím nevybráno',
        /** Alt text zástupného obrázku. */
        emptySlotImageAlt: 'Prázdný slot balíčku',
        /** Odkaz na detail produktu. */
        productDetail: 'Detail produktu',

        /** Popisek u hodnocení, když nějaké je. */
        ratingWithCount: (count) => `Hodnocení (${count})`,
        /** Popisek u hodnocení, když žádné není. */
        ratingNone: 'Bez hodnocení',
        /** Přístupnostní popis hvězdiček. */
        ratingAria: (value) => `Hodnocení ${value} z 5`,

        /** Dostupnost – vyprodáno. */
        stockSoldOut: 'Vyprodáno',
        /** Dostupnost nad prahem `stockThreshold`. */
        stockMany: (threshold) => `Skladem více než ${threshold} ks`,
        /** Dostupnost pod prahem. */
        stockFew: (count) => `Skladem ${count} ks`,
        /** Přípona v roletce u vyprodaného produktu. */
        soldOutSuffix: ' – vyprodáno',

        /** Cena vybraných produktů bez slevy. */
        priceOriginal: 'Cena samostatně',
        /** Cena celého balíčku. */
        pricePack: 'Cena balíčku',
        /** Kolik zákazník ušetří. */
        savings: (amount, percent) => `Ušetříte ${amount} (${percent} %)`,
        /** Produkt bez ceny (např. chybí v ceníku zákazníka). */
        priceUnavailable: 'Cena na dotaz',

        /** Popisek množstevního přepínače. */
        quantity: 'Počet balíčků',
        /** aria-label tlačítka „−". */
        quantityDecrease: 'Snížit počet balíčků',
        /** aria-label tlačítka „+". */
        quantityIncrease: 'Zvýšit počet balíčků',

        /** Hlavní tlačítko. */
        addToCart: 'Vložit balíček do košíku',
        /** Tlačítko během odesílání. */
        adding: 'Vkládám do košíku…',
        /** Hláška po úspěšném vložení. */
        added: 'Balíček byl vložen do košíku.',
        /** Hláška, když zákazník nevyplnil všechny sloty. */
        selectAll: (count) =>
            `Vyberte prosím ${count} ${plural(count, 'produkt', 'produkty', 'produktů')}.`,

        /** Stav načítání. */
        loading: 'Načítám nabídku balíčku…',
        /** Nadpis chybového stavu. */
        errorTitle: 'Balíček se teď nepodařilo načíst',
        /** Text chybového stavu. */
        errorBody: 'Zkuste to prosím znovu, nebo stránku načtěte znovu za chvíli.',
        /** Tlačítko opakování. */
        errorRetry: 'Zkusit znovu',
        /** Chyba při vytváření sady / vkládání do košíku. */
        cartError: 'Balíček se nepodařilo vložit do košíku. Zkuste to prosím znovu.',
        /** Košík Shoptetu není na stránce dostupný. */
        cartApiMissing: 'Košík e-shopu není dostupný. Načtěte prosím stránku znovu.',
    };

    /* ==================================================================
     * 3) TYPY ODPOVĚDÍ API (JSDoc)
     *    Kompletní kontrakt: ../../docs/03-api-reference.md
     * ================================================================== */

    /**
     * Produkt z `GET …/configuration-products/…`.
     * @typedef {Object} ApiProduct
     * @property {string} code            Kód varianty (max. 64 znaků) – posílá se zpět v POST jako `codes[]`
     * @property {string} guid            GUID produktu – jen informativně, dvě varianty mají stejný GUID
     * @property {string} name            Název produktu
     * @property {string|null} url        URL detailu produktu na e-shopu
     * @property {string|null} image      POUZE název souboru na CDN, ne celá URL
     * @property {string} stock           POZOR: string, např. `"12.000"`
     * @property {number} rating          Průměrné hodnocení 0–5
     * @property {number} ratingCount     Počet hodnocení
     * @property {{guid: (string|null), name: (string|null), visible: (boolean|null)}} [default_category]
     * ... plus dynamické klíče `price_{KÓD_MĚNY}` (number), jeden pro každou měnu e-shopu.
     */

    /**
     * Kategorie / slot z `GET …/configuration-products/…`.
     * @typedef {Object} ApiCategory
     * @property {string} name                  Název kategorie (zobrazujeme jako skupinu v roletce)
     * @property {number|null} column_number    `null` v režimu `same_lists`, 1..product_count v `separate_lists`
     * @property {ApiProduct[]} products
     */

    /**
     * Tělo odpovědi `GET …/configuration-products/…`.
     * @typedef {Object} ApiConfigurationResponse
     * @property {{product_count: number, discount: number, list_mode: ('same_lists'|'separate_lists'), categories: ApiCategory[]}} data
     */

    /**
     * Tělo odpovědi `POST …/product-set` (stejné pro 200 i 201).
     * @typedef {Object} ApiProductSetResponse
     * @property {string} code    Kód varianty vytvořené sady – tímhle se vkládá do košíku
     * @property {number} price   ZÁVAZNÁ cena sady po slevě, v základní měně e-shopu
     * @property {Array<{code: (string|null), name: string, image: (string|null)}>} products
     */

    /**
     * Interní tvar produktu po normalizaci (to, s čím pracuje widget).
     * @typedef {Object} Product
     * @property {string} code       Kód varianty – identifikátor položky ve widgetu i v POST
     * @property {string} name
     * @property {string} label      Název pro UI; u více variant téhož názvu doplněný o kód
     * @property {string} url
     * @property {string} image      Hotová URL obrázku
     * @property {number} price      Cena v aktivní měně (0 = neznámá)
     * @property {number} stock      Sklad převedený na číslo
     * @property {number} rating
     * @property {number} ratingCount
     */

    /* ==================================================================
     * 4) POMOCNÉ FUNKCE
     * ================================================================== */

    /**
     * Escapuje řetězec před vložením do HTML. VŠECHNA data z API musí projít tudy –
     * názvy produktů i kategorií zadává provozovatel e-shopu, takže je nepovažujeme
     * za důvěryhodné.
     * @param {*} value
     * @returns {string}
     */
    function esc(value) {
        return String(value === null || value === undefined ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    /**
     * Česká pluralizace pro 1 / 2–4 / 5+.
     * @param {number} count
     * @param {string} one
     * @param {string} few
     * @param {string} many
     * @returns {string}
     */
    function plural(count, one, few, many) {
        if (count === 1) return one;
        if (count >= 2 && count <= 4) return few;
        return many;
    }

    /**
     * Bezpečný převod na číslo (API posílá `stock` jako string a ceny občas jako null).
     * @param {*} value
     * @param {number} [fallback=0]
     * @returns {number}
     */
    function toNumber(value, fallback) {
        const number = Number(value);
        return Number.isFinite(number) ? number : (fallback || 0);
    }

    /**
     * Vrátí číslo, nebo `null` (nula z `Number(null)` nás nesmí zmást).
     * @param {*} value
     * @returns {number|null}
     */
    function toNumberOrNull(value) {
        if (value === null || value === undefined || value === '') return null;
        const number = Number(value);
        return Number.isFinite(number) ? number : null;
    }

    /**
     * Přečte Shoptet dataLayer. Nejdřív zkusí oficiální helper `getShoptetDataLayer()`,
     * pak projde `window.dataLayer` odzadu.
     * @returns {Object|null}
     */
    function readShoptetDataLayer() {
        try {
            if (typeof window.getShoptetDataLayer === 'function') {
                const data = window.getShoptetDataLayer();
                if (data && typeof data === 'object') return data;
            }
        } catch (error) {
            /* helper nemusí být na všech šablonách – pokračujeme fallbackem */
        }

        if (Array.isArray(window.dataLayer)) {
            for (let i = window.dataLayer.length - 1; i >= 0; i -= 1) {
                const entry = window.dataLayer[i];
                if (entry && entry.shoptet && entry.shoptet.projectId !== undefined) {
                    return entry.shoptet;
                }
            }
        }
        return null;
    }

    /* ==================================================================
     * 5) WIDGET
     * ================================================================== */

    class Multipack {
        /**
         * @param {Object} config Viz `MULTIPACK_CONFIG`
         * @param {Object} texts  Viz `MULTIPACK_TEXTS`
         */
        constructor(config, texts) {
            this.config = config;
            this.texts = texts;

            /** Kořenový element widgetu. @type {HTMLElement|null} */
            this.root = null;
            /** Shortcode použitý pro API volání. @type {string|null} */
            this.shortcode = null;
            /** Unikátní prefix pro id atributy (kvůli `<label for>`). @type {string} */
            this.uid = 'wtm-' + Math.random().toString(36).slice(2, 8);

            /** Kontext ze Shoptet dataLayeru. @type {Object} */
            this.context = {
                projectId: null,
                currency: config.currency,
                currencySymbol: config.currencySymbol,
                priceDecimals: config.priceDecimals,
                priceListId: null,
            };

            /* ---- stav widgetu (žádný stav v DOM) ---- */
            /** Počet slotů = `product_count` z API. @type {number} */
            this.productCount = 0;
            /** Sleva v procentech. @type {number} */
            this.discount = config.fallbackDiscount;
            /** Sloty konfigurátoru. @type {Array<{label: string, categories: Array}>} */
            this.slots = [];
            /** Kódy variant vybrané v jednotlivých slotech (index = slot). @type {Array<string|null>} */
            this.selection = [];
            /** Rychlé dohledání produktu podle kódu varianty. @type {Map<string, Product>} */
            this.productsByCode = new Map();
            /** Počet balíčků. @type {number} */
            this.quantity = 1;
            /**
             * Závazná cena jednoho balíčku z odpovědi `POST /product-set`.
             * `null`, dokud sadu nevytvoříme – do té doby zobrazujeme vlastní odhad.
             * @type {number|null}
             */
            this.finalPackPrice = null;
            /** Probíhá POST? Ochrana proti dvojkliku. @type {boolean} */
            this.submitting = false;
        }

        /* ---------------- bootstrap ---------------- */

        /**
         * Najde shortcode, vytvoří mount point a načte konfiguraci.
         * Když na stránce shortcode není, tiše skončí – skript se načítá na všech
         * stránkách e-shopu, takže mlčení je správné chování.
         */
        init() {
            const container = document.querySelector(this.config.contentSelector);
            if (!container) return;

            const mounted = this.mount(container);
            if (!mounted) return;

            this.bindEvents();
            this.load();
        }

        /**
         * Najde textový shortcode a nahradí JEN jeho (ne celý obsah stránky) mount pointem.
         * Používáme dělení textového uzlu, ne `innerHTML` – tím zůstanou zachované
         * event listenery i stav všeho ostatního, co v obsahu stránky je.
         * @param {HTMLElement} container
         * @returns {boolean} `true`, když byl shortcode nalezen
         */
        mount(container) {
            // Formát shortcodu je daný backendem: prefix + přesně 5 znaků [A-Z0-9],
            // case-sensitive (`[w-multipack-abc12]` se schválně nenajde).
            // Zápis bez ID – holé `[w-multipack]` s fallbackem na `MULTIPACK_CONFIG.shortcode`
            // – je konvence tohohle starteru, ne součást kontraktu API.
            const pattern = /\[w-multipack(?:-([A-Z0-9]{5}))?\]/;
            const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null);

            let node = walker.nextNode();
            while (node) {
                const match = pattern.exec(node.nodeValue);
                if (match) {
                    // ID ze stránky má přednost před configem – jeden skript tak obslouží
                    // libovolný počet stránek a konfigurací.
                    const shortcode = match[1] ? 'w-multipack-' + match[1] : this.config.shortcode;

                    // Rozdělíme textový uzel tak, aby prostřední část byl přesně shortcode.
                    const shortcodeNode = node.splitText(match.index);
                    shortcodeNode.splitText(match[0].length);

                    const root = document.createElement('div');
                    root.className = 'wt-multipack';
                    root.setAttribute('data-state', 'loading');
                    shortcodeNode.parentNode.replaceChild(root, shortcodeNode);

                    // I když shortcode nedokážeme určit, holý text ze stránky mizí.
                    if (!shortcode) return false;

                    this.root = root;
                    this.shortcode = shortcode;
                    this.renderLoading();
                    return true;
                }
                node = walker.nextNode();
            }
            return false;
        }

        /**
         * Vytáhne z dataLayeru všechno, co potřebujeme, s guardy na chybějící hodnoty.
         * @returns {Object}
         */
        readContext() {
            const layer = readShoptetDataLayer() || {};
            const currencyInfo = (layer.currencyInfo && typeof layer.currencyInfo === 'object')
                ? layer.currencyInfo
                : {};
            const customer = (layer.customer && typeof layer.customer === 'object') ? layer.customer : {};

            return {
                projectId: layer.projectId !== undefined && layer.projectId !== null
                    ? String(layer.projectId)
                    : null,
                currency: layer.currency || this.config.currency,
                currencySymbol: currencyInfo.symbol || this.config.currencySymbol,
                priceDecimals: Number.isInteger(currencyInfo.priceDecimalPlaces)
                    ? currencyInfo.priceDecimalPlaces
                    : this.config.priceDecimals,
                // Když ceník není, segment v URL vynecháme. Literál "null" v cestě
                // vrací HTTP 500 – to je klasický zdroj „widget se tiše nenačetl".
                priceListId: toNumberOrNull(customer.priceListId),
            };
        }

        /**
         * Delegované posluchače. Navěšujeme jednou na kořen, takže překreslení
         * vnitřku widgetu nic nerozbije.
         */
        bindEvents() {
            this.root.addEventListener('change', (event) => {
                const select = event.target.closest('[data-slot-select]');
                if (select) {
                    this.selectProduct(Number(select.dataset.slotSelect), select.value);
                    return;
                }
                const input = event.target.closest('[data-quantity-input]');
                if (input) this.setQuantity(parseInt(input.value, 10));
            });

            this.root.addEventListener('click', (event) => {
                const button = event.target.closest('button[data-action]');
                if (!button || !this.root.contains(button)) return;

                switch (button.dataset.action) {
                    case 'quantity-down':
                        this.setQuantity(this.quantity - 1);
                        break;
                    case 'quantity-up':
                        this.setQuantity(this.quantity + 1);
                        break;
                    case 'submit':
                        this.submit();
                        break;
                    case 'retry':
                        this.renderLoading();
                        this.load();
                        break;
                    default:
                        break;
                }
            });
        }

        /* ---------------- data ---------------- */

        /**
         * `GET /eshop-endpoints/{projectId}/multipack/configuration-products/{shortcode}[/{priceListId}]`
         * @returns {string}
         */
        buildConfigurationUrl() {
            const segments = [
                String(this.config.baseUrl).replace(/\/+$/, ''),
                'eshop-endpoints',
                encodeURIComponent(this.context.projectId),
                'multipack',
                'configuration-products',
                encodeURIComponent(this.shortcode),
            ];
            if (this.context.priceListId !== null) {
                segments.push(encodeURIComponent(this.context.priceListId));
            }
            return segments.join('/');
        }

        /** Načte konfiguraci a vykreslí widget (nebo chybový stav). */
        load() {
            // Kontext čteme při každém pokusu – dataLayer může doplnit jiný skript
            // až po nás a „Zkusit znovu" tak má šanci uspět.
            this.context = this.readContext();
            this.log('kontext', this.context, 'shortcode', this.shortcode);

            if (!this.context.projectId) {
                // Bez projectId URL nesestavíme. Holý shortcode na stránce ale
                // zůstat nesmí, takže ukážeme slušný chybový stav.
                this.renderError();
                return;
            }

            const url = this.buildConfigurationUrl();
            this.log('GET', url);

            fetch(url, {
                method: 'GET',
                credentials: 'omit',
                headers: { Accept: 'application/json' },
            })
                .then((response) => {
                    if (!response.ok) {
                        throw new Error('GET konfigurace selhal: HTTP ' + response.status);
                    }
                    return response.json();
                })
                .then((payload) => {
                    this.applyConfiguration(payload);
                    this.render();
                })
                .catch((error) => {
                    this.log('chyba načtení konfigurace', error);
                    this.renderError();
                });
        }

        /**
         * Převede odpověď API do interního stavu.
         * @param {ApiConfigurationResponse} payload
         */
        applyConfiguration(payload) {
            const data = payload && payload.data;
            if (!data || !Array.isArray(data.categories)) {
                throw new Error('Neočekávaný tvar odpovědi API.');
            }

            this.discount = toNumber(data.discount, this.config.fallbackDiscount);
            const listMode = data.list_mode === 'separate_lists' ? 'separate_lists' : 'same_lists';

            // Pořadí kategorií API negarantuje – řadíme podle čísla sloupce a názvu.
            const categories = data.categories
                .map((category) => ({
                    name: typeof category.name === 'string' ? category.name : '',
                    columnNumber: toNumberOrNull(category.column_number),
                    products: Array.isArray(category.products)
                        ? category.products.map((product) => this.normalizeProduct(product)).filter(Boolean)
                        : [],
                }))
                .filter((category) => category.products.length > 0)
                .sort((a, b) => {
                    const left = a.columnNumber === null ? Number.MAX_SAFE_INTEGER : a.columnNumber;
                    const right = b.columnNumber === null ? Number.MAX_SAFE_INTEGER : b.columnNumber;
                    if (left !== right) return left - right;
                    return a.name.localeCompare(b.name, this.config.locale);
                });

            // Klíčem je kód varianty, ne GUID – varianty jednoho produktu mají stejný GUID
            // a při klíčování podle GUID by splynuly do jedné položky.
            this.productsByCode = new Map();
            categories.forEach((category) => {
                category.products.forEach((product) => this.productsByCode.set(product.code, product));
            });
            this.assignLabels(categories);

            this.productCount = this.resolveProductCount(data.product_count, categories, listMode);
            this.slots = this.buildSlots(categories, listMode);
            this.selection = new Array(this.slots.length).fill(null);
            this.quantity = 1;
            this.finalPackPrice = null;

            this.log('konfigurace', {
                listMode: listMode,
                productCount: this.productCount,
                discount: this.discount,
                slots: this.slots.length,
            });
        }

        /**
         * Varianty jednoho produktu mají v API stejný název. Aby je zákazník v roletce
         * rozlišil, doplníme k opakujícímu se názvu kód varianty – stejně to dělá
         * backend v názvu sady, např. `Kávový hrnek 300 ml (HRNEK-300-BIL)`.
         * Stejný kód může být ve více kategoriích, proto popisek nastavujeme všem výskytům.
         * @param {Array} categories
         */
        assignLabels(categories) {
            const codesByName = new Map();
            this.productsByCode.forEach((product) => {
                const codes = codesByName.get(product.name) || new Set();
                codes.add(product.code);
                codesByName.set(product.name, codes);
            });
            categories.forEach((category) => {
                category.products.forEach((product) => {
                    product.label = codesByName.get(product.name).size > 1
                        ? `${product.name} (${product.code})`
                        : product.name;
                });
            });
        }

        /**
         * Kolik slotů vykreslit. Autorita je `product_count` (2–5), s odvozením
         * z čísel sloupců jako pojistkou.
         * @param {*} rawCount
         * @param {Array} categories
         * @param {string} listMode
         * @returns {number}
         */
        resolveProductCount(rawCount, categories, listMode) {
            const declared = toNumberOrNull(rawCount);
            if (declared !== null && declared >= 2 && declared <= 5) return declared;

            if (listMode === 'separate_lists') {
                const columns = new Set();
                categories.forEach((category) => {
                    if (category.columnNumber !== null) columns.add(category.columnNumber);
                });
                if (columns.size >= 2) return columns.size;
            }
            return 2;
        }

        /**
         * Sestaví sloty:
         *  - `same_lists`    → každý slot nabízí celý společný seznam,
         *  - `separate_lists`→ slot = jedno `column_number` a jeho pojmenované kategorie.
         *
         * Výsledek má vždy přesně `productCount` slotů – backend při odeslání vyžaduje
         * přesně tolik kódů, kolik má konfigurace `product_count`.
         * @param {Array} categories
         * @param {string} listMode
         * @returns {Array<{label: string, categories: Array}>}
         */
        buildSlots(categories, listMode) {
            if (listMode === 'separate_lists') {
                const columns = [];
                categories.forEach((category) => {
                    if (category.columnNumber !== null && columns.indexOf(category.columnNumber) === -1) {
                        columns.push(category.columnNumber);
                    }
                });
                columns.sort((a, b) => a - b);

                if (columns.length === this.productCount) {
                    return columns.map((column, index) => {
                        const columnCategories = categories.filter(
                            (category) => category.columnNumber === column
                        );
                        return {
                            label: columnCategories.length === 1 && columnCategories[0].name
                                ? columnCategories[0].name
                                : this.texts.slotLabel(index + 1),
                            categories: columnCategories,
                        };
                    });
                }
                // Data se rozcházejí s `product_count` – radši společný seznam než
                // nabídka, kterou by backend odmítl.
                this.log('počet sloupců neodpovídá product_count, používám společný seznam');
            }

            const slots = [];
            for (let index = 0; index < this.productCount; index += 1) {
                slots.push({
                    label: this.texts.slotLabel(index + 1),
                    categories: categories,
                });
            }
            return slots;
        }

        /**
         * Znormalizuje produkt z API.
         * @param {ApiProduct} raw
         * @returns {Product|null}
         */
        normalizeProduct(raw) {
            if (!raw || typeof raw.code !== 'string' || raw.code === '') return null;

            const priceKey = 'price_' + this.context.currency;
            const fallbackKey = 'price_' + this.config.currency;
            const price = raw[priceKey] !== undefined ? raw[priceKey] : raw[fallbackKey];

            const name = typeof raw.name === 'string' ? raw.name : '';

            return {
                code: raw.code,
                name: name,
                label: name,
                url: typeof raw.url === 'string' ? raw.url : '',
                image: this.buildImageUrl(raw.image, raw.url),
                // `getPriceByPriceListId()` vrací 0, když produkt v ceníku není.
                price: toNumber(price, 0),
                // `stock` chodí jako string, např. "12.000".
                stock: toNumber(raw.stock, 0),
                rating: toNumber(raw.rating, 0),
                ratingCount: toNumber(raw.ratingCount, 0),
            };
        }

        /**
         * API vrací jen název souboru – URL na CDN skládáme sami z domény e-shopu.
         * @param {string|null} fileName
         * @param {string|null} productUrl
         * @returns {string}
         */
        buildImageUrl(fileName, productUrl) {
            if (!fileName) return this.config.placeholderImage;
            if (/^https?:\/\//i.test(fileName)) return fileName;

            let host = window.location.hostname;
            if (productUrl) {
                try {
                    host = new URL(productUrl).hostname;
                } catch (error) {
                    /* nevalidní URL z API – zůstává doména aktuální stránky */
                }
            }
            return [
                String(this.config.imageCdnBase).replace(/\/+$/, ''),
                host,
                'user/shop',
                this.config.imageVariant,
                fileName,
            ].join('/');
        }

        /* ---------------- rendering ---------------- */

        /** Stav načítání – shortcode už na stránce vidět není. */
        renderLoading() {
            this.root.setAttribute('data-state', 'loading');
            this.root.setAttribute('aria-busy', 'true');
            this.root.innerHTML = `
                <div class="wt-multipack__loading">
                    <span class="wt-multipack__spinner" aria-hidden="true"></span>
                    <p class="wt-multipack__loading-text">${esc(this.texts.loading)}</p>
                </div>`;
        }

        /** Chybový stav s tlačítkem pro opakování. */
        renderError() {
            this.root.setAttribute('data-state', 'error');
            this.root.removeAttribute('aria-busy');
            this.root.innerHTML = `
                <div class="wt-multipack__error" role="alert">
                    <p class="wt-multipack__error-title">${esc(this.texts.errorTitle)}</p>
                    <p class="wt-multipack__error-body">${esc(this.texts.errorBody)}</p>
                    <button type="button" class="wt-multipack__button wt-multipack__button--ghost" data-action="retry">
                        ${esc(this.texts.errorRetry)}
                    </button>
                </div>`;
        }

        /** Vykreslí celý konfigurátor. */
        render() {
            this.root.setAttribute('data-state', 'ready');
            this.root.removeAttribute('aria-busy');
            this.root.innerHTML = `
                <div class="wt-multipack__head">
                    <h2 class="wt-multipack__heading">${esc(this.texts.heading)}</h2>
                    <p class="wt-multipack__lead">${esc(this.texts.lead(this.slots.length, this.discount))}</p>
                </div>
                <div class="wt-multipack__slots">
                    ${this.slots.map((slot, index) => this.renderSlot(slot, index)).join('')}
                </div>
                ${this.renderSummary()}
                <p class="wt-multipack__status" role="status" aria-live="polite"></p>`;

            this.updateSummary();
        }

        /**
         * @param {{label: string, categories: Array}} slot
         * @param {number} index
         * @returns {string}
         */
        renderSlot(slot, index) {
            const selectId = `${this.uid}-slot-${index}`;
            return `
                <div class="wt-multipack__slot">
                    <label class="wt-multipack__slot-label" for="${selectId}">${esc(slot.label)}</label>
                    <div class="wt-multipack__select-wrap">
                        <select class="wt-multipack__select" id="${selectId}" data-slot-select="${index}">
                            <option value="">${esc(this.texts.selectPlaceholder)}</option>
                            ${this.renderOptions(slot.categories)}
                        </select>
                    </div>
                    <div class="wt-multipack__card" data-slot-card="${index}">${this.renderCard(index)}</div>
                </div>`;
        }

        /**
         * Kategorie vykreslujeme jako `<optgroup>`; při jediné kategorii je skupina zbytečná.
         * @param {Array} categories
         * @returns {string}
         */
        renderOptions(categories) {
            const useGroups = categories.length > 1;

            return categories.map((category) => {
                const options = category.products.map((product) => {
                    const soldOut = product.stock <= 0;
                    const disabled = soldOut && this.config.disableSoldOut ? ' disabled' : '';
                    const label = product.label + (soldOut ? this.texts.soldOutSuffix : '');
                    return `<option value="${esc(product.code)}"${disabled}>${esc(label)}</option>`;
                }).join('');

                return useGroups && category.name
                    ? `<optgroup label="${esc(category.name)}">${options}</optgroup>`
                    : options;
            }).join('');
        }

        /**
         * Karta vybraného produktu (nebo prázdný stav).
         * @param {number} index
         * @returns {string}
         */
        renderCard(index) {
            const code = this.selection[index];
            const product = code ? this.productsByCode.get(code) : null;

            if (!product) {
                return `
                    <div class="wt-multipack__card-inner" data-empty="true">
                        <img class="wt-multipack__card-image" src="${esc(this.config.placeholderImage)}"
                             alt="${esc(this.texts.emptySlotImageAlt)}" loading="lazy">
                        <p class="wt-multipack__card-name">${esc(this.texts.emptySlotName)}</p>
                    </div>`;
            }

            const price = product.price > 0 ? this.formatPrice(product.price) : this.texts.priceUnavailable;
            const link = product.url
                ? `<a class="wt-multipack__card-link" href="${esc(product.url)}" target="_blank" rel="noopener">${esc(this.texts.productDetail)}</a>`
                : '';

            return `
                <div class="wt-multipack__card-inner">
                    <img class="wt-multipack__card-image" src="${esc(product.image)}"
                         alt="${esc(product.label)}" loading="lazy">
                    <p class="wt-multipack__card-name">${esc(product.label)}</p>
                    <div class="wt-multipack__card-meta">
                        ${this.renderRating(product)}
                        <span class="wt-multipack__stock${product.stock <= 0 ? ' is-out' : ''}">${esc(this.formatAvailability(product.stock))}</span>
                    </div>
                    <div class="wt-multipack__card-foot">
                        <span class="wt-multipack__card-price">${esc(price)}</span>
                        ${link}
                    </div>
                </div>`;
        }

        /**
         * Hvězdičky bez závislosti na ikonovém fontu šablony (kreslí je CSS).
         * @param {Product} product
         * @returns {string}
         */
        renderRating(product) {
            const label = product.ratingCount > 0
                ? this.texts.ratingWithCount(product.ratingCount)
                : this.texts.ratingNone;

            if (!(product.rating > 0)) {
                return `<span class="wt-multipack__rating">${esc(label)}</span>`;
            }

            const value = Math.floor(product.rating * 2) / 2; // zaokrouhlení dolů na půlhvězdy
            const full = Math.floor(value);
            const hasHalf = value - full === 0.5;
            let stars = '';
            for (let i = 0; i < 5; i += 1) {
                const modifier = i < full ? 'is-full' : (i === full && hasHalf ? 'is-half' : 'is-empty');
                stars += `<span class="wt-multipack__star ${modifier}" aria-hidden="true"></span>`;
            }

            return `
                <span class="wt-multipack__rating">
                    <span class="wt-multipack__stars" role="img"
                          aria-label="${esc(this.texts.ratingAria(this.formatNumber(value, 1)))}">${stars}</span>
                    <span class="wt-multipack__rating-count">${esc(label)}</span>
                </span>`;
        }

        /** @returns {string} */
        renderSummary() {
            const qtyLabelId = `${this.uid}-qty-label`;
            return `
                <div class="wt-multipack__summary">
                    <dl class="wt-multipack__prices">
                        <div class="wt-multipack__price-row">
                            <dt>${esc(this.texts.priceOriginal)}</dt>
                            <dd class="wt-multipack__price-original" data-price-original></dd>
                        </div>
                        <div class="wt-multipack__price-row wt-multipack__price-row--pack">
                            <dt>${esc(this.texts.pricePack)}</dt>
                            <dd class="wt-multipack__price-pack" data-price-pack aria-live="polite"></dd>
                        </div>
                    </dl>
                    <p class="wt-multipack__savings" data-savings></p>
                    <div class="wt-multipack__quantity">
                        <span class="wt-multipack__quantity-label" id="${qtyLabelId}">${esc(this.texts.quantity)}</span>
                        <div class="wt-multipack__stepper">
                            <button type="button" class="wt-multipack__step" data-action="quantity-down"
                                    aria-label="${esc(this.texts.quantityDecrease)}">&minus;</button>
                            <input class="wt-multipack__quantity-input" type="number" inputmode="numeric"
                                   min="1" max="${esc(this.config.maxQuantity)}" step="1" value="1"
                                   aria-labelledby="${qtyLabelId}" data-quantity-input>
                            <button type="button" class="wt-multipack__step" data-action="quantity-up"
                                    aria-label="${esc(this.texts.quantityIncrease)}">+</button>
                        </div>
                    </div>
                    <button type="button" class="wt-multipack__button wt-multipack__button--primary"
                            data-action="submit" data-submit disabled>${esc(this.texts.addToCart)}</button>
                </div>`;
        }

        /* ---------------- interakce ---------------- */

        /** Uloží výběr ve slotu a překreslí jen jeho kartu. */
        selectProduct(index, code) {
            this.selection[index] = code && this.productsByCode.has(code) ? code : null;
            // Jiné složení = jiná sada, dříve potvrzená cena už neplatí.
            this.finalPackPrice = null;

            const card = this.root.querySelector(`[data-slot-card="${index}"]`);
            if (card) card.innerHTML = this.renderCard(index);

            this.setStatus('');
            this.updateSummary();
        }

        /** @param {number} value */
        setQuantity(value) {
            const parsed = Number.isFinite(value) ? Math.trunc(value) : 1;
            this.quantity = Math.min(Math.max(parsed, 1), this.config.maxQuantity);

            const input = this.root.querySelector('[data-quantity-input]');
            if (input) input.value = String(this.quantity);

            this.updateSummary();
        }

        /**
         * Přepočte a vypíše ceny. Dokud sada neexistuje, jde jen o orientační odhad
         * (součet cen mínus sleva z konfigurace); jakmile ji backend vytvoří,
         * použije se závazná cena z odpovědi `POST /product-set`.
         */
        updateSummary() {
            const selected = this.selection
                .map((code) => (code ? this.productsByCode.get(code) : null))
                .filter(Boolean);

            const complete = selected.length === this.slots.length;
            const originalPrice = selected.reduce((sum, product) => sum + product.price, 0) * this.quantity;

            const useApiPrice = this.config.useApiPriceInSummary && this.finalPackPrice !== null;
            const packPrice = useApiPrice
                ? this.finalPackPrice * this.quantity
                : originalPrice * (1 - this.discount / 100);
            const savedAmount = originalPrice - packPrice;

            const originalEl = this.root.querySelector('[data-price-original]');
            const packEl = this.root.querySelector('[data-price-pack]');
            const savingsEl = this.root.querySelector('[data-savings]');
            const submitEl = this.root.querySelector('[data-submit]');

            if (originalEl) originalEl.textContent = this.formatPrice(originalPrice);
            if (packEl) packEl.textContent = this.formatPrice(packPrice);
            if (savingsEl) {
                // Procenta počítáme ze skutečných čísel, ne z konfigurace – po potvrzení
                // ceny backendem se totiž můžou o kousek lišit.
                const savedPercent = originalPrice > 0
                    ? Math.round((savedAmount / originalPrice) * 100)
                    : this.discount;
                savingsEl.textContent = savedAmount > 0
                    ? this.texts.savings(this.formatPrice(savedAmount), this.formatNumber(savedPercent, 0))
                    : '';
            }
            if (submitEl) submitEl.disabled = !complete || this.submitting;
        }

        /**
         * Odešle výběr: vytvoří sadu a vloží ji do košíku Shoptetu.
         * Vrací promise jen kvůli testovatelnosti – UI se řídí samo.
         * @returns {Promise<void>}
         */
        submit() {
            if (this.submitting) return Promise.resolve();

            const codes = this.selection.filter(Boolean);
            if (codes.length !== this.slots.length) {
                this.setStatus(this.texts.selectAll(this.slots.length), 'error');
                return Promise.resolve();
            }

            this.submitting = true;
            const submitEl = this.root.querySelector('[data-submit]');
            if (submitEl) {
                submitEl.disabled = true;
                submitEl.textContent = this.texts.adding;
                submitEl.classList.add('is-busy');
            }
            this.setStatus('');

            const base = String(this.config.baseUrl).replace(/\/+$/, '');
            const url = `${base}/eshop-endpoints/${encodeURIComponent(this.context.projectId)}/multipack/product-set`;

            // Kódy posíláme v pořadí slotů a NEŘADÍME je: v režimu `separate_lists`
            // musí kód na pozici N patřit do sloupce N+1. Deduplikační klíč si backend
            // skládá sám ze seřazených kódů, stejná kombinace tak vždy vrátí tutéž sadu.
            const payload = {
                shortcode: this.shortcode,
                codes: codes,
            };
            this.log('POST', url, payload);

            return fetch(url, {
                method: 'POST',
                credentials: 'omit',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                },
                body: JSON.stringify(payload),
            })
                .then((response) => {
                    if (!response.ok) {
                        throw new Error('POST product-set selhal: HTTP ' + response.status);
                    }
                    return response.json();
                })
                .then((data) => this.addToCart(data))
                .catch((error) => {
                    this.log('chyba vložení do košíku', error);
                    this.setStatus(
                        error && error.code === 'CART_API_MISSING'
                            ? this.texts.cartApiMissing
                            : this.texts.cartError,
                        'error'
                    );
                })
                .then(() => {
                    this.submitting = false;
                    if (submitEl) {
                        submitEl.textContent = this.texts.addToCart;
                        submitEl.classList.remove('is-busy');
                    }
                    this.updateSummary();
                });
        }

        /**
         * Vloží vytvořenou sadu do košíku nativním API Shoptetu.
         * Vlastní `fetch` na `/action/Cart/addCartItem/` nepoužívejte – blokuje ho CSRF ochrana.
         * @param {ApiProductSetResponse} data
         */
        addToCart(data) {
            if (!data || !data.code) {
                throw new Error('Odpověď API neobsahuje kód sady.');
            }

            const cart = window.shoptet && window.shoptet.cartShared;
            if (!cart || typeof cart.addToCart !== 'function') {
                const error = new Error('Shoptet cartShared API není k dispozici.');
                error.code = 'CART_API_MISSING';
                throw error;
            }

            cart.addToCart({ productCode: data.code, amount: this.quantity });

            // `price` z odpovědi je závazná cena sady (v základní měně e-shopu);
            // náš lokální výpočet byl jen orientační. Do shrnutí se propíše
            // v následném `updateSummary()`.
            this.finalPackPrice = toNumberOrNull(data.price);

            this.setStatus(this.texts.added, 'success');
            this.log('sada vložena do košíku', data.code, this.finalPackPrice);
        }

        /* ---------------- formátování a drobnosti ---------------- */

        /**
         * @param {number} stock
         * @returns {string}
         */
        formatAvailability(stock) {
            if (!Number.isFinite(stock) || stock <= 0) return this.texts.stockSoldOut;
            if (stock > this.config.stockThreshold) return this.texts.stockMany(this.config.stockThreshold);
            return this.texts.stockFew(Math.trunc(stock));
        }

        /**
         * Formát ceny podle nastavení e-shopu (počet desetinných míst i symbol
         * bereme z dataLayeru, ať widget nevypadá jinak než zbytek e-shopu).
         * @param {number} value
         * @returns {string}
         */
        formatPrice(value) {
            return (this.formatNumber(value, this.context.priceDecimals) + ' ' + this.context.currencySymbol).trim();
        }

        /**
         * @param {number} value
         * @param {number} decimals
         * @returns {string}
         */
        formatNumber(value, decimals) {
            const number = Number.isFinite(value) ? value : 0;
            try {
                return new Intl.NumberFormat(this.config.locale, {
                    minimumFractionDigits: decimals,
                    maximumFractionDigits: decimals,
                }).format(number);
            } catch (error) {
                return number.toFixed(decimals);
            }
        }

        /**
         * @param {string} message
         * @param {('success'|'error')} [tone]
         */
        setStatus(message, tone) {
            const status = this.root.querySelector('.wt-multipack__status');
            if (!status) return;
            status.textContent = message;
            status.className = 'wt-multipack__status' + (message && tone ? ' is-' + tone : '');
        }

        /** Ladicí výpis – v produkci mlčí (`config.debug === false`). */
        log() {
            if (!this.config.debug || typeof console === 'undefined') return;
            console.info.apply(console, ['[Multipack]'].concat(Array.prototype.slice.call(arguments)));
        }
    }

    /* ==================================================================
     * 6) BOOTSTRAP
     * ================================================================== */

    function boot() {
        new Multipack(MULTIPACK_CONFIG, MULTIPACK_TEXTS).init();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot, { once: true });
    } else {
        boot();
    }

    // Pro případ, že si chcete widget instancovat sami (např. v jiném kontextu).
    window.WtMultipack = Multipack;
})();
