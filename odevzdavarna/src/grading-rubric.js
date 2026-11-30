export const MAX_RUBRIC_BYTES = 64 * 1024;
const RUBRIC_SHA256 = '4302c0691d0aaa847e91df663eff002d879923b4b789ac185a888209180fd73b';

export async function loadRubric(file) {
  if (!file || file.size > MAX_RUBRIC_BYTES) throw new Error('Vyberte soubor s bodovacím klíčem IVP.');
  const bytes = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  if (hash !== RUBRIC_SHA256) throw new Error('Soubor neodpovídá aktuální verzi bodovacího klíče. Vyberte původní soubor pro vyučující.');
  const data = JSON.parse(new TextDecoder().decode(bytes));
  for (const item of data.cases) {
    for (const rule of item.rules) {
      rule.patterns = rule.patterns.map(pattern => new RegExp(pattern));
      if (rule.conflict) rule.conflict = new RegExp(rule.conflict);
    }
  }
  return data;
}
