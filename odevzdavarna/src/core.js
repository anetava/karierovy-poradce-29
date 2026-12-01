import { normalizeRecord, FIELD_LIMITS } from './store.js';
export const MAX_BYTES = 4 * 1024 * 1024;
export const PREFIX = 'Odevzdání';
export function parseBackup(text) {
  if (new TextEncoder().encode(text).length > MAX_BYTES) throw new Error('Soubor je příliš velký. Vyberte zálohu JSON do 4 MB.');
  let data;
  try { data = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new Error('Soubor není platný JSON. V auditu zvolte „Stáhnout zálohu JSON“.'); }
  if (!data || data.app !== 'pravni-audit-ai' || data.version !== 2 || !data.records || typeof data.records !== 'object' || Array.isArray(data.records)) throw new Error('Toto není záloha Právního auditu AI. Potřebujete soubor moje_pravni_audity_zaloha.json.');
  const records = {};
  for (const [id, value] of Object.entries(data.records)) {
    if (!/^[0-9]$/.test(id)) throw new Error('Záloha obsahuje neplatné číslo případu.');
    let record;
    try {
      record = normalizeRecord(value);
    } catch (error) {
      throw new Error(`Případ ${Number(id) + 1}: ${error.message}`, { cause: error });
    }
    if (Object.keys(FIELD_LIMITS).some(key => record[key].trim())) records[id] = record;
  }
  if (!Object.keys(records).length) throw new Error('Záloha neobsahuje žádnou odpověď. Nejdřív vyplňte alespoň část jednoho případu.');
  return { records, count: Object.keys(records).length, complete: Object.values(records).filter(r=>r.complete).length };
}
export function submissionName(surname, count) {
  const name = surname.trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 60 || /[\u0000-\u001f\u007f]/.test(name)) throw new Error('Zadejte příjmení v délce 2 až 60 znaků.');
  if (!Number.isInteger(count) || count < 1 || count > 10) throw new Error('Neplatný počet případů.');
  return `${PREFIX} [${count}] · ${name}`;
}
export function submissionInfo(student) {
  const m = /^Odevzdání \[(10|[1-9])\] · (.+)$/.exec(student.displayName || '');
  if (!m) return null;
  const received = Object.values(student.caseSummaries || {}).filter(s=>s.hasContent && s.savedAt).length;
  return { surname:m[2], expected:Number(m[1]), received, complete:received===Number(m[1]) };
}
const retryable = new Set(['STORAGE_UNAVAILABLE', 'STORAGE_ERROR', 'QUOTA_EXCEEDED', 'REVISION_CONFLICT']);

async function retry(operation, wait) {
  for (const delay of [0, 700, 1800, 4000]) {
    if (delay) await wait(delay);
    try {
      return await operation();
    } catch (error) {
      if (!retryable.has(error.code) || delay === 4000) throw error;
    }
  }
}

function sameRecord(actual, expected) {
  return Boolean(actual && Object.keys(expected).every(key => actual[key] === expected[key]));
}

function workspaceMismatch(message) {
  return Object.assign(new Error(message), { code: 'WORKSPACE_MISMATCH' });
}

export async function deliveryFingerprint(payload, surname) {
  const name = submissionName(surname, payload.count);
  const bytes = new TextEncoder().encode(JSON.stringify([name, payload.records]));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
}

// The per-case mutation ID is stable across retries and a reload of this tab.
export function createDelivery(store, payload, surname, uuid = () => crypto.randomUUID(), wait = delay => new Promise(resolve => setTimeout(resolve, delay))) {
  const name = submissionName(surname, payload.count);
  const entries = Object.entries(payload.records).map(([id, record]) => ({ id, record, mutationId: uuid() }));
  let workspace = null, busy = false, receipt = null;
  const acknowledged = new Map();

  function reconcile(records) {
    for (const [id, saved] of Object.entries(records)) {
      if (!Object.prototype.hasOwnProperty.call(payload.records, id) || !sameRecord(saved.record, payload.records[id])) {
        throw workspaceMismatch('Toto odevzdání už obsahuje jiné odpovědi. Přiložte původní zálohu nebo začněte nové odevzdání.');
      }
      if (saved.savedAt) acknowledged.set(id, saved);
    }
  }

  return {
    async send(progress = () => {}) {
      if (busy) throw new Error('Odesílání už probíhá.');
      if (receipt) return receipt;
      busy = true;
      try {
        workspace ||= await retry(() => store.start(name), wait);
        reconcile(workspace.records ?? {});
        progress(acknowledged.size, entries.length);
        for (const item of entries) {
          if (acknowledged.has(item.id)) continue;
          try {
            const ack = await retry(() => store.save(workspace.studentId, item.id, {
              record: item.record, baseRevision: 0, mutationId: item.mutationId,
            }), wait);
            acknowledged.set(item.id, ack);
          } catch (error) {
            error.caseNumber = Number(item.id) + 1;
            throw error;
          }
          progress(acknowledged.size, entries.length);
        }
        const verified = await retry(async () => {
          const loaded = await store.resume(workspace.studentId);
          if (loaded.displayName !== name) throw workspaceMismatch('Potvrzení patří k jinému odevzdání.');
          const records = loaded.records;
          if (entries.some(item => !records[item.id]?.savedAt)) {
            throw Object.assign(new Error('Server zatím nepotvrdil všechny případy.'), { code: 'STORAGE_UNAVAILABLE' });
          }
          reconcile(records);
          return records;
        }, wait);
        receipt = {
          id: workspace.studentId,
          surname: name.split(' · ').slice(1).join(' · '),
          count: entries.length,
          savedAt: Object.values(verified).map(item => item.savedAt).sort().pop(),
        };
        return receipt;
      } finally {
        busy = false;
      }
    },
    get received() { return acknowledged.size; },
  };
}
