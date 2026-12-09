# Kartičky k obědům

Připraveno pro repozitář https://github.com/bohata-droid/obedove_karticky.
Po zapnutí GitHub Pages z větve `main` a kořenové složky bude aplikace na adrese https://bohata-droid.github.io/obedove_karticky/.

Statická webová aplikace pro Arcibiskupské gymnázium. Nepotřebuje sestavení, účet, databázi ani serverový program. Veškeré zpracování seznamů a fotografií probíhá v prohlížeči. Knihovny, písmo a logo jsou součástí balíčku; aplikace nic nestahuje z CDN.

## Zveřejnění přes GitHub Pages

1. Vytvořte na GitHubu repozitář, například `karticky`.
2. Do jeho kořenové složky nahrajte **obsah** této složky: `index.html`, `styles.css`, `app.js`, `core.js`, `assets.js` a celou složku `vendor`. Soubor `index.html` musí být přímo v kořeni, nikoli v další podsložce. Přidejte i soubory `.nojekyll`, `.gitignore` a tento návod, pokud nahráváte přes Git.
3. V repozitáři otevřete **Settings → Pages**.
4. V části **Build and deployment → Source** vyberte **Deploy from a branch**. Zvolte větev **main**, složku **/(root)** a klikněte na **Save**.
5. Po dokončení nasazení se v Pages objeví adresa, zpravidla `https://UZIVATEL.github.io/karticky/`. Tuto adresu můžete používat z kteréhokoli počítače.

Oficiální návod: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site

Na GitHub patří pouze program. Žákovské seznamy, fotografie a vytvořená PDF zůstávají u uživatele a do repozitáře se nenahrávají. Veřejná adresa aplikace nedává ostatním přístup k vašemu seznamu. Přenesení vlastní práce mezi počítači zajišťuje soubor JSON přes tlačítka Uložit práci / Otevřít seznam.

## Použití

- Zadejte školní rok jako `2026/2027` nebo `26/27`. Na kartičce je zkrácený tvar `26/27`.
- Z Excelu zkopírujte 3 sloupce: celé jméno, třída, dny. Případně 4 sloupce: jméno, příjmení, třída, dny. Lze vložit záhlaví. Dny se uvádějí jako `PO`, `ST`, `PÁ`, např. `PO, ST, PÁ`; prázdné pole je povolené. Přijímá se i `PA` bez diakritiky a tabulka oddělená středníky. Při chybě se nevloží žádný řádek, aby nevznikaly neúplné importy.
- Pořadí slov ve jménu se zachovává. Pro podobu „Nováková Anna“ vložte toto pořadí už v Excelu. Žáci zůstávají v pořadí vložení; můžete je seřadit podle jména.
- Klikněte na žáka a do pole pro fotografii vložte obrázek pomocí Ctrl+V (macOS ⌘+V), vyberte soubor nebo jej přetáhněte. U každé fotografie je v PDF výška přesně 40 mm a zachovaný poměr stran. Větší snímky se zmenší nejvýše na 1 200 pixelů výšky a převedou do JPEG. Fotografie širší než 0,8násobek výšky by zasahovala do textu; aplikace proto nabídne ruční portrétní výřez. Bez potvrzení výřezu se původní fotografie v seznamu nenahradí.
- Vyberte žáky zaškrtávátky a stáhněte PDF. Hromadný výběr se týká právě zobrazených (vyhledaných) žáků. Každý vybraný žák dostane jednu kartičku. Chybějící fotografie mohou zůstat prázdné; před exportem se zobrazí potvrzení.
- **Uložit práci** stáhne soubor JSON s celým seznamem včetně fotografií a výběru. **Otevřít seznam** ho načte a nahradí aktuální seznam po potvrzení. Rozpracovaná data se automaticky neukládají. Při zavírání neuložené práce prohlížeč zobrazí upozornění. Při ukládání musí mít každý žák vyplněné jméno i třídu.

## Rozměry a tisk

PDF má A4 na šířku, mřížku 3 × 4 kartičky a horní/levý okraj 10 mm. Kartička má přesně **90 × 45 mm**, fotografie **40 mm** na výšku. Vzor Wordu uvádí 5102 × 2551 dvacetin bodu (89,994 × 44,997 mm), tedy nominálně 90 × 45 mm; v aplikaci jsou použity tyto přesné metrické rozměry. Rozložení, font Alexandria Medium a logo jsou převzaty ze vzoru. Záměrné nepravidelnosti jednotlivých buněk Wordu jsou sjednoceny. Dlouhé jméno se zmenšuje tak, aby se celé vešlo do jednoho řádku.

V tiskovém dialogu nastavte **A4, na šířku, skutečná velikost / 100 %**, nikoli „Přizpůsobit stránce“. Neúplná poslední stránka obsahuje pouze skutečné kartičky. Písmo je vložené přímo do PDF, text a linky jsou vektorové.

## Místní spuštění a úpravy

Pro rychlé použití lze otevřít `index.html` přímo dvojklikem. Pro vývoj poslouží libovolný statický HTTP server; např. `python -m http.server 8765` ve složce aplikace a adresa `http://localhost:8765`.

Podporovány jsou aktuální Chrome, Edge, Firefox a Safari. Vkládání obrázků přes Ctrl+V závisí na tom, zda zdrojová aplikace vloží do schránky skutečný obrázek. Výběr ze souboru funguje i v takovém případě. Fotografie s neobvyklým formátem je vhodné uložit jako JPEG nebo PNG.

`core.js` obsahuje import, validace, geometrii a generování PDF. `app.js` obsluhuje rozhraní a fotografie. Náhled i PDF používají stejné souřadnice z `core.js`. `assets.js` obsahuje písmo a školní logo. Pro změnu rozměrů upravte konstantu `G` a souřadnice v `cardOps`.

## Licence použitých součástí

- pdf-lib 1.17.1: MIT, viz `vendor/pdf-lib-LICENSE.md`, https://pdf-lib.js.org/.
- @pdf-lib/fontkit 1.1.1: MIT a licence začleněných částí, viz `vendor/fontkit-LICENSE.txt`, https://github.com/Hopding/fontkit.
- Alexandria Medium: SIL Open Font License 1.1, viz `vendor/Alexandria-OFL.txt`.
- Školní logo bylo převzato z dodaného vzoru; licence knihoven se na něj nevztahují.
