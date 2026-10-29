// Declarations for the shared core (plain JS). Detailed model types live in
// tools/viewer/src/types.ts; these stay loose on purpose so the JS remains the source of truth.
export declare function camelCase(name: string): string;
export declare function scanCode(code: string): { steps: string[]; vars: string[] };
export declare function walkInput(input: unknown, fn: (leaf: { type: string; value?: unknown }) => void): void;
export declare function isCodeString(v: unknown): boolean;
export declare function parseModel(src: string, file?: string): unknown;
export declare function findFlow(model: unknown, sel: string | number): unknown;
export declare function findStep(model: unknown, sel: string, flowSel?: string | number): unknown;
export declare function findConfigVar(model: unknown, key: string): unknown;
export declare function parsePath(p: string): (string | number)[];
export declare function usersOf(step: unknown): unknown;
export declare function dependenciesOf(step: unknown): unknown;
export declare function varUsages(model: unknown, cv: unknown): unknown;
export declare class UsageError extends Error {}
