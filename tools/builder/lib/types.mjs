// Shared JSDoc types. No runtime code.

/** @typedef {{ profile: string }} OrgConfig */
/** @typedef {{ actions: string[], dataSources: string[], triggers: string[] }} SurfaceList */
/** @typedef {{ key: string, dir: string, source: string, orgs: Record<string, OrgConfig>,
 *   surface: SurfaceList, hooks: string[], allow: { rule: string, item: string, reason: string }[] }} BuilderConfig   // dir, source and hooks are absolute paths */
/** @typedef {{ stage: 'source'|'build'|'technical'|'security'|'declarations'|'metadata'|'visibility'|'publish', rule: string,
 *   message: string, item?: string, file?: string, line?: number }} Finding   // message never holds a value */
/** @typedef {{ inputs: Record<string, { type: string, required: boolean }> }} ItemSurface */
/** @typedef {{ actions: Record<string, ItemSurface>, dataSources: Record<string, ItemSurface>,
 *   triggers: Record<string, ItemSurface>, connections: Record<string, ItemSurface> }} Surface */
/** @typedef {{ added: string[], removed: string[], changed: string[], breaking: string[] }} SurfaceDiff */
/** A loaded definition without functions: key, public, display, connections[], actions{}, dataSources{}, triggers{},
 *  each item { key, display, examplePayload?, inputs: [{ key, label, type, required, comments, default }] }.
 *  @typedef {object} DefinitionSnapshot */
/** Injectable process runner, same contract as child_process.spawnSync's return.
 *  @typedef {{ spawn: (cmd: string, args: string[], opts: object) => { status: number|null, stdout: string,
 *   stderr: string, error?: Error } }} Deps */

export {};
