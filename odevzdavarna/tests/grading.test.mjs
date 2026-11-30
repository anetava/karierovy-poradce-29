import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assessCase, assessSubmission, gradingCsv, gradingReport, loadGradingRows, summarize } from '../src/grading.js';
import { RUBRIC } from '../src/grading-rubric.js';

const good = [
  'U stejného zaměstnavatele se všechny DPP sčítají do 300 hodin za kalendářní rok. Zbývá 60 hodin.',
  'Polovina stanovené doby činí 20 hodin v průměru. Pravidelných 30 hodin limit překračuje. Hodnotí se celá doba dohody, nejvýše 52 týdnů.',
  'Pro Janu nejvýše čtyři měsíce. Dohodu sjednat písemně nejpozději v den vzniku pracovního poměru.',
  'Druh práce, místo výkonu práce a den nástupu. Místo a den je nutné doplnit. Mzda není povinná. Písemná informace do 7 dnů.',
  'Lucie může podat písemnou výpověď bez uvedení důvodu. Nejméně dva měsíce ode dne doručení, končí stejným dnem, jinak poslední den měsíce. Zkontrolovat pracovní smlouvu a případné dodatky.',
  'Písemné zrušení ve zkušební době i bez důvodu. Pracovní poměr skončí doručením, pokud zaměstnanec neuvede pozdější den.',
  'Nutné jsou čtyři týdny trvání a 80 hodin při fiktivní týdenní době 20 hodin. Eva splňuje obě, má 100 hodin a právo na dovolenou.',
  'Nejpozději po šesti hodinách musí zaměstnavatel poskytnout alespoň 30 minut. Přestávka se nezapočítává.',
  'Při péči o dítě mladší 15 let lze písemně požádat o kratší pracovní dobu. Odmítnout lze pro vážné provozní důvody a s písemným odůvodněním.',
  'Musí být organizační rozhodnutí v příčinné souvislosti s nadbytečností. Důvod uvést konkrétně písemně. Stupně jsou jednonásobek, dvojnásobek a trojnásobek průměrného měsíčního výdělku.',
];
const record = (id, meaning = good[id]) => ({
  meaning, law: RUBRIC[id].reference, ai: 'Odpověď nástroje.', verdict: 'Opravuji', assessment: 'Ověřeno v zákoně.',
  advice: 'Proberte úpravu se zaměstnavatelem.', quote: 'Testovací citace', effective: '2026-01-01',
  readConfirmed: true, source: 'https://www.e-sbirka.cz/sb/2006/262',
});

test('all ten cases have correct numbering, ten available points and an unapproved draft', () => {
  good.forEach((_, id) => {
    const item = assessCase(id, record(id));
    assert.equal(item.id, id);
    assert.equal(item.criteria.reduce((sum, criterion) => sum + criterion.max, 0), 10);
    assert.equal(item.points.reduce((sum, points) => sum + points, 0), 10, item.title);
    assert.equal(item.approved, false);
  });
});

test('does not award legal points for text copied only into the AI answer or law quote', () => {
  const item = assessCase(0, { ai: good[0], quote: good[0] });
  assert.deepEqual(item.points, [0, 0, 0, 0]);
});

test('conflicting and deceptive evidence remains for review', () => {
  const value = record(0, good[0] + ' Nová dohoda má nový limit.');
  value.source = 'https://www.e-sbirka.cz.example.org/sb/2006/262';
  const item = assessCase(0, value);
  assert.equal(item.points[0], 0);
  assert.match(item.criteria[0].feedback, /rozpor/);
  assert.equal(item.points[2], 1);
});

test('reports separate deliveries with matching surnames, missing cases and review state', () => {
  const a = assessSubmission({ student: { id: 'one' }, records: { 0: { record: record(0) } } }, { surname: 'Novák', expected: 2 });
  a.cases[0].approved = true;
  a.cases[0].points[0] = 1;
  a.records = { private: 'raw response' };
  const b = { id: 'two', surname: 'NOVA\u0301K', expected: 1, submittedAt: '', cases: [] };
  const rows = summarize([a, b]);
  assert.equal(rows.length, 2);
  assert.ok(rows.every(row => row.duplicateSurname));
  const reviewed = rows.find(row => row.id === 'one');
  assert.deepEqual([reviewed.received, reviewed.expected, reviewed.approved, reviewed.approvedPoints], [1, 2, 1, 8]);
  assert.ok(!JSON.stringify(gradingReport([a, b], [])).includes('raw response'));
  assert.match(gradingCsv([a, b]), /Přenos neúplný/);
  assert.match(gradingCsv([{ ...b, surname: ' =FORMULE()' }]), /"' =FORMULE\(\)"/);
});

test('loads at most four at once, includes failures and drops a signed-out batch', async () => {
  const rows = Array.from({ length: 12 }, (_, id) => ({ id }));
  let running = 0;
  let peak = 0;
  const results = await loadGradingRows(rows, async id => {
    peak = Math.max(peak, ++running);
    await new Promise(resolve => setImmediate(resolve));
    running--;
    if (id === 3) throw new Error('denied');
    return id;
  }, () => true);
  assert.equal(peak, 4);
  assert.equal(results.length, rows.length);
  assert.equal(results[3].failed, true);
  let active = true;
  const cancelled = await loadGradingRows(rows, async () => { active = false; }, () => active);
  assert.deepEqual(cancelled, []);
});
