import { useState, type ReactNode } from 'react';
import type { ConfigVar, Flow, Issue, Model, Note, Step } from '../types';
import { conditionsByBranch, containerChain, dependenciesOf, isEmptyInput, linesLabel, usersOf, varUsages, yamlPath } from '../core';
import { CodeBlock } from './CodeBlock';
import { InputValue, RenderedValue } from './InputValue';
import { NoteItem, NotesPanel, type NotesActions } from './Notes';
import { StepIcon } from './StepIcon';

export interface InspectorNav {
  selectStep: (step: Step) => void;
  /** Resolve a step id within a flow and select it. */
  selectStepId: (flow: Flow, id: string) => void;
  selectVar: (key: string) => void;
  clear: () => void;
  openInEditor: (line: number) => void;
  copy: (text: string, label: string) => void;
}

function Section({ title, count, children, defaultOpen = true }: { title: string; count?: number; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="section">
      <button type="button" className="section-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="caret">{open ? '▾' : '▸'}</span>
        {title}
        {count !== undefined && <span className="count">{count}</span>}
      </button>
      {open && <div className="section-body">{children}</div>}
    </section>
  );
}

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="facts">
      {rows.map(([k, v]) => (
        <div key={k} className="fact">
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function IssueList({ issues, onPick }: { issues: Issue[]; onPick?: (i: Issue) => void }) {
  if (!issues.length) return <p className="muted">No issues.</p>;
  return (
    <ul className="issues">
      {issues.map((i, n) => (
        <li key={n} className={`issue issue-${i.level}`}>
          <span className="issue-code">{i.code}</span>
          {onPick ? (
            <button type="button" className="link" onClick={() => onPick(i)}>{i.where}</button>
          ) : (
            <span className="muted">{i.where}</span>
          )}
          <div>{i.message}</div>
        </li>
      ))}
    </ul>
  );
}

const StepLink = ({ step, nav, extra }: { step: Step; nav: InspectorNav; extra?: string }) => (
  <button type="button" className="chip chip-ref" onClick={() => nav.selectStep(step)} title={`${step.name} (${step.addr})`}>
    {step.refId}
    {extra && <span className="chip-extra">{extra}</span>}
  </button>
);

// ---------------------------------------------------------------- step

export function StepInspector({
  model,
  step,
  issues,
  notes,
  notesActions,
  me,
  file,
  nav,
}: {
  model: Model;
  step: Step;
  issues: Issue[];
  notes: Note[];
  notesActions: NotesActions;
  me: string;
  file: string;
  nav: InspectorNav;
}) {
  const [showEmpty, setShowEmpty] = useState(false);
  const deps = dependenciesOf(step);
  const users = usersOf(step);
  const chain = containerChain(step);
  const entries = Object.entries(step.inputs).filter(([k]) => !(k === 'code' && step.code != null) && !(step.kind === 'branch' && k === 'conditions'));
  const empty = entries.filter(([, v]) => isEmptyInput(v));
  const shown = showEmpty ? entries : entries.filter(([, v]) => !isEmptyInput(v));
  const conds = step.branches ? conditionsByBranch(step) : {};
  const varKeys = [...new Set(step.varRefs.map((v) => v.key))];
  const onStepId = (id: string) => nav.selectStepId(step.flow, id);
  const iviewCmd = `node tools/iview/iview.mjs step ${file} ${step.refId} --flow ${step.flow.index}`;

  return (
    <div className="inspector-body">
      <header className="insp-head">
        <StepIcon step={step} size={40} />
        <div className="insp-title">
          <h2>{step.name}</h2>
          <div className="insp-id">
            <code>{step.refId}</code>
            <button type="button" className="icon-btn" title="Copy step id" onClick={() => nav.copy(step.refId, 'step id')}>⧉</button>
          </div>
        </div>
        <button type="button" className="icon-btn close" title="Close (Esc)" onClick={nav.clear}>✕</button>
      </header>

      <div className="toolbar">
        <button type="button" onClick={() => nav.openInEditor(step.lines?.[0] ?? 1)} title="Open the YAML at this step in your editor">Open in editor</button>
        <button type="button" onClick={() => nav.copy(`${step.refId}.results`, 'reference')} title="Copy a reference to this step's results">Copy ref</button>
        <button type="button" onClick={() => nav.copy(iviewCmd, 'iview command')} title={iviewCmd}>Copy iview cmd</button>
      </div>

      <Facts
        rows={[
          ['action', <code key="a">{step.component}/{step.action} @{step.version}{step.isPublic === false ? ' (private)' : ''}</code>],
          ['kind', step.kind],
          ['flow', `#${step.flow.index} ${step.flow.name}`],
          ...(chain.length
            ? ([['inside', <span key="c">{chain.map((c, i) => (
                <span key={i}>{i > 0 && ' › '}<button type="button" className="link" onClick={() => nav.selectStep(c.step)}>{c.label}</button></span>
              ))}</span>]] as [string, ReactNode][])
            : []),
          ['address', <code key="ad">{step.addr}</code>],
          ['yaml', <code key="y">{yamlPath(step.path)} · {linesLabel(step.lines)}</code>],
          ...(step.errorConfig
            ? ([['on error', Object.entries(step.errorConfig).filter(([, v]) => v != null).map(([k, v]) => `${k}=${String(v)}`).join(' ')]] as [string, ReactNode][])
            : []),
          ...(step.description ? ([['description', step.description]] as [string, ReactNode][]) : []),
        ]}
      />

      {issues.length > 0 && (
        <Section title="Issues" count={issues.length}>
          <IssueList issues={issues} />
        </Section>
      )}

      {step.branches && (
        <Section title="Branches" count={step.branches.length}>
          <ul className="plain">
            {step.branches.map((b) => (
              <li key={b.name}>
                <strong>{b.name}</strong> <span className="muted">({b.steps.length} steps)</span>
                <div className="cond">{conds[b.name] ? <>when <RenderedValue text={conds[b.name]!} onStep={onStepId} onVar={nav.selectVar} /></> : <span className="muted">otherwise</span>}</div>
                {b.steps[0] && <StepLink step={b.steps[0]} nav={nav} extra="first step" />}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {entries.length > 0 && (
        <Section title="Inputs" count={entries.length - empty.length}>
          <table className="inputs">
            <tbody>
              {shown.map(([k, v]) => (
                <tr key={k} className={isEmptyInput(v) ? 'is-empty' : ''}>
                  <th>{k}</th>
                  <td><InputValue input={v} onStep={onStepId} onVar={nav.selectVar} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {empty.length > 0 && (
            <button type="button" className="link" onClick={() => setShowEmpty(!showEmpty)}>
              {showEmpty ? 'Hide' : 'Show'} {empty.length} empty
            </button>
          )}
        </Section>
      )}

      {step.code != null && (
        <Section title="Code" count={step.code.split('\n').length}>
          <CodeBlock code={step.code} onStep={onStepId} onVar={nav.selectVar} />
        </Section>
      )}

      <Section title="Lineage">
        <div className="lineage">
          <div>
            <h4><span className="dot dot-up" /> Uses</h4>
            {deps.steps.length ? deps.steps.map((d) => <StepLink key={d.step.addr} step={d.step} nav={nav} extra={d.via.join(', ')} />) : <span className="muted">nothing</span>}
            {deps.unresolved.map((u, i) => (
              <span key={i} className="chip chip-broken" title={u.expr}>{u.id} <span className="chip-extra">unresolved · {u.via}</span></span>
            ))}
          </div>
          <div>
            <h4><span className="dot dot-down" /> Used by</h4>
            {users.length ? users.map((u) => <StepLink key={u.step.addr} step={u.step} nav={nav} extra={u.via.join(', ')} />) : <span className="muted">nobody</span>}
          </div>
          {varKeys.length > 0 && (
            <div>
              <h4>Config vars</h4>
              {varKeys.map((k) => (
                <button key={k} type="button" className={`chip chip-cv${model.configVars.some((c) => c.key === k) ? '' : ' chip-broken'}`} onClick={() => nav.selectVar(k)}>⚙ {k}</button>
              ))}
            </div>
          )}
          {step.flowCalls.length > 0 && (
            <div>
              <h4>Invokes flows</h4>
              {step.flowCalls.map((f) => <span key={f} className="chip">{f}</span>)}
            </div>
          )}
        </div>
      </Section>

      <Section title="Review notes" count={notes.filter((n) => n.status === 'open').length}>
        <NotesPanel notes={notes} actions={notesActions} me={me} placeholder={`Note on "${step.name}"…`} />
      </Section>
    </div>
  );
}

// ---------------------------------------------------------------- config var

function mask(cv: ConfigVar, value: unknown) {
  if (cv.dataType !== 'connection' || value === '' || value == null) return value;
  return `<masked, ${String(value).length} chars>`;
}

export function VarInspector({ model, cv, issues, nav }: { model: Model; cv: ConfigVar; issues: Issue[]; nav: InspectorNav }) {
  const [reveal, setReveal] = useState(false);
  const usage = varUsages(model, cv);
  const raw = cv.raw;
  const inputs = Object.entries(raw.inputs ?? {});
  return (
    <div className="inspector-body">
      <header className="insp-head">
        <span className="step-icon" style={{ background: '#475569', width: 40, height: 40 }}>⚙</span>
        <div className="insp-title">
          <h2>{cv.key}</h2>
          <div className="insp-id"><code>config var · {cv.dataType}</code></div>
        </div>
        <button type="button" className="icon-btn close" title="Close (Esc)" onClick={nav.clear}>✕</button>
      </header>
      <div className="toolbar">
        <button type="button" onClick={() => nav.openInEditor(cv.lines?.[0] ?? 1)}>Open in editor</button>
        <button type="button" onClick={() => nav.copy(cv.key, 'config var key')}>Copy key</button>
      </div>
      <Facts
        rows={[
          ['type', cv.dataType],
          ['org only', cv.orgOnly ? 'yes' : 'no'],
          ['pages', cv.pages.join(', ') || <span className="muted">none</span>],
          ['yaml', <code key="y">{yamlPath(cv.path)} · {linesLabel(cv.lines)}</code>],
          ...(typeof raw.description === 'string' && raw.description ? ([['description', raw.description]] as [string, ReactNode][]) : []),
          ...(raw.defaultValue !== undefined && raw.defaultValue !== ''
            ? ([['default', <code key="d" className="wrap">{String(raw.defaultValue)}</code>]] as [string, ReactNode][])
            : []),
          ...(raw.connection ? ([['connection', <code key="c">{JSON.stringify(raw.connection)}</code>]] as [string, ReactNode][]) : []),
          ...(raw.dataSource ? ([['data source', <code key="ds">{JSON.stringify(raw.dataSource)}</code>]] as [string, ReactNode][]) : []),
        ]}
      />
      {issues.length > 0 && (
        <Section title="Issues" count={issues.length}>
          <IssueList issues={issues} />
        </Section>
      )}
      {inputs.length > 0 && (
        <Section title="Inputs" count={inputs.length}>
          <table className="inputs">
            <tbody>
              {inputs
                .filter(([k]) => !(k === 'code' && cv.code != null))
                .map(([k, v]) => (
                  <tr key={k}>
                    <th>{k}</th>
                    <td><InputValue input={reveal ? v : { ...v, value: mask(cv, v?.value) }} onStep={() => {}} onVar={nav.selectVar} /></td>
                  </tr>
                ))}
            </tbody>
          </table>
          {cv.dataType === 'connection' && (
            <button type="button" className="link" onClick={() => setReveal(!reveal)}>{reveal ? 'Mask values' : 'Reveal values'}</button>
          )}
        </Section>
      )}
      {cv.code != null && (
        <Section title="Data source code" count={cv.code.split('\n').length} defaultOpen={false}>
          <CodeBlock code={cv.code} onStep={() => {}} onVar={nav.selectVar} />
        </Section>
      )}
      <Section title="Used by" count={usage.steps.length + usage.configVars.length}>
        <div className="lineage">
          <div>
            {usage.steps.length ? (
              usage.steps.map((u) => <StepLink key={`${u.step.flow.index}/${u.step.addr}`} step={u.step} nav={nav} extra={`#${u.step.flow.index} · ${u.via.join(', ')}`} />)
            ) : (
              <span className="muted">no steps</span>
            )}
          </div>
          {usage.configVars.length > 0 && (
            <div>
              {usage.configVars.map((u) => (
                <button key={u.configVar.key} type="button" className="chip chip-cv" onClick={() => nav.selectVar(u.configVar.key)}>⚙ {u.configVar.key} <span className="chip-extra">{u.via.join(', ')}</span></button>
              ))}
            </div>
          )}
        </div>
      </Section>
    </div>
  );
}

// ---------------------------------------------------------------- flow overview (nothing selected)

export function FlowOverview({
  model,
  flow,
  flowIssues,
  globalIssues,
  flowNotes,
  orphanNotes,
  notesActions,
  me,
  nav,
  onPickIssue,
}: {
  model: Model;
  flow: Flow;
  flowIssues: Issue[];
  globalIssues: Issue[];
  flowNotes: Note[];
  orphanNotes: Note[];
  notesActions: NotesActions;
  me: string;
  nav: InspectorNav;
  onPickIssue: (i: Issue) => void;
}) {
  const trigger = flow.steps.find((s) => s.isTrigger);
  const code = flow.all.filter((s) => s.kind === 'code').length;
  return (
    <div className="inspector-body">
      <header className="insp-head">
        <div className="insp-title">
          <h2>{flow.name}</h2>
          <div className="insp-id"><code>flow #{flow.index} · {flow.refId}</code></div>
        </div>
      </header>
      <div className="toolbar">
        <button type="button" onClick={() => nav.openInEditor(flow.lines?.[0] ?? 1)}>Open in editor</button>
      </div>
      <Facts
        rows={[
          ['trigger', trigger ? <button key="t" type="button" className="link" onClick={() => nav.selectStep(trigger)}>{trigger.component}/{trigger.action}</button> : <span className="muted">none</span>],
          ['steps', `${flow.all.length} (${code} code)`],
          ['synchronous', String(flow.raw.isSynchronous ?? '-')],
          ['endpoint security', String(flow.raw.endpointSecurityType ?? '-')],
          ['yaml', <code key="y">{yamlPath(flow.path)} · {linesLabel(flow.lines)}</code>],
          ['integration', `${String(model.data.name ?? '')} · ${model.flows.length} flows · ${model.configVars.length} config vars`],
        ]}
      />
      <p className="hint">Click a step to inspect it. Lineage highlights what it uses (blue) and what uses it (amber).</p>
      <Section title="Issues in this flow" count={flowIssues.length}>
        <IssueList issues={flowIssues} onPick={onPickIssue} />
      </Section>
      {globalIssues.length > 0 && (
        <Section title="Integration issues" count={globalIssues.length} defaultOpen={false}>
          <IssueList issues={globalIssues} onPick={onPickIssue} />
        </Section>
      )}
      <Section title="Flow notes" count={flowNotes.filter((n) => n.status === 'open').length}>
        <NotesPanel notes={flowNotes} actions={notesActions} me={me} placeholder={`Note on flow "${flow.name}"…`} />
      </Section>
      {orphanNotes.length > 0 && (
        <Section title="Orphaned notes" count={orphanNotes.length}>
          <p className="hint">These notes point to a flow or step that no longer exists (renamed or removed). Edit the anchor in the .review.yaml file, or resolve/delete them here.</p>
          <ul className="note-list">
            {orphanNotes.map((n) => (
              <NoteItem key={n.id} note={n} actions={notesActions} anchor={`${n.flow}${n.step ? ` › ${n.step}` : ''}`} />
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
