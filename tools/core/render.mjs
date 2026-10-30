// Compact, token-friendly renderings of Prismatic inputs and steps.
//
// Input notation (documented in tools/iview/README.md):
//   "text"           literal value            ref:step.results.x   reference to a step result
//   cv:"Key"         config variable          tpl:"..."            template string
//   [a, b]           complex list             op(a, b)             branch/condition expression
//   <js N lines>     code (use `code` to read it)

import { isCodeString } from './model.mjs';

export const DEFAULT_WIDTH = 100;

export function lines(range) {
  if (!range) return 'L?';
  return range[0] === range[1] ? `L${range[0]}` : `L${range[0]}-${range[1]}`;
}

export function truncate(s, width = DEFAULT_WIDTH) {
  if (s.length <= width) return s;
  return `${s.slice(0, Math.max(0, width - 1))}…`;
}

export function isEmptyInput(input) {
  if (input == null) return true;
  if (typeof input !== 'object') return input === '';
  if (input.type === 'value' || input.type === 'configVar' || input.type === 'reference') return input.value === '' || input.value == null;
  if (input.type === 'complex') return Array.isArray(input.value) && input.value.length === 0;
  return false;
}

export function renderScalar(value, width) {
  if (value == null) return 'null';
  if (typeof value !== 'string') return JSON.stringify(value);
  if (isCodeString(value)) return `<js ${value.split('\n').length} lines>`;
  if (value.includes('\n')) return `<text ${value.split('\n').length} lines, ${value.length} chars>`;
  const q = JSON.stringify(value);
  return q.length > width ? `${truncate(q, width)} (${value.length} chars)` : q;
}

export function renderInput(input, width = DEFAULT_WIDTH) {
  if (input == null) return 'null';
  if (Array.isArray(input)) return renderExpr(input, width);
  if (typeof input !== 'object') return renderScalar(input, width);
  switch (input.type) {
    case 'value':
      return renderScalar(input.value, width);
    case 'reference':
      return `ref:${input.value}`;
    case 'configVar':
      return `cv:${JSON.stringify(input.value)}`;
    case 'template':
      return `tpl:${renderScalar(input.value, width)}`;
    case 'complex':
      return renderComplex(input.value, width);
    default:
      return `${input.type ?? '?'}:${typeof input.value === 'object' ? JSON.stringify(input.value) : renderScalar(input.value, width)}`;
  }
}

function renderName(name, width) {
  if (name == null || name === '') return '';
  if (typeof name === 'object' && name.type === 'value' && typeof name.value === 'string' && !name.value.includes('\n')) return name.value;
  if (typeof name === 'object') return renderInput(name, width);
  return String(name);
}

function renderComplex(value, width) {
  if (!Array.isArray(value)) return typeof value === 'object' ? JSON.stringify(value) : renderScalar(value, width);
  if (value.length && typeof value[0] === 'string') return renderExpr(value, width);
  const items = value.map((item) => {
    if (item && typeof item === 'object' && !Array.isArray(item) && 'type' in item) {
      const n = renderName(item.name, width);
      return n ? `${n}: ${renderInput(item, width)}` : renderInput(item, width);
    }
    return renderExpr(item, width);
  });
  return `[${items.join(', ')}]`;
}

function renderExpr(x, width) {
  if (Array.isArray(x)) {
    if (x.length && typeof x[0] === 'string') {
      return `${x[0]}(${x.slice(1).map((a) => renderExpr(a, width)).join(', ')})`;
    }
    return `[${x.map((a) => renderExpr(a, width)).join(', ')}]`;
  }
  if (x && typeof x === 'object') {
    if ('type' in x) return renderInput(x, width);
    return JSON.stringify(x);
  }
  return renderScalar(x, width);
}

export function stepLabel(step) {
  const what = step.component ? `${step.component}/${step.action}` : '?';
  const extra = [];
  if (step.isPublic === false) extra.push('private');
  if (step.code != null) extra.push(`<js ${step.code.split('\n').length} lines>`);
  if (step.errorConfig?.errorHandlerType && step.errorConfig.errorHandlerType !== 'fail') {
    extra.push(`onError:${step.errorConfig.errorHandlerType}`);
  }
  if (step.flowCalls?.length) extra.push(`→ flow "${step.flowCalls.join('", "')}"`);
  return `${what}${extra.length ? `  ${extra.join(' ')}` : ''}`;
}

const KIND_MARK = { trigger: '*', branch: '?', loop: '@' };

/** Text tree of steps. Returns an array of lines. */
export function renderTree(steps, opts, indent = '') {
  const out = [];
  for (const st of steps) {
    const mark = KIND_MARK[st.kind] ?? ' ';
    out.push(`${indent}${mark}${st.addr.padEnd(4)} ${st.refId}  ${stepLabel(st)}  ${lines(st.lines)}`);
    if (opts.inputs) {
      for (const [name, input] of Object.entries(st.inputs)) {
        if (name === 'code' && st.code != null) continue;
        if (st.kind === 'branch' && name === 'conditions') continue;
        if (!opts.all && isEmptyInput(input)) continue;
        out.push(`${indent}       ${name} = ${renderInput(input, opts.width)}`);
      }
    }
    if (st.branches) {
      const conds = conditionsByBranch(st);
      for (const b of st.branches) {
        const cond = conds[b.name];
        out.push(`${indent}     ├ [${b.name}]${cond ? ` when ${truncate(cond, opts.width)}` : ''}  ${lines(b.lines)}`);
        out.push(...renderTree(b.steps, opts, `${indent}     │ `));
      }
    }
    if (st.loopSteps) {
      out.push(...renderTree(st.loopSteps, opts, `${indent}     │ `));
    }
  }
  return out;
}

/** Branch name -> rendered condition, for branchOnExpression steps. */
export function conditionsByBranch(step) {
  const res = {};
  const conds = step.inputs?.conditions;
  if (conds?.type === 'complex' && Array.isArray(conds.value)) {
    for (const c of conds.value) {
      if (c && typeof c === 'object' && c.name) res[c.name] = renderExpr(c.value, 1000);
    }
  }
  // branchOnValue-style steps: show the switched value once, branches are the cases.
  return res;
}

export function table(rows, headers) {
  const all = headers ? [headers, ...rows] : rows;
  const widths = [];
  for (const r of all) r.forEach((c, i) => (widths[i] = Math.max(widths[i] ?? 0, String(c).length)));
  return all.map((r) => r.map((c, i) => (i === r.length - 1 ? String(c) : String(c).padEnd(widths[i]))).join('  ').trimEnd());
}

/** Remove terminal control characters (keeps \t and \n). Use on any text printed to a terminal. */
export function stripControl(text) {
  return String(text).replace(/[\x00-\x08\x0b-\x1f\x7f\x9b]/g, (c) => (c === '\x1b' ? '\\e' : ''));
}
