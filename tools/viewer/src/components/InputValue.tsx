import type { ReactNode } from 'react';
import { renderInput } from '../core';

// Renders an input with the shared core notation, turning ref:/cv: tokens into clickable chips.
const TOKENS = /(ref:[A-Za-z_$][\w$]*(?:\.[\w$-]+|\[\d+\])*|cv:"(?:[^"\\]|\\.)*")/g;

export function InputValue({ input, onStep, onVar }: { input: unknown; onStep: (id: string) => void; onVar: (key: string) => void }) {
  return <RenderedValue text={renderInput(input, 400)} onStep={onStep} onVar={onVar} />;
}

/** Already-rendered core notation (e.g. a branch condition) with clickable refs/config vars. */
export function RenderedValue({ text, onStep, onVar }: { text: string; onStep: (id: string) => void; onVar: (key: string) => void }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKENS)) {
    const i = m.index ?? 0;
    if (i > last) parts.push(text.slice(last, i));
    const tok = m[0];
    if (tok.startsWith('ref:')) {
      const expr = tok.slice(4);
      const id = expr.split('.')[0]!;
      parts.push(
        <button key={i} type="button" className="chip chip-ref" onClick={() => onStep(id)} title={`Go to step ${id}`}>
          {expr}
        </button>,
      );
    } else {
      const key = JSON.parse(tok.slice(3)) as string;
      parts.push(
        <button key={i} type="button" className="chip chip-cv" onClick={() => onVar(key)} title={`Config var "${key}"`}>
          ⚙ {key}
        </button>,
      );
    }
    last = i + tok.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <span className="input-value">{parts}</span>;
}
