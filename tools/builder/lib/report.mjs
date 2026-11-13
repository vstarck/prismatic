// Renders a check result as text or JSON. Deterministic; findings carry no values.
import { stripControl } from '../../core/render.mjs';
import { STAGE_ORDER } from './pipeline.mjs';

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const rank = (n) => (STAGE_ORDER.includes(n) ? STAGE_ORDER.indexOf(n) : STAGE_ORDER.length);
const where = (f) => f.item ?? (f.file !== undefined ? `${f.file}${f.line !== undefined ? `:${f.line}` : ''}` : '-');
const sortFindings = (list) => [...list].sort((a, b) => cmp(a.rule, b.rule) || cmp(where(a), where(b)) || cmp(a.message, b.message));

/**
 * @param {{ ok: boolean, stages: { name: string, findings: object[], allowed?: object[] }[] }} res
 * @param {{ json: boolean }} opts
 * @returns {string}
 */
export function renderReport(res, { json }) {
  const stages = [...res.stages].sort((a, b) => rank(a.name) - rank(b.name)).map((s) => ({ ...s, findings: sortFindings(s.findings), allowed: sortFindings(s.allowed ?? []) }));
  if (json) return JSON.stringify({ ok: res.ok, stages }, null, 2);
  const lines = [];
  for (const s of stages) lines.push(`${s.findings.length ? 'FAIL' : 'PASS'} ${s.name} (${s.findings.length})`);
  for (const s of stages) {
    for (const f of s.findings) lines.push(stripControl(`${s.name} ${f.rule} ${where(f)} ${f.message}`));
    for (const f of s.allowed) lines.push(stripControl(`${s.name} ${f.rule} ${where(f)} ${f.message} (allowed)`));
  }
  return lines.join('\n');
}
