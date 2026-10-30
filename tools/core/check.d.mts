export declare function check(model: unknown, opts?: { observed?: unknown; file?: string; allow?: { emails?: string[]; emailDomains?: string[] } }): unknown;
export declare function renderCheck(res: unknown): string;
export declare function looksLikeSecret(v: string): boolean;
export declare function isSafeKey(k: unknown): boolean;
