// Typed facade over the shared JS core (tools/core). All parsing/checking logic lives there,
// so the viewer and `iview` always agree.

import { parseModel as coreParse, usersOf as coreUsersOf, dependenciesOf as coreDeps, varUsages as coreVarUsages } from '../../core/model.mjs';
import { check as coreCheck } from '../../core/check.mjs';
import { renderInput as coreRenderInput, conditionsByBranch as coreConditions, isEmptyInput as coreIsEmpty } from '../../core/render.mjs';
import type { CheckResult, ConfigVar, Input, Model, Step } from './types';

export const parseModel = (src: string, file: string): Model => coreParse(src, file) as unknown as Model;
export const check = (model: Model): CheckResult => coreCheck(model) as unknown as CheckResult;
export const renderInput = (input: unknown, width = 400): string => coreRenderInput(input, width);
export const isEmptyInput = (input: Input): boolean => coreIsEmpty(input);
export const conditionsByBranch = (step: Step): Record<string, string> => coreConditions(step);

export const usersOf = (step: Step): { step: Step; via: string[] }[] => coreUsersOf(step) as never;
export const dependenciesOf = (step: Step): { steps: { step: Step; via: string[] }[]; unresolved: { id: string; via: string; expr: string }[] } =>
  coreDeps(step) as never;
export const varUsages = (
  model: Model,
  cv: ConfigVar,
): { steps: { step: Step; via: string[] }[]; configVars: { configVar: ConfigVar; via: string[] }[]; pages: string[] } =>
  coreVarUsages(model, cv) as never;

/** Upstream (what it uses) and downstream (what uses it) sets, direct or transitive. */
export function lineage(step: Step, transitive: boolean): { up: Set<Step>; down: Set<Step> } {
  const up = new Set<Step>();
  const down = new Set<Step>();
  const walk = (s: Step, set: Set<Step>, next: (x: Step) => Step[]) => {
    for (const n of next(s)) {
      if (n === step || set.has(n)) continue;
      set.add(n);
      if (transitive) walk(n, set, next);
    }
  };
  walk(step, up, (s) => dependenciesOf(s).steps.map((d) => d.step));
  walk(step, down, (s) => usersOf(s).map((u) => u.step));
  return { up, down };
}

export const yamlPath = (path: (string | number)[]) =>
  path.map((p) => (typeof p === 'number' ? `[${p}]` : `.${p}`)).join('').replace(/^\./, '');

export const linesLabel = (r: [number, number] | null) => (!r ? 'L?' : r[0] === r[1] ? `L${r[0]}` : `L${r[0]}-${r[1]}`);

/** Containers from the flow root to the step, e.g. existInvoice[Exist] > loopOverItems(loop). */
export function containerChain(step: Step): { step: Step; label: string }[] {
  const chain: { step: Step; label: string }[] = [];
  let branch = step.branch;
  for (let p = step.parent; p; p = p.parent) {
    chain.unshift({ step: p, label: branch ? `${p.name} [${branch}]` : `${p.name} (loop)` });
    branch = p.branch;
  }
  return chain;
}
