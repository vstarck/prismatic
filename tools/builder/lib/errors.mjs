// Usage and configuration errors. Exit code 2 by default (tools/README.md convention).
export class BuilderError extends Error {
  /** @param {string} message @param {number} [code] */
  constructor(message, code = 2) {
    super(message);
    this.name = 'BuilderError';
    this.code = code;
  }
}
