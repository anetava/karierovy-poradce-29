# Odevzdávárna Právního auditu AI

Samostatná studentská stránka `/odevzdavarna/` a chráněný přehled `/odevzdavarna/ucitel/`.
Databázová pravidla a učitelské hodnocení používají stávající formát případů.

## Chování

- Výběr JSON pouze načítá místní náhled. Přenos začne výhradně tlačítkem Odevzdat práci vyučující.
- Přijímá export `app: pravni-audit-ai`, `version: 2`, nejvýše 4 MB a deset případů. Prázdné případy se vynechají; rozpracované lze odevzdat.
- Každé odevzdání má samostatnou anonymní identitu. Pro pokračování po obnovení stejné karty ji drží sessionStorage do potvrzení; prohlížeč k obnovení potřebuje znovu stejný obsah zálohy a stejné příjmení. Záznam o rozpracovaném přenosu obsahuje pouze otisk a náhodný identifikátor; záloha se do něj neukládá.
- Využívá stávající serverem validované transakce: případ, neměnná historie a souhrn profilu. Profil má jméno `Odevzdání [počet] · příjmení`.
- Dočasná chyba se automaticky zkusí znovu. Přerušený přenos lze zopakovat i po obnovení stejné karty prohlížeče, pokud její relace zůstala dostupná. Potvrzené případy se ověří podle serverových dat a znovu se neukládají.
- Náhled před odesláním ukáže rozsah zálohy vůči všem deseti případům. Potvrzení se ukáže po zpětné kontrole obsahu všech přiložených případů na serveru. Přehled vyučující zobrazuje poměr přijatých/očekávaných případů a odlišuje neúplný přenos.
- Oprávněná vyučující se přihlašuje existujícím Google účtem podle stávajících Firestore rules. Studentské příjmení není ověřením totožnosti.
- Žádná automatická synchronizace psaní z původního auditu, žádný veřejný seznam odpovědí. Odpovědi se vykreslují přes textContent.

## Sestavení a testy

Z kořene repozitáře:

```
node odevzdavarna/build.mjs
node --test odevzdavarna/tests/core.test.mjs
node_modules/.bin/firebase emulators:exec --only firestore,auth --project demo-pravni-audit 'node --test odevzdavarna/tests/integration.test.mjs'
```

Testy: chybný JSON, velikost a struktura, prázdná práce, neznámá pole, souběžné kliknutí, opakování po ztrátě potvrzení, oddělení identit, přístup vyučující a odhlášení, 50 paralelních odevzdání × 10 případů v emulátoru. Browser QA: místní náhled, chybný soubor, detail vyučující s testovacími daty, odhlášení a šířky 320/390/768 px. Fyzický iPhone nebyl součástí testu.

`src/store.js` je izolovaná odvozená kopie existujícího adaptéru: shodné cesty a validace, studentská aplikace má vlastní jméno a oddělenou relaci. Nová pravidla ani jejich nasazení nejsou potřebná.

## Hodnocení právních auditů

Po přihlášení v učitelském přehledu a potvrzení seznamu ze serveru nahrajte svůj soukromý JSON s bodovacím klíčem. Soubor zpracovává prohlížeč místně a kód ověří jeho otisk. Potom lze spustit hodnocení celé načtené skupiny. Přehled rozlišuje schválené případy, nedokončené přenosy a chyby načtení. Shoda příjmení se označí k ověření. Samostatné záznamy zůstávají dohledatelné podle času a identifikátoru odevzdání.

Každý případ má maximálně 10 bodů. Právní závěr a jeho použití na skutkový stav mají 6 bodů, doklady ověření 2 body a rozbor odpovědi AI s doporučením další 2 body. Návrh vychází ze soukromého verzovaného klíče pro deset zadání a z pravidel pro rozpoznání obsahu v rozboru. U podkladů se ověřuje jejich přítomnost a rozpoznatelný odkaz. Přesnost citace, význam formulací a kvalitu argumentace před schválením ověřuje vyučující. Jeden bod za kvalitu právních podkladů a jeden bod za kvalitu rozboru může přidělit vyučující. Rozhodným dnem je 24. 11. 2026 podle zadání, u pozdějšího vzniku pracovního poměru se uvádí 1. 12. 2026. Vzorová řešení vycházejí ze [zákoníku práce v e-Sbírce](https://e-sbirka.gov.cz/sb/2006/262) a [textu zákona a příručky MPSV](https://ppropo.mpsv.cz/zakon_262_2006).

Vyučující může přepsat body i českou zpětnou vazbu a schválit jednotlivý případ. Po úpravě schváleného případu je potřeba nové schválení. CSV obsahuje skupinové součty. JSON obsahuje i jednotlivá kritéria, zpětnou vazbu a stav schválení. Původní odpovědi jsou k dispozici v přehledu při kontrole. Výsledky zůstávají v paměti stránky do odhlášení nebo zavření a lze je stáhnout. Hodnocení využívá stávající učitelské čtení z Firestore a běží v prohlížeči. Při dočasné chybě nebo rozdílné revizi mezi souhrnem odevzdání a jeho případy provede nejvýše tři pokusy. Úplné pokrytí vyžaduje ověřit aktuální skupinu, všechny očekávané případy a jejich revize. Hodnocení ani jeho schválení nemá cestu k doručení studentovi. Export míří do místního souboru. Pro ověření klíče a výpočtů spusťte `node --test odevzdavarna/tests/grading.test.mjs`.
