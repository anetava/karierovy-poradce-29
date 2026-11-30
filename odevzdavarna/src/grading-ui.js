import { loadRubric } from './grading-rubric.js';
import { submissionInfo } from './core.js';
import { assessSubmission, gradingCsv, gradingReport, loadGradingRows, MAX_CASE_POINTS, readCoverage, rosterVersion, summarize } from './grading.js';
import { date, download, el, renderRecords } from './ui.js';

const button = (text, action) => {
  const node = el('button', text, 'secondary');
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
};

export function createGradingView({ store, panel, getRows }) {
  let generation = 0;
  let batch = [];
  const reviewedRows = new Map();
  let unread = [];
  let running = false;
  let available = false;
  let selected = null;
  let key = null;
  let keyGeneration = 0;
  let snapshot = null;
  let matchesSnapshot = false;

  const status = el('p', '', 'status');
  status.setAttribute('role', 'status');
  const overview = el('div', undefined, 'grading-table');
  const detail = el('section', undefined, 'card');
  detail.hidden = true;
  const file = el('input');
  file.type = 'file';
  file.accept = '.json,application/json';
  const fileLabel = el('label', 'Soukromý bodovací klíč pro vyučující', 'grading-criterion');
  const coverageStatus = el('p', '', 'muted');
  coverageStatus.setAttribute('role', 'status');
  fileLabel.append(file);
  file.addEventListener('change', async () => {
    if (!available || !file.files[0]) return;
    const mine = ++keyGeneration;
    const selectedFile = file.files[0];
    file.value = '';
    try {
      const data = await loadRubric(selectedFile);
      if (mine !== keyGeneration || !available) return;
      key = data;
      status.textContent = 'Bodovací klíč je načten. Můžete spustit hodnocení.';
      setControls();
    } catch (error) {
      if (mine === keyGeneration && available) status.textContent = error.message;
    }
  });
  const coverage = () => readCoverage(batch, unread, available && matchesSnapshot && snapshot === rosterVersion(getRows()));
  const start = button('Vyhodnotit načtenou skupinu', run);
  const exportCsv = button('Stáhnout přehled CSV', () => {
    if (available && !running && (batch.length || unread.length)) {
      download(gradingCsv(batch, unread, coverage()), 'pravni-audit-prehled.csv', 'text/csv;charset=utf-8');
    }
  });
  const exportJson = button('Stáhnout hodnocení JSON', () => {
    if (available && !running && (batch.length || unread.length)) {
      download(JSON.stringify(gradingReport(batch, unread, key, coverage()), null, 2), 'pravni-audit-hodnoceni.json', 'application/json;charset=utf-8');
    }
  });
  const controls = el('div', undefined, 'actions');
  controls.append(start, exportCsv, exportJson);
  panel.append(
    el('h2', 'Hodnocení právních auditů'),
    el('p', 'Každý případ má nejvýše 10 bodů. Při revizi ověřte souvislosti odpovědi. Po 1 bodu za přesnost právních podkladů a za kvalitu rozboru může přidělit vyučující.'),
    el('p', 'Hodnocení je v paměti této stránky. CSV a JSON obsahují příjmení a jsou určeny vyučující. Před odchodem z přehledu si výsledek stáhněte.', 'help'),
    fileLabel, controls, status, coverageStatus, overview, detail,
  );

  function setControls() {
    file.disabled = !available || running;
    start.disabled = !available || !key || running;
    exportCsv.disabled = exportJson.disabled = !available || running || (!batch.length && !unread.length);
  }

  function renderCoverage() {
    coverageStatus.textContent = '';
    if (snapshot === null) return;
    const result = coverage();
    if (!result.current) {
      coverageStatus.textContent = 'Přehled se od kontrolního načtení změnil nebo čeká na potvrzení serveru. Pro ověření pokrytí spusťte hodnocení znovu.';
      return;
    }
    if (!result.expected) return;
    coverageStatus.textContent = result.complete
      ? `Pokrytí odevzdaných případů 100 % · ověřeno ${result.received} z ${result.expected}. Tento údaj potvrzuje rozsah zpracování.`
      : `Načteno ${result.received} z ${result.expected} očekávaných případů. Neúplná odevzdání ${result.incomplete}, nenačtená odevzdání ${result.unread}.`;
  }

  function renderOverview() {
    overview.replaceChildren();
    renderCoverage();
    const rows = summarize(batch);
    const count = rows.reduce((sum, row) => sum + row.received, 0);
    const approved = rows.reduce((sum, row) => sum + row.approved, 0);
    if (!rows.length && !unread.length) return;
    overview.append(el('p', `${rows.length} načtených odevzdání · ${count} případů · ${approved} schválených · ${unread.length} nenačtených odevzdání`));
    const table = el('table');
    const header = table.createTHead().insertRow();
    for (const name of ['Příjmení a přijetí', 'Načteno', 'Body / maximum', 'Schváleno', 'Stav', 'Detail']) {
      const cell = el('th', name);
      cell.scope = 'col';
      header.append(cell);
    }
    const body = table.createTBody();
    for (const row of rows) {
      const tr = body.insertRow();
      const flags = [];
      if (row.received !== row.expected) flags.push('Neúplný přenos');
      if (row.duplicateSurname) flags.push('Shodné příjmení – ověřit totožnost');
      for (const value of [
        `${row.surname} · ${date(row.submittedAt)} · ${row.id.slice(-8)}`,
        `${row.received} / ${row.expected}`,
        `${row.totalPoints} / ${row.received * MAX_CASE_POINTS}`,
        `${row.approved} / ${row.received} · ${row.approvedPoints} b.`,
        flags.join(' · ') || (row.received && row.approved === row.received ? 'Schváleno' : 'K revizi'),
      ]) tr.insertCell().textContent = value;
      tr.insertCell().append(button('Zobrazit hodnocení', () => show(row.id)));
    }
    for (const row of unread) {
      const tr = body.insertRow();
      for (const value of [`${row.surname} · ${date(row.submittedAt)} · ${row.id.slice(-8)}`, `— / ${row.expected}`, '—', '—', 'Načtení selhalo', '—']) {
        tr.insertCell().textContent = value;
      }
    }
    overview.append(table);
  }

  function show(id) {
    const row = batch.find(item => item.id === id);
    if (!available || !row) return;
    selected = id;
    detail.hidden = false;
    const heading = el('h3', `${row.surname} · ${date(row.submittedAt)}`);
    heading.tabIndex = -1;
    const close = button('Zavřít hodnocení', () => {
      selected = null;
      detail.replaceChildren();
      detail.hidden = true;
    });
    detail.replaceChildren(heading, el('p', `ID odevzdání ${row.id}`, 'muted'), close);
    for (const entry of row.cases) {
      const section = el('details', undefined, 'case');
      const label = el('summary');
      const body = el('div', undefined, 'case-body');
      const solution = el('p', entry.solution);
      const source = el('a', `${entry.reference} · e-Sbírka · rozhodné datum ${entry.lawDate}`);
      source.href = entry.lawUrl;
      source.target = '_blank';
      source.rel = 'noopener noreferrer';
      const work = el('div');
      renderRecords(work, { [entry.id]: row.records[entry.id] });
      work.querySelector('summary').prepend(document.createTextNode('Odevzdaný rozbor · '));
      body.append(solution, source, work);
      const approve = button('Schválit hodnocení případu', () => {
        if (!available || selected !== id) return;
        entry.approved = true;
        update();
        renderOverview();
      });
      function update() {
        const total = entry.points.reduce((sum, value) => sum + value, 0);
        label.textContent = `${entry.id + 1}. ${entry.title} · ${total} / ${MAX_CASE_POINTS} b. · ${entry.approved ? 'schváleno' : 'k revizi'}`;
        approve.disabled = entry.approved;
      }
      const changed = () => {
        entry.approved = false;
        update();
        renderOverview();
      };
      entry.criteria.forEach((criterion, i) => {
        const wrapper = el('label', undefined, 'grading-criterion');
        const points = el('select');
        for (let value = 0; value <= criterion.max; value++) {
          const option = el('option', `${value} / ${criterion.max} b.`);
          option.value = String(value);
          points.append(option);
        }
        points.value = String(entry.points[i]);
        points.addEventListener('change', () => {
          if (!available || selected !== id) return;
          entry.points[i] = Number(points.value);
          changed();
        });
        wrapper.append(el('span', criterion.label), points);
        body.append(wrapper, el('p', criterion.feedback, 'muted'));
      });
      const feedback = el('label', 'Slovní zpětná vazba', 'grading-criterion');
      const note = el('textarea');
      note.rows = 4;
      note.maxLength = 8000;
      note.value = entry.feedback;
      note.addEventListener('input', () => {
        if (!available || selected !== id) return;
        entry.feedback = note.value;
        if (entry.approved) changed();
      });
      feedback.append(note);
      body.append(feedback, approve);
      section.append(label, body);
      update();
      detail.append(section);
    }
    if (!row.cases.length) detail.append(el('p', 'V tomto odevzdání zatím není načten žádný případ.'));
    heading.focus();
  }

  async function run() {
    if (!available || !key || running) return;
    running = true;
    const mine = ++generation;
    const active = () => available && generation === mine;
    selected = null;
    detail.replaceChildren();
    detail.hidden = true;
    setControls();
    status.textContent = 'Načítám případy z databáze…';
    const rows = getRows();
    const requestedVersion = rosterVersion(rows);
    const results = await loadGradingRows(rows, id => store.studentDetails(id), active, (done, total) => {
      status.textContent = `Načteno ${done} z ${total} odevzdání…`;
    });
    if (!active()) return;
    batch = [];
    unread = [];
    snapshot = requestedVersion;
    matchesSnapshot = results.every(({ row, value }) => !value || rosterVersion([row]) === rosterVersion([value.student]));
    for (const { row, value, attempts } of results) {
      const info = value && submissionInfo(value.student);
      if (!info) {
        unread.push({ id: row.id, surname: submissionInfo(row).surname, submittedAt: row.lastSavedAt || row.joinedAt || '', expected: submissionInfo(row).expected, attempts });
        continue;
      }
      const graded = assessSubmission(value, info, key);
      const prior = reviewedRows.get(graded.id);
      if (prior) graded.cases = graded.cases.map(item => {
        const old = prior.records[item.id];
        const current = value.records[item.id];
        const review = prior.cases.find(entry => entry.id === item.id);
        return review && old.revision === current.revision && old.savedAt === current.savedAt ? review : item;
      });
      const evaluated = { ...graded, records: value.records };
      reviewedRows.set(evaluated.id, evaluated);
      batch.push(evaluated);
    }
    running = false;
    status.textContent = results.length ? 'Návrhy bodů a zpětné vazby jsou připraveny ke kontrole.' : 'V odevzdávárně zatím nejsou žádné práce.';
    setControls();
    renderOverview();
  }

  function reset() {
    available = running = false;
    generation++;
    keyGeneration++;
    key = null;
    file.value = '';
    snapshot = null;
    matchesSnapshot = false;
    coverageStatus.textContent = '';
    reviewedRows.clear();
    batch = [];
    unread = [];
    selected = null;
    status.textContent = '';
    overview.replaceChildren();
    detail.replaceChildren();
    detail.hidden = true;
    setControls();
  }

  reset();
  return {
    reset,
    setAvailable(value) {
      if (!value && running) {
        generation++;
        running = false;
        status.textContent = 'Načítání se přerušilo. Spusťte hodnocení znovu po potvrzení přehledu ze serveru.';
      }
      available = value;
      setControls();
      renderCoverage();
    },
  };
}
