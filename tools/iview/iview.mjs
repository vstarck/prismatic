#!/usr/bin/env node
// iview: token-efficient viewer for Prismatic integration YAML exports.
// See tools/iview/README.md. Read-only except `extract-code --out`.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative, resolve, sep } from 'node:path';
import { findFlow, findStep, findConfigVar, parsePath, UsageError, walkInput, usersOf as coreUsersOf, varUsages as coreVarUsages } from '../core/model.mjs';
import { load } from '../core/node.mjs';
import { stripControl, lines, renderInput, renderTree, table, truncate, isEmptyInput, conditionsByBranch, DEFAULT_WIDTH } from '../core/render.mjs';
import { check, renderCheck } from '../core/check.mjs';
import { findSecrets, maskSecrets } from '../core/secrets.mjs';
import { parseDocument, visit } from 'yaml';

const HELP = `iview: token-efficient viewer for Prismatic integration YAML

Usage: node tools/iview/iview.mjs <command> <file.yaml> [args] [options]

Start with \`summary\`, narrow with \`tree --flow N\`, then drill into one \`step\`.
Every listing prints line ranges (L120-180) so you can read exact slices of the file.

Commands
  summary                    Overview: flows, config vars, pages, components, check result
  tree [--flow F] [--inputs] Step tree per flow (* trigger, ? branch, @ loop)
  step <S> [--flow F]        One step: action, inputs, dependencies, who uses it
       [--code] [--raw]        --code: include code   --raw: print the original YAML instead
  code <S> [--flow F]        Print a code step's JavaScript, unescaped
  code --var <KEY>           Print a config var's code (e.g. jsonForm data source)
  extract-code --out <DIR>   Write every code block to DIR as .js files, plus index.json
  vars [<KEY>] [--reveal]    Config vars table, or one var's detail with its usages
  pages                      Config wizard pages and their elements
  find <regex> [--limit N]   Search step names, inputs, code, config vars (case-insensitive)
  get <path> [--full]        Original YAML at a path, e.g. flows.2.steps.0.inputs
       [--reveal]              connection inputs and credential-shaped values are masked unless --reveal
  check                      Consistency checks (exit 1 if any error)

Selectors
  F  flow: 1-based index, name, camelCase id, or unique substring
  S  step: camelCase id (as used in references), name, address like 5.Exist.2
     (requires --flow), or unique substring

Options
  --json       Machine-readable output (stable shape, no truncation)
  --width N    Truncate long values in text output to N chars (default ${DEFAULT_WIDTH})
  --all        tree --inputs: include empty inputs as well
  --reveal     Show connection input values and credential-shaped values (masked by default)
  -h, --help   This help

Input notation: "text"  ref:step.results.x  cv:"Config Var"  tpl:"..."  [complex]  op(a, b)  <js N lines>
Exit codes: 0 ok, 1 check found errors, 2 usage or parse error`;

// ---------------------------------------------------------------- args

function parseArgs(argv) {
  const opts = { _: [] };
  const valued = new Set(['flow', 'width', 'limit', 'out', 'var']);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') opts.help = true;
    else if (a.startsWith('--')) {
      const [k, inline] = a.slice(2).split(/=(.*)/s);
      if (valued.has(k)) {
        const v = inline ?? argv[++i];
        if (v === undefined) throw new UsageError(`--${k} needs a value`);
        opts[k] = v;
      } else opts[k] = true;
    } else opts._.push(a);
  }
  opts.width = opts.width ? Number(opts.width) : DEFAULT_WIDTH;
  return opts;
}

// ---------------------------------------------------------------- helpers

const yamlPath = (path) => path.map((p) => (typeof p === 'number' ? `[${p}]` : `.${p}`)).join('').replace(/^\./, '');

function rawSlice(model, range, src) {
  if (!range) return '';
  return (src ? src.split('\n') : model.srcLines).slice(range[0] - 1, range[1]).join('\n');
}

