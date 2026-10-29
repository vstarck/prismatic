import { useState, type ReactNode } from 'react';

// Minimal JS highlighter (no dependency). Step and config var references are clickable.
const TOKEN = new RegExp(
  [
    String.raw`(?<comment>\/\/.*|\/\*[\s\S]*?\*\/)`,
    String.raw`(?<cv>(?<![\w$.])configVars\s*(?:\??\.\s*[A-Za-z_$][\w$]*|\[\s*(['"\x60])[^'"\x60]+\3\s*\]))`,
    String.raw`(?<sr>(?<![\w$.])stepResults\s*(?:\??\.\s*[A-Za-z_$][\w$]*|\[\s*(['"\x60])[^'"\x60]+\5\s*\]))`,
    String.raw`(?<str>'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|\x60(?:[^\x60\\]|\\.)*\x60)`,
    String.raw`(?<kw>\b(?:const|let|var|function|return|async|await|if|else|for|of|in|while|try|catch|finally|throw|new|typeof|instanceof|module|exports|require|null|undefined|true|false)\b)`,
    String.raw`(?<num>\b\d+(?:\.\d+)?\b)`,
  ].join('|'),
  'g',
);

const refName = (s: string) => s.replace(/^\w+\s*(?:\??\.\s*|\[\s*['"`])/, '').replace(/['"`]\s*\]$/, '');

function highlight(line: string, onStep: (id: string) => void, onVar: (key: string) => void): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of line.matchAll(TOKEN)) {
    const i = m.index ?? 0;
    if (i > last) out.push(line.slice(last, i));
    const g = m.groups ?? {};
    const text = m[0];
    if (g.comment) out.push(<span key={i} className="tok-comment">{text}</span>);
    else if (g.cv) {
      const key = refName(text);
      out.push(<button key={i} type="button" className="tok-ref tok-cv" onClick={() => onVar(key)} title={`Config var "${key}"`}>{text}</button>);
    } else if (g.sr) {
      const id = refName(text);
      out.push(<button key={i} type="button" className="tok-ref" onClick={() => onStep(id)} title={`Go to step ${id}`}>{text}</button>);
    } else if (g.str) out.push(<span key={i} className="tok-str">{text}</span>);
    else if (g.kw) out.push(<span key={i} className="tok-kw">{text}</span>);
    else if (g.num) out.push(<span key={i} className="tok-num">{text}</span>);
    last = i + text.length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}

const COLLAPSE_AT = 40;

export function CodeBlock({ code, onStep, onVar }: { code: string; onStep: (id: string) => void; onVar: (key: string) => void }) {
  const [expanded, setExpanded] = useState(false);
  const lines = code.split('\n');
  const shown = expanded || lines.length <= COLLAPSE_AT ? lines : lines.slice(0, COLLAPSE_AT);
  return (
    <div className="code">
      <pre>
        {shown.map((l, i) => (
          <div className="code-line" key={i}>
            <span className="code-ln">{i + 1}</span>
            <span className="code-src">{highlight(l, onStep, onVar)}</span>
          </div>
        ))}
      </pre>
      {lines.length > COLLAPSE_AT && (
        <button type="button" className="link" onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Collapse' : `Show all ${lines.length} lines`}
        </button>
      )}
    </div>
  );
}
