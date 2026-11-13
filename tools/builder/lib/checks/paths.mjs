// Icon paths come from the (untrusted) definition: normalise them and keep them inside dist/.
import { isAbsolute, posix, win32 } from 'node:path';

/** @returns {string|null} normalised dist-relative POSIX path, or null if absolute or escaping dist/ */
export function distRelative(p) {
  if (typeof p !== 'string' || !p || isAbsolute(p) || win32.isAbsolute(p)) return null;
  const n = posix.normalize(p.split('\\').join('/'));
  return n === '.' || n === '..' || n.startsWith('../') || n.startsWith('/') ? null : n;
}
