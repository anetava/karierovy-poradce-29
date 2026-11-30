import { CASES } from './data.js';
import { LAW_DATE, LAW_URL, RUBRIC, RUBRIC_VERSION } from './grading-rubric.js';

export const MAX_CASE_POINTS = 10;
export const surnameKey = name => name.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('cs');
const normalize = text => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
const present = value => typeof value === 'string' && Boolean(value.trim());

function knownStatuteSource(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password &&
      /^(www\.)?e-sbirka\.(gov\.cz|cz)$/.test(url.hostname) &&
      /(?:^|\/)sb\/2006\/262(?:\/|$)/.test(url.pathname);
  } catch {
    return false;
  }
}

export function assessCase(id, record) {
  const rubric = RUBRIC[id];
  const ownText = [record.meaning, record.assessment, record.advice].map(normalize).filter(Boolean);
  const criteria = rubric.rules.map(rule => {
    const conflict = rule.conflict && ownText.some(text => rule.conflict.test(text));
    const matched = rule.patterns.every(pattern => ownText.some(text => pattern.test(text)));
    return {
      label: rule.correction,
      max: rule.points,
      suggested: matched && !conflict ? rule.points : 0,
      feedback: conflict ? 'Text obsahuje možný rozpor. Ověřte, zda jde o závěr studenta, nebo o tvrzení, které vyvrací.' :
        matched ? 'V rozboru nebo doporučení byly nalezeny očekávané prvky. Potvrďte jejich význam v souvislostech.' :
        'Některý z očekávaných prvků se nepodařilo najít. Ověřte případnou jinou správnou formulaci.',
    };
  });

  const cited = normalize(record.law);
  const refs = rubric.sections.every(section => new RegExp('(?:§|paragraf)\\s*' + section + '\\b').test(cited)) ||
    (rubric.sections.every(section => new RegExp('\\b' + section + '\\b').test(cited)) && /262\s*\/\s*2006|zakonik prace/.test(cited));
  const hasEvidence = refs && knownStatuteSource(record.source) && present(record.quote) && present(record.effective) && record.readConfirmed === true;
  const audit = [record.ai, record.verdict, record.assessment, record.advice].filter(present).length;
  criteria.push({
    label: 'Uveďte předpis, přesná ustanovení, účinné znění, odkaz, krátkou citaci a potvrzení čtení.',
    max: 2,
    suggested: hasEvidence ? 2 : refs ? 1 : 0,
    feedback: hasEvidence ? 'Podklady jsou vyplněny. Ověřte přesný odstavec, citaci a účinnost pro datum skutku.' :
      'Ověřte chybějící nebo nerozpoznaný podklad. Relevantní ustanovení ' + rubric.reference + '.',
  }, {
    label: 'Porovnejte skutečnou odpověď AI se zákonem, zdůvodněte závěr a formulujte praktickou radu.',
    max: 2,
    suggested: audit === 4 ? 2 : audit >= 2 ? 1 : 0,
    feedback: audit === 4 ? 'Všechna čtyři pole jsou vyplněna. Posuďte přesnost porovnání a použitelnost rady.' :
      'V zápisu chybí část podkladů k ověření odpovědi AI nebo konkrétní rada.',
  });

  return {
    id, title: CASES[id].title, reference: rubric.reference, lawDate: rubric.date || LAW_DATE, lawUrl: LAW_URL,
    solution: rubric.solution, criteria, points: criteria.map(item => item.suggested),
    feedback: criteria.filter(item => item.suggested < item.max).map(item => item.label).join('\n') ||
      'Rozbor pokrývá očekávané prvky. Před schválením zkontrolujte právní argumentaci, zdroj a radu klientovi.',
    approved: false,
  };
}

export function assessSubmission({ student, records }, info) {
  const cases = Object.entries(records)
    .filter(([id, item]) => /^[0-9]$/.test(id) && item.record)
    .map(([id, item]) => assessCase(Number(id), item.record));
  return {
    id: student.id, surname: info.surname, submittedAt: student.lastSavedAt || student.joinedAt || '',
    expected: info.expected, cases,
  };
}

export function summarize(rows) {
  const points = list => list.reduce((total, item) => total + item.points.reduce((sum, value) => sum + value, 0), 0);
  const counts = new Map();
  for (const row of rows) {
    const key = surnameKey(row.surname);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return rows.map(row => {
    const approved = row.cases.filter(item => item.approved);
    return {
      ...row, duplicateSurname: counts.get(surnameKey(row.surname)) > 1,
      received: row.cases.length, approved: approved.length,
      totalPoints: points(row.cases), approvedPoints: points(approved),
    };
  }).sort((a, b) => a.surname.localeCompare(b.surname, 'cs') || a.submittedAt.localeCompare(b.submittedAt));
}

export function gradingReport(rows, unread) {
  return { version: RUBRIC_VERSION, legalReferenceDate: LAW_DATE, createdAt: new Date().toISOString(), submissions: summarize(rows).map(({ records, ...row }) => row), unread };
}

// Prefix spreadsheet formulas after ignoring leading whitespace and control characters.
const csvCell = value => {
  const text = String(value).replace(/^[\s\p{Cf}\p{Cc}]*[=+@-]/u, match => "'" + match);
  return '"' + text.replaceAll('"', '""') + '"';
};

export function gradingCsv(rows, unread = []) {
  const header = [
    'Příjmení', 'ID odevzdání', 'Přijato', 'Případy načtené', 'Případy očekávané', 'Body celkem', 'Možné body',
    'Schválené případy', 'Schválené body', 'Stav', ...CASES.map((item, index) => `${index + 1}. ${item.title}`),
  ];
  const data = summarize(rows).map(row => [
    row.surname, row.id, row.submittedAt, row.received, row.expected, row.totalPoints, row.received * MAX_CASE_POINTS,
    row.approved, row.approvedPoints, [
      row.received !== row.expected ? 'Přenos neúplný' : '',
      row.duplicateSurname ? 'Shoda příjmení – ověřit totožnost' : '',
      row.received && row.approved === row.received ? 'Načtené případy schváleny' : 'K revizi',
    ].filter(Boolean).join(' · '),
    ...CASES.map((_, id) => {
      const entry = row.cases.find(item => item.id === id);
      return entry ? `${entry.points.reduce((sum, value) => sum + value, 0)} / ${MAX_CASE_POINTS} (${entry.approved ? 'schváleno' : 'k revizi'})` : '';
    }),
  ]);
  for (const row of unread) data.push([row.surname, row.id, row.submittedAt, '', row.expected, '', '', '', '', 'Načtení selhalo', ...CASES.map(() => '')]);
  return '\uFEFF' + [header, ...data].map(row => row.map(csvCell).join(';')).join('\r\n');
}

export async function loadGradingRows(rows, load, active, progress = () => {}) {
  const input = Array.from(rows);
  const results = new Array(input.length);
  let index = 0;
  let done = 0;

  async function worker() {
    while (active() && index < input.length) {
      const position = index++;
      const row = input[position];
      try {
        results[position] = { row, value: await load(row.id) };
      } catch {
        results[position] = { row, failed: true };
      }
      if (active()) progress(++done, input.length);
    }
  }

  await Promise.all(Array.from({ length: Math.min(4, input.length) }, worker));
  return active() ? results : [];
}
