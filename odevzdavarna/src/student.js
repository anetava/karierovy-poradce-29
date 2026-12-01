import { createAuditStore } from './store.js';
import { parseBackup, MAX_BYTES, createDelivery, deliveryFingerprint } from './core.js';
import { renderRecords, date, download } from './ui.js';

const $ = id => document.getElementById(id);
const store = createAuditStore(window.AUDIT_FIREBASE_CONFIG, { persistStudentSession: true });
const pendingKey = 'pravni-audit-ai-odevzdani-v1';
let payload = null, delivery = null, receipt = null, busy = false, fileSequence = 0;
let pending = readPending();

function readPending() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(pendingKey));
    if (/^[a-f0-9]{64}$/.test(saved?.fingerprint) && /^[a-f0-9-]{36}$/.test(saved?.nonce)) return saved;
  } catch {
    // The open page can still retry if browser storage is blocked.
  }
  return null;
}

function setPending(value) {
  pending = value;
  try {
    if (value) sessionStorage.setItem(pendingKey, JSON.stringify(value));
    else sessionStorage.removeItem(pendingKey);
  } catch {
    // Keep using the current tab's in-memory state.
  }
}

function message(text, error = false) {
  $('status').textContent = text;
  $('status').className = 'status' + (error ? ' error' : '');
}

function ready() {
  $('submit').disabled = !payload || !$('surname').value.trim() || busy;
  $('surname').disabled = $('file').disabled = busy || Boolean(delivery);
  $('restart').disabled = busy;
}

$('surname').addEventListener('input', ready);
$('file').addEventListener('change', async () => {
  const sequence = ++fileSequence;
  payload = null;
  $('preview').hidden = true;
  ready();
  const file = $('file').files[0];
  if (!file) {
    message('');
    return;
  }
  try {
    if (file.size > MAX_BYTES) throw new Error('Záloha musí být nejvýše 4 MB.');
    const parsed = parseBackup(await file.text());
    if (sequence !== fileSequence) return;
    payload = parsed;
    const missing = Array.from({ length: 10 }, (_, id) => id).filter(id => !Object.prototype.hasOwnProperty.call(payload.records, id));
    $('filename').textContent = file.name;
    $('summary').textContent = `V záloze je ${payload.count} z 10 případů se zápisem. Jako vyplněné označeno: ${payload.complete}.`;
    $('backupWarning').hidden = missing.length === 0;
    $('backupWarning').textContent = missing.length
      ? `V této záloze chybí případy č. ${missing.map(id => id + 1).join(', ')}. Pokud jste je vyplnili, stáhněte čerstvou zálohu z prohlížeče, ve kterém jste pracovali. Jestli chcete odevzdat jen rozpracovanou část, můžete pokračovat.`
      : '';
    renderRecords($('records'), payload.records);
    $('preview').hidden = false;
    message(pending ? 'Pro pokračování použijte stejnou zálohu a příjmení jako při prvním pokusu.' : 'Zkontrolujte počet případů a odešlete práci.');
  } catch (error) {
    if (sequence === fileSequence) message(error.message, true);
  } finally {
    if (sequence === fileSequence) ready();
  }
});

$('submissionForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (!payload || busy || receipt) return;
  busy = true;
  ready();
  $('submit').textContent = 'Odesílám…';
  let confirmed = 0;
  message('Připojuji odevzdávárnu.');
  const slow = setTimeout(() => {
    if (!busy) return;
    message(`Přenos trvá déle. Potvrzeno ${confirmed} z ${payload.count}. Počkejte na potvrzení; soubor JSON máte stále u sebe.`);
  }, 15000);
  try {
    if (!delivery) {
      const fingerprint = await deliveryFingerprint(payload, $('surname').value);
      if (pending && pending.fingerprint !== fingerprint) {
        $('restart').hidden = false;
        throw new Error('Pro obnovení přiložte stejnou zálohu a zadejte stejné příjmení. Pro jiný soubor můžete začít nové odevzdání.');
      }
      if (!pending) {
        const { uid } = await store.ready();
        if (uid) await store.forget();
        setPending({ fingerprint, nonce: crypto.randomUUID() });
      }
      const { nonce } = pending;
      delivery = createDelivery(store, payload, $('surname').value, () => nonce);
    }
    receipt = await delivery.send((done, total) => {
      confirmed = done;
      message(done === total ? `Potvrzeno ${done} z ${total}. Ověřuji celý soubor na serveru…` : `Potvrzeno ${done} z ${total} případů.`);
    });
    $('receiptText').textContent = `${receipt.surname} · Potvrzeno ${receipt.count} z 10 případů · ${date(receipt.savedAt)}`;
    $('receiptId').textContent = receipt.id;
    $('receipt').hidden = false;
    $('submissionForm').hidden = true;
    message(receipt.count === 10 ? 'Všech 10 případů je potvrzeno.' : `Odevzdání ${receipt.count} z 10 případů je potvrzené.`);
    $('receiptTitle').focus();
    // Clear the tab's temporary identity after the receipt becomes visible.
    store.forget().then(() => setPending(null), () => {});
  } catch (error) {
    const caseMessage = error.caseNumber ? `Případ ${error.caseNumber}: ` : '';
    const counts = delivery ? `Potvrzeno ${delivery.received} z ${payload.count} případů. ` : '';
    message(`${counts}${caseMessage}${error.message}${delivery ? ' Můžete zkusit odeslat znovu.' : ''}`, true);
    if (['STUDENT_SESSION_EXPIRED', 'ENTRY_NAME_MISMATCH', 'WORKSPACE_MISMATCH'].includes(error.code)) $('restart').hidden = false;
    $('submit').textContent = 'Zkusit odeslat znovu';
  } finally {
    clearTimeout(slow);
    busy = false;
    ready();
  }
});

$('restart').addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  ready();
  try {
    await store.forget();
    delivery = null;
    setPending(null);
    $('restart').hidden = true;
    $('submit').textContent = 'Odevzdat práci vyučující';
    message('Můžete odeslat nový soubor. Případy přijaté při předchozím pokusu zůstávají v přehledu vyučující.');
  } catch (error) {
    message(error.message, true);
  } finally {
    busy = false;
    ready();
  }
});

$('receiptDownload').addEventListener('click', () => {
  if (!receipt) return;
  download(`POTVRZENÍ ODEVZDÁNÍ — PRÁVNÍ AUDIT AI\n\nPříjmení: ${receipt.surname}\nPotvrzeno: ${receipt.count} z 10 případů\nČas: ${date(receipt.savedAt)}\nIdentifikátor: ${receipt.id}\n`, 'potvrzeni_odevzdani.txt');
});
window.addEventListener('beforeunload', event => {
  if (busy || (delivery && !receipt)) {
    event.preventDefault();
    event.returnValue = '';
  }
});
if (pending) message('Je tu rozpracované odevzdání. Přiložte stejnou zálohu a zadejte stejné příjmení.');
ready();