function countBy(items, fn) {
  const m = new Map();
  for (const it of items) {
    const k = fn(it);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

function stepRef(st) {
  return { flow: st.flow.index, addr: st.addr, id: st.refId, name: st.name, lines: st.lines };
}

function usersOf(model, step) {
  return coreUsersOf(step).map((u) => ({ ...stepRef(u.step), via: u.via }));
}

function triggerOf(flow) {
  const t = flow.steps.find((s) => s.isTrigger);
  return t ? `${t.component}/${t.action}` : '-';
}

function maskConnection(cv, reveal) {
  const inputs = {};
  for (const [k, v] of Object.entries(cv.raw.inputs ?? {})) {
    const val = v?.value;
    if (reveal || cv.dataType !== 'connection' || val === '' || val == null) inputs[k] = v;
    else inputs[k] = { ...v, value: `<masked, ${String(val).length} chars>` };
  }
  return inputs;
}

// ---------------------------------------------------------------- commands

function cmdSummary(model, opts) {
  const d = model.data;
  const components = countBy(model.steps, (s) => `${s.component}@${s.version}${s.isPublic === false ? ' (private)' : ''}`);
  const multiVersion = countBy(
    [...new Set(model.steps.map((s) => `${s.component}@${s.version}`))],
    (k) => k.split('@')[0],
  ).filter(([, n]) => n > 1);
  const chk = check(model, checkOpts(model));
  const res = {
    file: model.file,
    lines: model.totalLines,
    name: d.name,
    definitionVersion: d.definitionVersion ?? null,
    endpointType: d.endpointType ?? null,
    category: d.category ?? null,
    description: d.description ?? '',
    flows: model.flows.map((f) => ({
      index: f.index,
      name: f.name,
      id: f.refId,
      steps: f.all.length,
      codeSteps: f.all.filter((s) => s.kind === 'code').length,
      trigger: triggerOf(f),
      isSynchronous: f.raw.isSynchronous ?? null,
      endpointSecurityType: f.raw.endpointSecurityType ?? null,
      lines: f.lines,
    })),
    configVars: { total: model.configVars.length, byType: Object.fromEntries(countBy(model.configVars, (c) => c.dataType)) },
    configPages: model.pages.map((p) => ({ name: p.name, elements: p.elements.length, lines: p.lines })),
    components: components.map(([k, n]) => ({ component: k, steps: n })),
    componentsWithMultipleVersions: multiVersion.map(([k]) => k),
    check: { errors: chk.errors, warnings: chk.warnings },
  };
  if (opts.json) return res;

  const out = [];
  out.push(`${res.name}  (${model.file}, ${res.lines} lines, definitionVersion ${res.definitionVersion})`);
  const meta = [res.category && `category: ${res.category}`, res.endpointType && `endpointType: ${res.endpointType}`].filter(Boolean);
  if (meta.length) out.push(meta.join('  '));
  if (res.description) out.push(`description: ${truncate(res.description, opts.width)}`);
  out.push('', `Flows (${res.flows.length}):`);
  out.push(
    ...table(
      res.flows.map((f) => [`#${f.index}`, f.name, f.steps, f.codeSteps, f.trigger, f.isSynchronous ? 'sync' : '', lines(f.lines)]),
      ['#', 'name', 'steps', 'code', 'trigger', 'sync', 'lines'],
    ).map((l) => `  ${l}`),
  );
  out.push('', `Config vars (${res.configVars.total}): ${Object.entries(res.configVars.byType).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  out.push(`Config pages (${res.configPages.length}): ${res.configPages.map((p) => `${p.name} (${p.elements})`).join(', ')}`);
  out.push(`Components: ${res.components.map((c) => `${c.component} ×${c.steps}`).join(', ')}`);
  if (res.componentsWithMultipleVersions.length) out.push(`  ! multiple versions in use: ${res.componentsWithMultipleVersions.join(', ')}`);
  out.push(`Check: ${chk.errors} error(s), ${chk.warnings} warning(s)${chk.errors + chk.warnings ? '  (run `check`)' : ''}`);
  out.push('', 'Next: tree --flow <N> [--inputs] | step <id> | vars | find <regex>');
  return out.join('\n');
}

function cmdTree(model, opts) {
  const flows = opts.flow ? [findFlow(model, opts.flow)] : model.flows;
  if (opts.json) {
    const ser = (steps) =>
      steps.map((s) => ({
        ...stepRef(s),
        kind: s.kind,
        component: s.component,
        version: s.version,
        action: s.action,
        ...(s.branches && { branches: s.branches.map((b) => ({ name: b.name, lines: b.lines, steps: ser(b.steps) })) }),
        ...(s.loopSteps && { steps: ser(s.loopSteps) }),
        ...(opts.inputs && {
          inputs: Object.fromEntries(Object.entries(s.inputs).filter(([k, v]) => opts.all || !isEmptyInput(v)).map(([k, v]) => [k, k === 'code' && s.code != null ? `<js ${s.code.split('\n').length} lines>` : v])),
        }),
      }));
    return flows.map((f) => ({ index: f.index, name: f.name, id: f.refId, lines: f.lines, steps: ser(f.steps) }));
  }
  const out = [];
  for (const f of flows) {
    out.push(`Flow #${f.index} "${f.name}"  ${f.all.length} steps  ${lines(f.lines)}`);
    out.push(...renderTree(f.steps, opts, '  '));
    out.push('');
  }
  return out.join('\n').trimEnd();
}

function cmdStep(model, opts) {
  const sel = opts._[2];
  if (!sel) throw new UsageError('step needs a step selector, e.g. `step getInvoice --flow 1`');
  const st = findStep(model, sel, opts.flow);
  if (opts.raw) {
    const raw = rawSlice(model, st.lines, opts.reveal ? undefined : maskedSource(model));
    return opts.json ? { ...stepRef(st), yaml: raw } : `# ${st.refId}  ${yamlPath(st.path)}  ${lines(st.lines)}\n${raw}`;
  }
  const users = usersOf(model, st);
  const container = [];
  for (let p = st.parent, b = st.branch; p; b = p.branch, p = p.parent) container.unshift(b ? `${p.refId}[${b}]` : `${p.refId}(loop)`);

  if (opts.json) {
    return {
      ...stepRef(st),
      flowName: st.flow.name,
      path: yamlPath(st.path),
      kind: st.kind,
      component: st.component,
      version: st.version,
      isPublic: st.isPublic,
      action: st.action,
      description: st.description,
      container,
      errorConfig: st.errorConfig,
      inputs: st.inputs,
      branches: st.branches?.map((b) => ({ name: b.name, lines: b.lines, steps: b.steps.map(stepRef) })) ?? null,
      loopSteps: st.loopSteps?.map(stepRef) ?? null,
      uses: { steps: st.stepRefs, configVars: st.varRefs, flows: st.flowCalls },
      usedBy: users,
    };
  }

  const out = [];
  out.push(`Step ${st.refId}  "${st.name}"  ${lines(st.lines)}`);
  out.push(`flow #${st.flow.index} "${st.flow.name}"  addr ${st.addr}  path ${yamlPath(st.path)}`);
  if (container.length) out.push(`inside: ${container.join(' > ')}`);
  out.push(`action: ${st.component}/${st.action} @${st.version}${st.isPublic === false ? ' (private component)' : ''}  kind: ${st.kind}`);
  if (st.description) out.push(`description: ${truncate(st.description, opts.width)}`);
  if (st.errorConfig) {
    const ec = Object.entries(st.errorConfig).filter(([, v]) => v != null).map(([k, v]) => `${k}=${v}`);
    out.push(`errorConfig: ${ec.join(' ')}`);
  }
  const inputs = Object.entries(st.inputs).filter(([k]) => !(k === 'code' && st.code != null) && !(st.kind === 'branch' && k === 'conditions'));
  const shown = inputs.filter(([, v]) => !isEmptyInput(v));
  if (inputs.length) {
    out.push(`inputs (${shown.length} set${inputs.length > shown.length ? `, ${inputs.length - shown.length} empty hidden` : ''}):`);
    for (const [k, v] of shown) out.push(`  ${k} = ${renderInput(v, opts.width)}`);
  }
  if (st.branches) {
    const conds = conditionsByBranch(st);
    out.push('branches:');
    for (const b of st.branches) {
      out.push(`  [${b.name}] ${b.steps.length} step(s)  ${lines(b.lines)}${conds[b.name] ? `\n    when ${conds[b.name]}` : ''}`);
    }
  }
  if (st.loopSteps) out.push(`loop body: ${st.loopSteps.length} step(s): ${st.loopSteps.map((s) => s.refId).join(', ')}`);
  if (st.code != null) {
    if (opts.code) out.push('code:', st.code);
    else out.push(`code: <js ${st.code.split('\n').length} lines>  (add --code, or run \`code ${st.refId} --flow ${st.flow.index}\`)`);
  }
  const groupVia = (refs, key) => {
    const m = new Map();
    for (const r of refs) m.set(r[key], [...new Set([...(m.get(r[key]) ?? []), r.via])]);
    return [...m.entries()].map(([k, v]) => `${k} (${v.join(', ')})`);
  };
  if (st.stepRefs.length) out.push(`uses steps: ${groupVia(st.stepRefs, 'id').join(', ')}`);
  if (st.varRefs.length) out.push(`uses config vars: ${groupVia(st.varRefs, 'key').join(', ')}`);
  if (st.flowCalls.length) out.push(`invokes flows: ${st.flowCalls.join(', ')}`);
  out.push(`used by: ${users.length ? users.map((u) => `${u.id} (${u.via.join(', ')})`).join(', ') : '-'}`);
  return out.join('\n');
}

function cmdCode(model, opts) {
  if (opts.var) {
    const cv = findConfigVar(model, opts.var);
    if (cv.code == null) throw new UsageError(`Config var "${cv.key}" has no code input.`);
    return opts.json
      ? { configVar: cv.key, path: `${yamlPath(cv.path)}.inputs.code`, lines: cv.lines, code: cv.code }
      : `// config var "${cv.key}"  ${yamlPath(cv.path)}.inputs.code  ${lines(cv.lines)}\n${cv.code}`;
  }
  const sel = opts._[2];
  if (!sel) throw new UsageError('code needs a step selector or --var <KEY>');
  const st = findStep(model, sel, opts.flow);
  if (st.code == null) throw new UsageError(`Step "${st.refId}" is not a code step (${st.component}/${st.action}).`);
  return opts.json
    ? { ...stepRef(st), path: `${yamlPath(st.path)}.inputs.code`, code: st.code }
    : `// ${st.refId}  flow #${st.flow.index} "${st.flow.name}"  ${yamlPath(st.path)}.inputs.code  ${lines(st.lines)}\n${st.code}`;
}

function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'unnamed';
}

function cmdExtractCode(model, opts) {
  if (!opts.out) throw new UsageError('extract-code needs --out <DIR>');
  const index = [];
  const write = (relPath, header, code, meta) => {
    const full = join(opts.out, relPath);
    mkdirSync(join(full, '..'), { recursive: true });
    writeFileSync(full, `${header}\n${code.endsWith('\n') ? code : `${code}\n`}`);
    index.push({ file: relPath, ...meta });
  };
  for (const f of model.flows) {
    const dir = `flows/${String(f.index).padStart(2, '0')}-${slug(f.name)}`;
    for (const st of f.all) {
      if (st.code == null) continue;
      const rel = `${dir}/${st.addr.replace(/\./g, '_')}-${st.refId}.js`;
      const path = `${yamlPath(st.path)}.inputs.code`;
      write(rel, `// GENERATED by iview extract-code from ${model.file} (${path}, ${lines(st.lines)}). Read-only copy; edit the YAML.`, st.code, {
        kind: 'step',
        flow: f.index,
        step: st.refId,
        path,
        lines: st.lines,
      });
    }
  }
  for (const cv of model.configVars) {
    if (cv.code == null) continue;
    const rel = `config-vars/${slug(cv.key)}.js`;
    const path = `${yamlPath(cv.path)}.inputs.code`;
    write(rel, `// GENERATED by iview extract-code from ${model.file} (${path}, ${lines(cv.lines)}). Read-only copy; edit the YAML.`, cv.code, {
      kind: 'configVar',
      configVar: cv.key,
      path,
      lines: cv.lines,
    });
  }
  writeFileSync(join(opts.out, 'index.json'), `${JSON.stringify({ source: model.file, files: index }, null, 2)}\n`);
  const res = { out: opts.out, files: index.length, index: join(opts.out, 'index.json') };
  return opts.json ? res : `Wrote ${res.files} code file(s) to ${res.out} (index: ${relative(process.cwd(), res.index)})`;
}

function varUsages(model, cv) {
  const u = coreVarUsages(model, cv);
  return {
    steps: u.steps.map((x) => ({ ...stepRef(x.step), via: x.via })),
    configVars: u.configVars.map((x) => ({ key: x.configVar.key, via: x.via })),
    pages: u.pages,
  };
}

function cmdVars(model, opts) {
  const key = opts._[2];
  if (!key) {
    const rows = model.configVars.map((cv) => {
      const u = varUsages(model, cv);
      const dv = cv.raw.defaultValue;
      return {
        key: cv.key,
        dataType: cv.dataType,
        orgOnly: cv.orgOnly,
        default: dv === '' || dv == null ? null : `${String(dv).length} chars`,
        pages: cv.pages,
        usedBySteps: u.steps.length,
        usedByVars: u.configVars.length,
        lines: cv.lines,
      };
    });
    if (opts.json) return rows;
    return table(
      rows.map((r) => [r.key, r.dataType, r.orgOnly ? 'org' : '', r.default ?? '-', r.usedBySteps + r.usedByVars, r.pages.join(', ') || '-', lines(r.lines)]),
      ['key', 'type', 'orgOnly', 'default', 'uses', 'page', 'lines'],
    ).join('\n');
  }
  const cv = findConfigVar(model, key);
  const raw = cv.raw;
  const usage = varUsages(model, cv);
  const inputs = maskConnection(cv, opts.reveal);
  if (opts.json) {
    const { inputs: _i, ...rest } = raw;
    return { ...rest, inputs, path: yamlPath(cv.path), lines: cv.lines, usage };
  }
  const out = [`Config var "${cv.key}"  ${lines(cv.lines)}  path ${yamlPath(cv.path)}`];
  const skip = new Set(['key', 'inputs', 'meta']);
  for (const [k, v] of Object.entries(raw)) {
    if (skip.has(k) || v == null || v === '') continue;
    if (k === 'defaultValue' && typeof v === 'string') out.push(`defaultValue: ${truncate(JSON.stringify(v), opts.width)}`);
    else if (typeof v === 'object') out.push(`${k}: ${truncate(JSON.stringify(v), opts.width)}`);
    else out.push(`${k}: ${v}`);
  }
  if (raw.meta) out.push(`meta: ${Object.entries(raw.meta).map(([k, v]) => `${k}=${v}`).join(' ')}`);
  const inEntries = Object.entries(inputs);
  if (inEntries.length) {
    out.push('inputs:');
    for (const [k, v] of inEntries) {
      out.push(`  ${k} = ${k === 'code' && cv.code != null ? `<js ${cv.code.split('\n').length} lines>  (code --var "${cv.key}")` : renderInput(v, opts.width)}`);
    }
  }
  out.push(`pages: ${usage.pages.join(', ') || '-'}`);
  out.push(`used by steps: ${usage.steps.length ? usage.steps.map((s) => `#${s.flow} ${s.id} (${s.via.join(', ')})`).join(', ') : '-'}`);
  if (usage.configVars.length) out.push(`used by config vars: ${usage.configVars.map((v) => `"${v.key}" (${v.via.join(', ')})`).join(', ')}`);
  return out.join('\n');
}

function cmdPages(model, opts) {
  if (opts.json) return model.pages.map(({ path, ...p }) => p);
  const out = [];
  for (const p of model.pages) {
    out.push(`${p.index}. ${p.name}${p.userLevelConfigured ? '  (user-level)' : ''}  ${lines(p.lines)}`);
    for (const el of p.elements) {
      if (el.type === 'configVar') {
        const cv = model.configVars.find((c) => c.key === el.value);
        out.push(`   - ${el.value}${cv ? `  [${cv.dataType}${cv.orgOnly ? ', org' : ''}]` : '  [UNDECLARED]'}`);
      } else {
        const v = typeof el.value === 'string' ? el.value.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : JSON.stringify(el.value);
        out.push(`   - (${el.type}) ${truncate(v, opts.width - 10)}`);
      }
    }
  }
  return out.join('\n');
}

function cmdFind(model, opts) {
  const pattern = opts._[2];
  if (!pattern) throw new UsageError('find needs a regex, e.g. `find "customer.?id"`');
  let re;
  try {
    re = new RegExp(pattern, 'i');
  } catch (e) {
    throw new UsageError(`Invalid regex: ${e.message}`);
  }
  const limit = opts.limit ? Number(opts.limit) : 50;
  const hits = [];
  const snippet = (text) => {
    const m = text.match(re);
    const i = m ? m.index : 0;
    const start = Math.max(0, i - 30);
    return truncate(`${start > 0 ? '…' : ''}${text.slice(start).trim()}`, opts.width);
  };
  const push = (h) => hits.push(h);

  for (const st of model.steps) {
    const where = { flow: st.flow.index, addr: st.addr, step: st.refId, lines: st.lines };
    if (re.test(st.name) || re.test(st.refId)) push({ ...where, field: 'name', text: st.name });
    for (const [k, v] of Object.entries(st.inputs)) {
      if (k === 'code' && st.code != null) continue;
      const leaves = [];
      walkInput(v, (leaf) => {
        if (leaf.value != null && typeof leaf.value !== 'object') leaves.push(String(leaf.value));
      });
      const text = leaves.join(' | ');
      if (re.test(text)) push({ ...where, field: `input:${k}`, text: snippet(text) });
    }
    if (st.code != null) {
      st.code.split('\n').forEach((line, i) => {
        if (re.test(line)) push({ ...where, field: `code:${i + 1}`, text: snippet(line) });
      });
    }
  }
  for (const cv of model.configVars) {
    const where = { configVar: cv.key, lines: cv.lines };
    if (re.test(cv.key)) push({ ...where, field: 'key', text: cv.key });
    for (const k of ['description', 'defaultValue']) {
      const v = cv.raw[k];
      if (typeof v === 'string' && re.test(v)) push({ ...where, field: k, text: snippet(v) });
    }
    if (cv.code != null) {
      cv.code.split('\n').forEach((line, i) => {
        if (re.test(line)) push({ ...where, field: `code:${i + 1}`, text: snippet(line) });
      });
    }
  }
  const shown = hits.slice(0, limit);
  if (opts.json) return { total: hits.length, shown: shown.length, hits: shown };
  if (!hits.length) return `No matches for /${pattern}/i`;
  const out = shown.map((h) =>
    h.step != null ? `#${h.flow} ${h.addr} ${h.step}  ${h.field}  ${lines(h.lines)}: ${h.text}` : `var "${h.configVar}"  ${h.field}  ${lines(h.lines)}: ${h.text}`,
  );
  if (hits.length > shown.length) out.push(`… ${hits.length - shown.length} more (use --limit)`);
  return out.join('\n');
}

/**
 * The export source with connection input values and credential-shaped scalars replaced by
 * `'<masked, N chars>'`. Line count is preserved, so line ranges from the model stay valid.
 */
export function maskedSource(model) {
  const spans = new Map(); // start offset -> [start, end, length]
  const add = (node) => {
    if (node?.range && typeof node.value === 'string' && node.value !== '') spans.set(node.range[0], [node.range[0], node.range[1], node.value.length]);
  };
  for (const cv of model.configVars) {
    if (cv.dataType !== 'connection') continue;
    for (const k of Object.keys(cv.raw.inputs ?? {})) add(model.doc.getIn([...cv.path, 'inputs', k, 'value'], true));
  }
  visit(model.doc, {
    Scalar(_, node) {
      if (typeof node.value === 'string' && findSecrets(node.value).length) add(node);
    },
  });
  let src = model.src;
  for (const [a, b, n] of [...spans.values()].sort((x, y) => y[0] - x[0])) {
    const newlines = (src.slice(a, b).match(/\n/g) ?? []).length;
    src = `${src.slice(0, a)}'<masked, ${n} chars>'${'\n'.repeat(newlines)}${src.slice(b)}`;
  }
  return src;
}

function cmdGet(model, opts) {
  const p = opts._[2];
  if (p == null) throw new UsageError('get needs a path, e.g. `get flows.0.steps.2.inputs`');
  const path = parsePath(p);
  if (!model.doc.hasIn(path)) throw new UsageError(`Nothing at path "${p}".`);
  const range = path.length ? model.linesOf(path) : [1, model.totalLines];
  const src = opts.reveal ? model.src : maskedSource(model);
  if (opts.json) {
    const doc = opts.reveal ? model.doc : parseDocument(src);
    const node = doc.getIn(path);
    return { path: yamlPath(path), lines: range, value: node?.toJSON?.() ?? node };
  }
  const MAX = 300;
  const text = src.split('\n').slice(range[0] - 1, range[1]).join('\n');
  const n = range[1] - range[0] + 1;
  if (n > MAX && !opts.full) {
    return `# ${yamlPath(path)}  ${lines(range)}  (showing first ${MAX} of ${n} lines; --full for all)\n${text.split('\n').slice(0, MAX).join('\n')}`;
  }
  return `# ${yamlPath(path)}  ${lines(range)}\n${text}`;
}

// Evidence from real exports (generated by `npm run cards`). Optional: without it, the evidence rules are skipped.
const REPO = fileURLToPath(new URL('../..', import.meta.url));
let observedCache;
let allowCache;
function checkOpts(model) {
  if (observedCache === undefined) {
    const p = join(REPO, 'docs', 'prismatic', 'components', '_observed.json');
    observedCache = existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null;
  }
  if (allowCache === undefined) {
    const p = join(REPO, 'tools', 'secrets', 'allow.json');
    allowCache = existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {};
  }
  return { observed: observedCache, allow: allowCache, file: relative(REPO, resolve(model.file)).split(sep).join('/') };
}

function cmdCheck(model, opts) {
  const res = check(model, checkOpts(model));
  opts.exitCode = res.errors ? 1 : 0;
  return opts.json ? res : renderCheck(res);
}

const COMMANDS = {
  summary: cmdSummary,
  tree: cmdTree,
  step: cmdStep,
  code: cmdCode,
  'extract-code': cmdExtractCode,
  vars: cmdVars,
  pages: cmdPages,
  find: cmdFind,
  get: cmdGet,
  check: cmdCheck,
};

// ---------------------------------------------------------------- main

export function run(argv) {
  const opts = parseArgs(argv);
  if (opts.help || !opts._.length) return { text: HELP, code: 0 };
  // Accept the YAML file anywhere among the positionals: `step foo file.yaml` == `step file.yaml foo`.
  const fileIdx = opts._.findIndex((a) => /\.ya?ml$/i.test(a));
  if (fileIdx === -1) throw new UsageError('Missing YAML file argument (must end in .yaml or .yml). Run with --help.');
  const [file] = opts._.splice(fileIdx, 1);
  if (!opts._.length || !COMMANDS[opts._[0]]) {
    if (opts._.length && !COMMANDS[opts._[0]]) throw new UsageError(`Unknown command "${opts._[0]}". Run with --help.`);
    opts._.unshift('summary');
  }
  opts._.splice(1, 0, file); // normalized: [cmd, file, ...args]
  const cmd = opts._[0];
  const model = load(file);
  const out = COMMANDS[cmd](model, opts);
  // Text output may contain names and code from the export: strip terminal control sequences
  // (e.g. OSC 52 clipboard writes). JSON output escapes them already.
  // Credential-shaped values (keys, tokens, PEM blocks) are masked in every command unless --reveal,
  // so agents don't copy secrets into their context or logs.
  let text = typeof out === 'string' ? stripControl(out) : JSON.stringify(out, null, 2);
  if (!opts.reveal) text = maskSecrets(text);
  return { text, code: opts.exitCode ?? 0 };
}

const isMain = import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('iview.mjs');
if (isMain) {
  try {
    const { text, code } = run(process.argv.slice(2));
    process.stdout.write(`${text}\n`);
    process.exitCode = code;
  } catch (e) {
    process.stderr.write(`iview: ${e instanceof UsageError ? e.message : e.stack ?? e}\n`);
    process.exitCode = 2;
  }
}
