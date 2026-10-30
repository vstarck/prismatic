export interface Hit { rule: string; line: number; length: number; start?: number; end?: number }
export interface Allow { emails?: string[]; emailDomains?: string[]; paths?: string[] }
export declare const RULES: { id: string; re: RegExp; group?: number; valid?: (v: string) => boolean }[];
export declare const ALLOW_MARKER: string;
export declare const SECRET_NAME: RegExp;
export declare function isPlaceholder(value: unknown): boolean;
export declare function findSecrets(text: string): Hit[];
export declare function findEmails(text: string, allow?: Allow): Hit[];
export declare function looksLikeSecret(value: unknown): boolean;
export declare function redact(text: string, opts?: { allow?: Allow; heuristic?: boolean }): string;
export declare function maskSecrets(text: string): string;
export declare function maskPii(text: string, allow?: Allow): string;
