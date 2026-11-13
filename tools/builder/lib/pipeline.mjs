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

/** Split findings into failing and allowed by the config's allow entries (rule + item). */
function partition(name, findings, allow) {
  const kept = [];
  const allowed = [];
  for (const f of findings) {
    (f.item !== undefined && allow.some((a) => a.rule === f.rule && a.item === f.item) ? allowed : kept).push(f);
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
  const nodePath = st.resolveNode(config.source, deps);

  stages.push(partition('source', st.source(config, nodePath, deps, stagingDir(repoRoot, config.key)), allow));
  if (stages[0].findings.length) return result();

  const built = st.build(config, nodePath, deps, repoRoot);
  stages.push(partition('build', built.findings, allow));
  if (stages[1].findings.length) return result();

  const full = st.loadDefinition(built.fullDist, nodePath, deps);
  const ship = st.loadDefinition(built.shipDist, nodePath, deps);
  const shipDist = built.shipDist;
  stages.push(partition('technical', st.technical({ config, full, ship, shipDist }), allow));
  stages.push(partition('security', st.security({ config, ship, shipDist, deps }), allow));
  stages.push(partition('declarations', st.declarations(ship), allow));
  stages.push(partition('metadata', st.metadata(ship, loadScannerAllow(config)), allow));
  stages.push(partition('probes', st.probes({ config, ship, shipDist, nodePath, deps }), allow));
  return result({ ship, surface: st.describeSurface(ship), shipDist });
}
