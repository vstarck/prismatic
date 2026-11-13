// The check pipeline: source -> build -> verify (technical, security, declarations, metadata, probes).
import { resolveComponentNode } from './exec.mjs';
import { sourceStage } from './stages/source.mjs';
import { buildStage, stagingDir } from './stages/build.mjs';
import { loadDefinition } from './definition.mjs';
import { describeSurface } from './surface.mjs';
import { checkTechnical } from './checks/technical.mjs';
import { checkSecurity, loadScannerAllow } from './checks/security.mjs';
import { checkDeclarations, checkMetadata } from './checks/declarations.mjs';
import { runProbes } from './checks/probes.mjs';

export const STAGE_ORDER = ['source', 'build', 'technical', 'security', 'declarations', 'metadata', 'probes'];

/** Stage functions; `deps.stages` may override any of them (tests). */
const DEFAULT_STAGES = {
  resolveNode: resolveComponentNode,
  source: sourceStage,
  build: buildStage,
  loadDefinition,
  describeSurface,
  technical: checkTechnical,
  security: checkSecurity,
  declarations: checkDeclarations,
  metadata: checkMetadata,
  probes: runProbes,
};

/**
 * An allow entry matches a finding with the same rule and the same item. A scanner entry may also name
 * `<file>#<rule>` (two parts), matching every hit of that rule in that file (`<file>#<rule>#<hash>`).
 */
const matches = (a, f) =>
  a.rule === f.rule && typeof a.item === 'string' && (a.item === f.item || (a.item.split('#').length === 2 && f.item.startsWith(`${a.item}#`)));

/** Split findings into failing and allowed by the config's allow entries. */
function partition(name, findings, allow) {
  const kept = [];
  const allowed = [];
  for (const f of findings) {
    (typeof f.item === 'string' && allow.some((a) => matches(a, f)) ? allowed : kept).push(f);
  }
  return { name, findings: kept, allowed };
}

/**
 * @param {import('./types.mjs').BuilderConfig} config
 * @param {import('./types.mjs').Deps & { stages?: object }} deps
 * @param {string} repoRoot
 * @returns {{ ok: boolean, stages: { name: string, findings: object[], allowed: object[] }[], ship: object|null, surface: object|null, shipDist: string|null }}
 */
export function runCheck(config, deps, repoRoot) {
  const st = { ...DEFAULT_STAGES, ...(deps.stages ?? {}) };
  const allow = config.allow ?? [];
  const stages = [];
  const result = (extra = {}) => ({ ok: stages.every((s) => s.findings.length === 0), stages, ship: null, surface: null, shipDist: null, ...extra });
  // A malformed allow.json is a config error: fail (exit 2) before any check runs.
  const scannerAllow = loadScannerAllow(config);
  const nodePath = st.resolveNode(config.source, deps);

  stages.push(partition('source', st.source(config, nodePath, deps, stagingDir(repoRoot, config.key)), allow));
  if (stages[0].findings.length) return result();

  const built = st.build(config, nodePath, deps, repoRoot);
  stages.push(partition('build', built.findings, allow));
  if (stages[1].findings.length) return result();

  const full = st.loadDefinition(built.fullDist, nodePath, deps);
  const ship = st.loadDefinition(built.shipDist, nodePath, deps);
  const shipDist = built.shipDist;
  const verify = (name, stage, fn) => {
    let found;
    try {
      found = fn();
    } catch (e) {
      found = [{ stage, rule: 'check-crashed', message: `the ${name} check crashed (${e?.constructor?.name ?? 'Error'})` }];
    }
    stages.push(partition(name, found, allow));
  };
  verify('technical', 'technical', () => st.technical({ config, full, ship, shipDist }));
  verify('security', 'security', () => st.security({ config, ship, shipDist, deps, allow: scannerAllow }));
  verify('declarations', 'declarations', () => st.declarations(ship));
  verify('metadata', 'metadata', () => st.metadata(ship, scannerAllow));
  verify('probes', 'visibility', () => st.probes({ config, ship, shipDist, nodePath, deps }));
  return result({ ship, surface: st.describeSurface(ship), shipDist });
}
