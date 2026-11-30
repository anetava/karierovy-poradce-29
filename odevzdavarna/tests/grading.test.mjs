import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assessCase, assessSubmission, gradingCsv, gradingReport, loadGradingRows, matchesProfile, readCoverage, rosterVersion, summarize } from '../src/grading.js';
import { loadRubric } from '../src/grading-rubric.js';

const key = {
  version: 'test', lawDate: '2000-01-01', lawUrl: 'https://example.test/pravni-klíč',
  cases: Array.from({ length: 10 }, () => ({
    reference: '§ 999', solution: 'Zkušební řešení', sections: [999],
    rules: [{ points: 6, correction: 'Zkušební kritérium', patterns: [/argument/], conflict: /rozpor/ }],
  })),
};

const record = {
  meaning: 'Rozhodující argument', law: '§ 999', ai: 'Odpověď nástroje.', verdict: 'Opravuji',
  assessment: 'Test', advice: 'Doporučení', quote: 'Test citace', effective: '2000-01-01', readConfirmed: true,
  source: 'https://www.e-sbirka.cz/sb/2006/262',
};

const time = '2026-11-30T12:00:00.000Z';
const snapshot = (id, summaryRevision = 1) => ({
  student: { id, caseSummaries: { 0: { hasContent: true, savedAt: time, revision: summaryRevision } } },
  records: { 0: { record, savedAt: time, revision: 1 } },
});

test('all ten cases produce a draft and reserve two points for legal and reasoning review', () => {
  for (let id = 0; id < 10; id++) {
    const item = assessCase(id, record, key);
    assert.equal(item.id, id);
    assert.equal(item.criteria.reduce((sum, criterion) => sum + criterion.max, 0), 10);
    assert.deepEqual(item.points, [6, 1, 1]);
    assert.equal(item.approved, false);
  }
});

test('does not award legal points for text copied only into the AI answer or law quote', () => {
  assert.deepEqual(assessCase(0, { ai: 'argument', quote: 'argument' }, key).points, [0, 0, 0]);
});

test('conflicting reasoning and deceptive source links remain for review', () => {
  const item = assessCase(0, { ...record, meaning: 'argument v rozporu', source: 'https://www.e-sbirka.cz.example.test/sb/2006/262' }, key);
  assert.equal(item.points[0], 0);
  assert.match(item.criteria[0].feedback, /rozpor/);
  assert.match(item.criteria[1].feedback, /nerozpoznaný podklad/);
});

test('reports duplicate names and incomplete deliveries without including original answers', () => {
  const a = assessSubmission(snapshot('one'), { surname: 'Novák', expected: 2 }, key);
  a.cases[0].approved = true;
  a.records = { private: 'raw response' };
  const b = { id: 'two', surname: 'NOVA\u0301K', expected: 1, submittedAt: '', cases: [] };
  const rows = summarize([a, b]);
  assert.equal(rows.length, 2);
  assert.ok(rows.every(row => row.duplicateSurname));
  const reviewed = rows.find(row => row.id === 'one');
  assert.deepEqual([reviewed.received, reviewed.expected, reviewed.approved, reviewed.approvedPoints], [1, 2, 1, 8]);
  assert.ok(!JSON.stringify(gradingReport([a, b], [], key, readCoverage([a, b], [], true))).includes('raw response'));
  assert.match(gradingCsv([a, b]), /Přenos neúplný/);
  assert.match(gradingCsv([{ ...b, surname: ' =FORMULE()' }]), /"' =FORMULE\(\)"/);
});

test('full coverage requires the current roster and matching counts with no unread deliveries', () => {
  const a = assessSubmission(snapshot('one'), { surname: 'Test', expected: 1 }, key);
  assert.equal(readCoverage([a], [], true).complete, true);
  assert.equal(readCoverage([a], [], false).complete, false);
  assert.equal(readCoverage([a], [{ expected: 1 }], true).complete, false);
  assert.equal(readCoverage([{ ...a, expected: 2 }], [], true).complete, false);
  assert.equal(readCoverage([], [], true).complete, false);
  assert.equal(matchesProfile(snapshot('one')), true);
  assert.equal(matchesProfile(snapshot('one', 2)), false);
  assert.notEqual(rosterVersion([snapshot('one').student]), rosterVersion([snapshot('one', 2).student]));
});

test('retries temporary failures and inconsistent revisions, stops on denied reads, and limits concurrency', async () => {
  const rows = Array.from({ length: 12 }, (_, id) => ({ id: String(id) }));
  const attempts = new Map();
  let running = 0;
  let peak = 0;
  const results = await loadGradingRows(rows, async id => {
    peak = Math.max(peak, ++running);
    const attempt = (attempts.get(id) || 0) + 1;
    attempts.set(id, attempt);
    await new Promise(resolve => setImmediate(resolve));
    running--;
    if (id === '3') throw Object.assign(new Error(), { code: 'PERMISSION_DENIED' });
    if (id === '4' && attempt < 3) throw Object.assign(new Error(), { code: 'STORAGE_UNAVAILABLE' });
    return snapshot(id, id === '5' && attempt === 1 ? 2 : 1);
  }, () => true, () => {}, async () => {});
  assert.equal(peak, 4);
  assert.equal(results.length, rows.length);
  assert.equal(results[3].failed, true);
  assert.equal(attempts.get('3'), 1);
  assert.equal(results[4].attempts, 3);
  assert.equal(results[5].attempts, 2);
});

test('discards a result when authorization ends and refuses an unrelated private-key file', async () => {
  let active = true;
  const cancelled = await loadGradingRows([{ id: 'one' }], async () => {
    active = false;
    return snapshot('one');
  }, () => active);
  assert.deepEqual(cancelled, []);
  await assert.rejects(loadRubric(new Blob([JSON.stringify(key)])), /neodpovídá/);
});
