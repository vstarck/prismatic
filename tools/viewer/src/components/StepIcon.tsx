import type { Step } from '../types';

// Prismatic shows connector logos; we only have component keys, so use a glyph per kind
// and a stable color per component.

const KNOWN: Record<string, { glyph: string; color: string }> = {
  code: { glyph: '</>', color: 'var(--icon-code)' },
  branch: { glyph: '⑂', color: '#6366f1' },
  loop: { glyph: '↻', color: '#0891b2' },
  'cross-flow': { glyph: '⇄', color: '#6366f1' },
  'stop-execution': { glyph: '■', color: '#6366f1' },
  'webhook-triggers': { glyph: 'ϟ', color: '#14b8a6' },
  'persist-data': { glyph: '⛁', color: '#7c3aed' },
  http: { glyph: 'HTTP', color: '#0f766e' },
  sleep: { glyph: 'z', color: '#64748b' },
};

function hue(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

export function iconFor(step: Pick<Step, 'component' | 'isTrigger'>) {
  const key = step.component ?? '?';
  const known = KNOWN[key];
  if (known) return known;
  const initials = key
    .split(/[-_]/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase())
    .join('')
    .slice(0, 2);
  return { glyph: initials || '?', color: `hsl(${hue(key)} 55% 42%)` };
}

export function StepIcon({ step, size = 34 }: { step: Pick<Step, 'component' | 'isTrigger'>; size?: number }) {
  const { glyph, color } = iconFor(step);
  return (
    <span
      className="step-icon"
      style={{ background: color, width: size, height: size, fontSize: glyph.length > 2 ? size * 0.28 : size * 0.42 }}
      aria-hidden
    >
      {glyph}
    </span>
  );
}
