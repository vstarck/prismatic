// Deep links: #file=examples/x.yaml&flow=2&step=getInvoice  (or &var=Config%20Key)

export interface HashState {
  file?: string;
  flow?: number;
  step?: string;
  var?: string;
}

export function readHash(): HashState {
  const p = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const flow = Number(p.get('flow'));
  return {
    file: p.get('file') ?? undefined,
    flow: Number.isInteger(flow) && flow > 0 ? flow : undefined,
    step: p.get('step') ?? undefined,
    var: p.get('var') ?? undefined,
  };
}

export function writeHash(s: HashState) {
  const p = new URLSearchParams();
  if (s.file) p.set('file', s.file);
  if (s.flow) p.set('flow', String(s.flow));
  if (s.step) p.set('step', s.step);
  if (s.var) p.set('var', s.var);
  const next = `#${p.toString()}`;
  if (next !== window.location.hash) history.replaceState(null, '', next);
}
