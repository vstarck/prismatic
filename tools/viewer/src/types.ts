// Types for the shared core model (tools/core/model.mjs is plain JS; these describe its output).

export type LineRange = [number, number] | null;

export interface Input {
  type?: string;
  value?: unknown;
  name?: unknown;
  [k: string]: unknown;
}

export interface StepRefUse {
  id: string;
  via: string;
  expr: string;
}

export interface VarRefUse {
  key: string;
  via: string;
}

export type StepKind = 'trigger' | 'branch' | 'loop' | 'code' | 'action';

export interface Branch {
  name: string;
  lines: LineRange;
  steps: Step[];
}

export interface Step {
  flow: Flow;
  parent: Step | null;
  branch: string | null;
  depth: number;
  path: (string | number)[];
  addr: string;
  name: string;
  refId: string;
  component: string | null;
  version: number | null;
  isPublic: boolean | null;
  action: string | null;
  isTrigger: boolean;
  description: string;
  inputs: Record<string, Input>;
  errorConfig: Record<string, unknown> | null;
  lines: LineRange;
  kind: StepKind;
  code: string | null;
  branches: Branch[] | null;
  loopSteps: Step[] | null;
  stepRefs: StepRefUse[];
  varRefs: VarRefUse[];
  flowCalls: string[];
}

export interface Flow {
  index: number;
  name: string;
  refId: string;
  path: (string | number)[];
  lines: LineRange;
  raw: Record<string, unknown>;
  steps: Step[];
  all: Step[];
}

export interface ConfigVar {
  index: number;
  key: string;
  dataType: string;
  orgOnly: boolean | null;
  path: (string | number)[];
  lines: LineRange;
  raw: Record<string, unknown> & { inputs?: Record<string, Input> };
  code: string | null;
  pages: string[];
  varRefs: VarRefUse[];
}

export interface ConfigPage {
  index: number;
  name: string;
  userLevelConfigured: boolean | null;
  lines: LineRange;
  elements: { type: string; value: unknown }[];
}

export interface Model {
  file: string;
  data: Record<string, unknown>;
  totalLines: number;
  flows: Flow[];
  steps: Step[];
  configVars: ConfigVar[];
  pages: ConfigPage[];
}

export interface IssueTarget {
  flow?: number;
  step?: string;
  configVar?: string;
  page?: string;
}

export interface Issue {
  level: 'error' | 'warning';
  code: string;
  where: string;
  message: string;
  lines: LineRange;
  target: IssueTarget | null;
}

export interface CheckResult {
  errors: number;
  warnings: number;
  issues: Issue[];
}

// ---- server API

export interface ExportFile {
  path: string;
  abs: string;
  size: number;
  mtimeMs: number;
  openNotes: number;
}

export interface Note {
  id: string;
  flow: string;
  step?: string;
  status: 'open' | 'resolved';
  author: string;
  created: string;
  updated?: string;
  text: string;
}

export interface NotesFile {
  path: string;
  exists: boolean;
  notes: Note[];
}

export type NotesOp =
  | { op: 'add'; note: { flow: string; step?: string; text: string; author: string } }
  | { op: 'update'; id: string; patch: { text?: string; status?: Note['status'] } }
  | { op: 'delete'; id: string };

export interface ChangeEvent {
  path: string;
  kind: 'change' | 'add' | 'unlink';
  isNotes: boolean;
}

/** What the inspector shows. */
export type Selection =
  | { type: 'none' }
  | { type: 'step'; flow: number; step: string }
  | { type: 'var'; key: string };
