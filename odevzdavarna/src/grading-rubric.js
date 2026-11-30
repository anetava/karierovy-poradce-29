export const LAW_DATE = '2026-11-24';
export const LAW_URL = 'https://e-sbirka.gov.cz/sb/2006/262';
export const RUBRIC_VERSION = '2026-11-30-v1';

const rule = (points, correction, patterns, conflict) => ({ points, correction, patterns, conflict });

export const RUBRIC = [
  {
    reference: '§ 75 odst. 1 a 2',
    sections: [75],
    solution: 'Za kalendářní rok se sčítá skutečně odpracovaná doba ze všech DPP u téhož zaměstnavatele. Z limitu 300 hodin zbývá Petře 60. Nabízených 110 hodin nemůže na další DPP u stejného zaměstnavatele odpracovat. Přesáhla by limit o 50 hodin.',
    rules: [
      rule(3, 'Uveďte společný limit 300 hodin za kalendářní rok pro dohody u stejného zaměstnavatele.', [/\b300\b/, /rok|rocn/, /scit|soucet|celkem|dohromady|vsech/, /zamestnavat/], /nova\w* dohoda.{0,24}(ma|zaklada) novy limit/),
      rule(3, 'Odečtěte 240 od 300. Na druhou dohodu zbývá jen 60 hodin.', [/\b60\s*(h\b|hod)/], /zbyva.{0,15}\b110\b|muze odpracovat.{0,12}\b110\b/),
    ],
  },
  {
    reference: '§ 76 odst. 2 a 3',
    sections: [76],
    solution: 'Přípustný průměr je polovina stanovené týdenní pracovní doby, tedy 20 hodin. Pravidelných 30 hodin každý týden podmínku nesplní. Průměr se sleduje za dobu dohody, nejvýše za 52 týdnů. Jednotlivý delší týden lze vyrovnat kratšími týdny.',
    rules: [
      rule(3, 'Při stanovené době 40 hodin je horní hranice v průměru 20 hodin. Pravidelných 30 hodin je nad limitem.', [/\b20\s*(h\b|hod)/, /prumer|polovin/, /nelze|nesmi|nepripust|neni\s+pripust|prekr[ao]c|presah/], /prumer.{0,14}(je|maximalne) 30\s*hod/),
      rule(3, 'Vysvětlete posouzení za dobu dohody, maximálně za 52 týdnů.', [/\b52\s*tydn/, /dob\w*.{0,30}dohod|dob\w*.{0,30}uzavre/]),
    ],
  },
  {
    reference: '§ 35 odst. 1 a 2 písm. a)',
    date: '2026-12-01',
    sections: [35],
    solution: 'U Jany lze při vzniku pracovního poměru písemně sjednat maximálně čtyři měsíce po sobě jdoucí ode dne vzniku pracovního poměru. Dohoda musí být uzavřena nejpozději 1. prosince 2026. Sedm měsíců zákonnou hranici překračuje.',
    rules: [
      rule(3, 'Pro řadovou zaměstnankyni činí maximální sjednaná doba čtyři měsíce.', [/\b(4|ctyri|ctyr)\s*mesic|ctyrmesic/], /maximalne (3|tri|7|sedm)\s*mesic/),
      rule(3, 'Podmínkou je písemná dohoda nejpozději v den vzniku pracovního poměru.', [/pisem/, /nejpozdeji.{0,70}(vznik|nastup|1\s*\.\s*12|1\s*\.\s*prosince)|nejdele.{0,60}(vznik|nastup)/]),
    ],
  },
  {
    reference: '§ 34 odst. 1 a 2, § 37 odst. 1 a § 113',
    sections: [34, 37],
    solution: 'Písemná pracovní smlouva musí obsahovat druh práce, místo nebo místa výkonu práce a den nástupu do práce. V Adamově návrhu chybějí poslední dva údaje. Mzda může být sjednána samostatně nebo určena podle § 113. Údaje podle § 37, které smlouva neobsahuje, se sdělují písemně do sedmi dnů od vzniku pracovního poměru.',
    rules: [
      rule(3, 'Rozlište tři povinné náležitosti a oba chybějící údaje v Adamově návrhu.', [/druh.{0,15}prac|administrativni/, /mist\w*.{0,25}(vykon|prac)/, /den\b.{0,15}nastup|datum.{0,15}nastup/, /chyb|dopln|uvest|neobsah/]),
      rule(3, 'Mzda není povinnou náležitostí podle § 34. Odlište ji od informační povinnosti dle § 37, včetně sedmidenní lhůty.', [/mzd/, /nepatri|neni|nepovinn|nemusi|samostat|vymer/, /inform/, /\b(7|sedm\w*)\s*dn/], /mzda je povinnou nalezitosti/),
    ],
  },
  {
    reference: '§ 50 odst. 1 a 3, § 51 odst. 1 až 3',
    sections: [50, 51],
    solution: 'Lucie může dát písemnou výpověď bez uvedení důvodu a bez souhlasu zaměstnavatele. V zadané situaci běží výpovědní doba nejméně dva měsíce ode dne doručení. Končí v den se stejným číslem, případně poslední den posledního měsíce. Pro konkrétní datum ověřte doklad o doručení a individuální písemná ujednání, typicky pracovní smlouvu a dodatky.',
    rules: [
      rule(2, 'Výpověď musí být písemná a Lucie nemusí uvádět důvod. Souhlas zaměstnavatele nepotřebuje.', [/pisem/, /bez (uvedeni )?duvodu|nemusi.{0,24}duvod|jak[eé]hokoli\w* duvod/], /musi uvest vazny duvod/),
      rule(2, 'V tomto případě běží nejméně dva měsíce ode dne doručení. Vysvětlete odpovídající den a výjimku na konci měsíce.', [/\b(2|dva|dvou)\s*mesic|dvoumesic/, /dnem doruc|ode dne doruc|od doruc|v den doruc/, /shod|stejn|odpovid/, /posledni.{0,15}den/], /zacina (bez[e]*)?\s*(prvni(m)? dnem|od prvniho dne) nasledujiciho/),
      rule(2, 'Ke konkrétnímu datu je potřeba den doručení a kontrola individuální písemné smlouvy nebo dodatků.', [/doruc/, /smlouv|dodatek|dodatk|ujednan/]),
    ],
  },
  {
    reference: '§ 66 odst. 1 a 2',
    sections: [66],
    solution: 'Martin může během platné zkušební doby písemně zrušit pracovní poměr i bez důvodu. Pracovní poměr skončí doručením písemného zrušení, pokud v něm Martin neurčí pozdější den. Dvouměsíční výpovědní doba se neuplatní.',
    rules: [
      rule(3, 'Použijte písemné zrušení pracovního poměru ve zkušební době. Zaměstnanec nemusí uvést důvod.', [/zrus/, /zkuseb/, /pisem/, /bez (uvedeni )?duvodu|nemusi.{0,24}duvod|jak[eé]hokoli\w* duvod/]),
      rule(3, 'Okamžikem skončení je doručení, ledaže listina stanoví pozdější den.', [/dnem doruc|dorucenim|ode dne doruc|v den doruc|dnem jeho doruc/, /pozdej|pozdeji/]),
    ],
  },
  {
    reference: '§ 77 odst. 2 a 8, § 213 odst. 3 a § 216 odst. 1',
    sections: [77, 213],
    solution: 'Eva má právo na poměrnou část dovolené. Dohoda trvá nepřetržitě alespoň 28 kalendářních dnů a Eva odpracovala 100 hodin, tedy více než potřebných 80. Pro dovolenou je fiktivní týdenní doba 20 hodin. Přesná výměra dovolené za celou dohodu závisí i na konečném počtu započitatelných hodin a na výměře u zaměstnavatele.',
    rules: [
      rule(3, 'Uveďte kumulativně nejméně čtyři týdny trvání a nejméně 80 hodin. Základem je fiktivní týdenní doba 20 hodin.', [/28\s*(kal|dn)|\b(4|ctyri)\s*tydn/, /80\s*(h\b|hod)/, /20\s*(h\b|hod)/]),
      rule(3, 'Aplikujte obě podmínky na Evu a uznejte vznik práva na dovolenou.', [/\b100\s*(h\b|hod)/, /spln|narok|pravo/, /dovol/], /eva (nema|nevznika).{0,22}(narok|pravo)/),
    ],
  },
  {
    reference: '§ 88 odst. 1, 3 a 4',
    sections: [88],
    solution: 'Karel má při přerušitelné práci dostat přestávku na jídlo a oddech nejpozději po šesti hodinách nepřetržité práce, alespoň 30 minut. Běžná přestávka se nezapočítává do pracovní doby a nesmí být na začátku nebo na konci směny.',
    rules: [
      rule(3, 'Uveďte nejvýše šest hodin nepřetržité práce a nejméně 30 minut přestávky.', [/\b(6|sesti|sest)\s*(h\b|hod)/, /30\s*(min|m\b)|pul\s*hodin/], /po 8 hodinach/),
      rule(3, 'Běžná přestávka u Karlovy přerušitelné práce se nezapočítává do pracovní doby.', [/nezapocit|nezahrn|neni soucast/], /prestavka se zapocitava do pracovni doby/),
    ],
  },
  {
    reference: '§ 241 odst. 2 písm. b) a § 80',
    sections: [241],
    solution: 'Pečující zaměstnanec s dítětem mladším 15 let může o kratší pracovní dobu nebo jinou vhodnou úpravu požádat písemně. Zaměstnavatel musí vyhovět, pokud mu v tom nebrání vážné provozní důvody. Zamítnutí musí písemně odůvodnit. Osmileté dítě věkovou podmínku splňuje.',
    rules: [
      rule(3, 'Uveďte věkovou hranici pod 15 let a písemnou žádost o kratší pracovní dobu či vhodnou úpravu.', [/15\s*let|patnacti\s*let/, /pisem.{0,20}(zad|pozad)|(zad|pozad).{0,20}pisem/, /krat|zkrac|uprav/]),
      rule(3, 'Výjimkou jsou vážné provozní důvody. Odmítnutí musí zaměstnavatel písemně odůvodnit.', [/vazn\w*\s+provozn\w*\s+duvod/, /pisem.{0,30}(zduvod|oduvod)|(zduvod|oduvod).{0,30}pisem/]),
    ],
  },
  {
    reference: '§ 50 odst. 1 a 4, § 52 písm. c), § 67 odst. 1 písm. c)',
    sections: [52, 67],
    solution: 'Musí existovat rozhodnutí o organizační změně a příčinná souvislost s Pavlovou nadbytečností. Písemná výpověď musí důvod skutkově vymezit. Při skončení z tohoto důvodu činí minimum při trvání poměru pod jeden rok jednonásobek, od jednoho roku do méně než dvou let dvojnásobek a od dvou let trojnásobek průměrného měsíčního výdělku. Po třech letech má Pavel nárok nejméně na trojnásobek.',
    rules: [
      rule(3, 'Spojte rozhodnutí o organizační změně s nadbytečností konkrétního zaměstnance. Důvod se ve výpovědi skutkově vymezí.', [/organizac/, /nadbytec/, /pricinn|souvis|dusled|na zaklade/, /pisem|skutkov|konkret/]),
      rule(3, 'Za tři roky náleží nejméně trojnásobek průměrného měsíčního výdělku. Zohledněte i nižší pásma 1× a 2×.', [/trojnasob|3\s*[x×]|tri\s*nasob/, /prumern.{0,24}vydelk/, /jednonasob|1\s*[x×]/, /dvojnasob|2\s*[x×]/], /pavel nema.{0,25}odstupn/),
    ],
  },
];
