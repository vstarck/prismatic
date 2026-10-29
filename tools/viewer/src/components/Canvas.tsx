import { Fragment } from 'react';
import type { Flow, Issue, Note, Step } from '../types';
import { conditionsByBranch, renderInput } from '../core';
import { StepIcon } from './StepIcon';

export interface CanvasState {
  selected: Step | null;
  up: Set<Step>;
  down: Set<Step>;
  matches: Set<Step>;
  issuesByStep: Map<Step, Issue[]>;
  notesByStep: Map<Step, Note[]>;
  onSelect: (step: Step) => void;
}

/** Designer-like rendering of one flow: vertical sequence, branches as columns, loops as containers. */
export function FlowCanvas({ flow, state }: { flow: Flow; state: CanvasState }) {
  return (
    <div className="flow">
      <Sequence steps={flow.steps} state={state} />
      <Edge />
      <div className="flow-end" title="End of flow" />
    </div>
  );
}

function Sequence({ steps, state }: { steps: Step[]; state: CanvasState }) {
  if (!steps.length) return <div className="empty-branch">empty</div>;
  return (
    <div className="seq">
      {steps.map((s, i) => (
        <Fragment key={s.addr}>
          {i > 0 && <Edge />}
          <Block step={s} state={state} />
        </Fragment>
      ))}
    </div>
  );
}

function Block({ step, state }: { step: Step; state: CanvasState }) {
  if (step.branches) {
    const conds = conditionsByBranch(step);
    return (
      <div className="block block-branch">
        <StepNode step={step} state={state} />
        <Edge />
        <div className="cols">
          {step.branches.map((b) => (
            <div className="col" key={b.name}>
              <div className="col-drop" />
              <div className="col-label" title={conds[b.name] ? `when ${conds[b.name]}` : b.name === 'Else' ? 'otherwise' : undefined}>
                {b.name}
              </div>
              <Edge />
              <Sequence steps={b.steps} state={state} />
              <div className="edge edge-fill" />
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (step.loopSteps) {
    const items = step.inputs.items ? renderInput(step.inputs.items, 80) : '';
    return (
      <div className="block block-loop">
        <StepNode step={step} state={state} />
        <Edge />
        <div className="loop-body">
          <div className="loop-label">for each {items.replace(/^ref:/, '')}</div>
          <Sequence steps={step.loopSteps} state={state} />
        </div>
      </div>
    );
  }
  return <StepNode step={step} state={state} />;
}

function StepNode({ step, state }: { step: Step; state: CanvasState }) {
  const issues = state.issuesByStep.get(step) ?? [];
  const errors = issues.filter((i) => i.level === 'error').length;
  const warnings = issues.length - errors;
  const openNotes = (state.notesByStep.get(step) ?? []).filter((n) => n.status === 'open').length;
  const sel = state.selected;
  const cls = [
    'node',
    `kind-${step.kind}`,
    sel === step && 'is-selected',
    state.up.has(step) && 'is-up',
    state.down.has(step) && 'is-down',
    sel && sel !== step && !state.up.has(step) && !state.down.has(step) && 'is-dim',
    state.matches.has(step) && 'is-match',
  ]
    .filter(Boolean)
    .join(' ');
  const onErr = typeof step.errorConfig?.errorHandlerType === 'string' ? step.errorConfig.errorHandlerType : null;
  return (
    <button
      type="button"
      className={cls}
      data-step={`${step.flow.index}/${step.refId}`}
      onClick={(e) => {
        e.stopPropagation();
        state.onSelect(step);
      }}
      title={`${step.name}\n${step.component}/${step.action} @${step.version}\nid: ${step.refId}`}
    >
      <StepIcon step={step} />
      <span className="node-text">
        <span className="node-title">{step.name}</span>
        <span className="node-sub">
          {step.component} · {step.action}
        </span>
        <span className="node-id">{step.refId}</span>
      </span>
      <span className="node-badges">
        {errors > 0 && <span className="badge badge-error" title={`${errors} error(s)`}>{errors}</span>}
        {warnings > 0 && <span className="badge badge-warn" title={`${warnings} warning(s)`}>{warnings}</span>}
        {openNotes > 0 && <span className="badge badge-note" title={`${openNotes} open note(s)`}>✎{openNotes}</span>}
        {step.isPublic === false && <span className="badge badge-muted" title="Private (custom) component">private</span>}
        {onErr && onErr !== 'fail' && <span className="badge badge-muted" title="Error handling">on error: {onErr}</span>}
        {state.up.has(step) && <span className="badge badge-up" title="Used by the selected step">uses</span>}
        {state.down.has(step) && <span className="badge badge-down" title="Uses the selected step">used by</span>}
      </span>
    </button>
  );
}

function Edge() {
  return <div className="edge" />;
}
