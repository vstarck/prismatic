import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api';
import { check, lineage, parseModel } from './core';
import { readHash, writeHash } from './hash';
import type { ChangeEvent, ExportFile, Flow, Issue, Note, NotesOp, Selection, Step } from './types';
import { FlowCanvas, type CanvasState } from './components/Canvas';
import { FlowOverview, StepInspector, VarInspector, type InspectorNav } from './components/Inspector';
import type { NotesActions } from './components/Notes';

interface Doc {
  path: string;
  abs: string;
  text: string;
  mtimeMs: number;
}

const EMPTY = new Set<Step>();
const ZOOM_KEY = 'flow-viewer:zoom';

function loadZoom() {
  try {
    const z = Number(localStorage.getItem(ZOOM_KEY));
    return z >= 0.3 && z <= 2 ? z : 1;
  } catch {
    return 1;
  }
}

export function App() {
  const initial = useMemo(readHash, []);
  const [files, setFiles] = useState<ExportFile[] | null>(null);
  const [filePath, setFilePath] = useState<string | undefined>(initial.file);
  const [doc, setDoc] = useState<Doc | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [flowIndex, setFlowIndex] = useState(initial.flow ?? 1);
  const [sel, setSel] = useState<Selection>(
    initial.step ? { type: 'step', flow: initial.flow ?? 1, step: initial.step } : initial.var ? { type: 'var', key: initial.var } : { type: 'none' },
  );
  const [query, setQuery] = useState('');
  const [matchIdx, setMatchIdx] = useState(0);
  const [zoom, setZoomState] = useState(loadZoom);
  const [transitive, setTransitive] = useState(false);
  const [me, setMe] = useState('me');
  const [toast, setToast] = useState<{ text: string; kind: 'info' | 'error' } | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const filePathRef = useRef(filePath);
  filePathRef.current = filePath;

  const say = useCallback((text: string, kind: 'info' | 'error' = 'info') => {
    setToast({ text, kind });
    window.setTimeout(() => setToast((t) => (t?.text === text ? null : t)), kind === 'error' ? 6000 : 2500);
  }, []);

  const setZoom = (z: number) => {
    const v = Math.min(2, Math.max(0.3, Math.round(z * 100) / 100));
    setZoomState(v);
    try {
      localStorage.setItem(ZOOM_KEY, String(v));
    } catch {
      /* storage unavailable */
    }
  };

  // ---------------------------------------------------------------- loading

  const loadFiles = useCallback(async () => {
    try {
      const r = await api.files();
      setFiles(r.files);
      if (!filePathRef.current && r.files[0]) setFilePath(r.files[0].path);
    } catch (e) {
      setLoadError((e as Error).message);
    }
  }, []);

  const loadDoc = useCallback(async (path: string) => {
    try {
      const [d, n] = await Promise.all([api.file(path), api.notes(path)]);
      if (filePathRef.current !== path) return;
      setDoc(d);
      setNotes(n.notes);
      setLoadError(null);
    } catch (e) {
      setLoadError((e as Error).message);
    }
  }, []);

  const loadNotes = useCallback(async (path: string) => {
    try {
      const n = await api.notes(path);
      if (filePathRef.current === path) setNotes(n.notes);
    } catch (e) {
      say(`Notes: ${(e as Error).message}`, 'error');
    }
  }, [say]);

  useEffect(() => {
    loadFiles();
    api.whoami().then((w) => setMe(w.name)).catch(() => {});
  }, [loadFiles]);

  useEffect(() => {
    if (filePath) loadDoc(filePath);
  }, [filePath, loadDoc]);

  // Live reload: the dev server pushes file changes over Vite's HMR socket.
  useEffect(() => {
    const hot = import.meta.hot;
    if (!hot) return;
    const handler = (ev: ChangeEvent) => {
      const current = filePathRef.current;
      if (ev.kind !== 'change') loadFiles();
      if (!current) return;
      if (ev.isNotes && ev.path === current.replace(/\.ya?ml$/i, '.review.yaml')) {
        loadNotes(current);
        loadFiles();
      } else if (!ev.isNotes && ev.path === current && ev.kind !== 'unlink') {
        loadDoc(current).then(() => say(`Reloaded ${current.split('/').pop()} (changed on disk)`));
      }
    };
    hot.on('prismatic:changed', handler);
    return () => hot.off?.('prismatic:changed', handler);
  }, [loadDoc, loadFiles, loadNotes, say]);

  // ---------------------------------------------------------------- model

  const parsed = useMemo(() => {
    if (!doc) return null;
    try {
      const model = parseModel(doc.text, doc.path);
      return { model, result: check(model), error: null as string | null };
    } catch (e) {
      return { model: null, result: null, error: (e as Error).message };
    }
  }, [doc]);
  const model = parsed?.model ?? null;
  const result = parsed?.result ?? null;

  const flow: Flow | null = model ? (model.flows[flowIndex - 1] ?? model.flows[0] ?? null) : null;

  const selectedStep: Step | null = useMemo(() => {
    if (!model || sel.type !== 'step') return null;
    return model.flows[sel.flow - 1]?.all.find((s) => s.refId === sel.step) ?? null;
  }, [model, sel]);
  const selectedVar = model && sel.type === 'var' ? (model.configVars.find((c) => c.key === sel.key) ?? null) : null;

  const { up, down } = useMemo(() => (selectedStep ? lineage(selectedStep, transitive) : { up: EMPTY, down: EMPTY }), [selectedStep, transitive]);

  const issuesByStep = useMemo(() => {
    const m = new Map<Step, Issue[]>();
    if (!model || !result) return m;
    for (const i of result.issues) {
      if (i.target?.flow == null || !i.target.step) continue;
      const st = model.flows[i.target.flow - 1]?.all.find((s) => s.refId === i.target!.step);
      if (st) m.set(st, [...(m.get(st) ?? []), i]);
    }
    return m;
  }, [model, result]);

  const notesIndex = useMemo(() => {
    const byStep = new Map<Step, Note[]>();
    const byFlow = new Map<Flow, Note[]>();
    const orphans: Note[] = [];
    if (!model) return { byStep, byFlow, orphans };
    for (const n of notes) {
      const f = model.flows.find((x) => x.name === n.flow);
      if (!f) {
        orphans.push(n);
        continue;
      }
      if (!n.step) {
        byFlow.set(f, [...(byFlow.get(f) ?? []), n]);
        continue;
      }
      const st = f.all.find((s) => s.refId === n.step);
      if (st) byStep.set(st, [...(byStep.get(st) ?? []), n]);
      else orphans.push(n);
    }
    return { byStep, byFlow, orphans };
  }, [model, notes]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!flow || !q) return [] as Step[];
    return flow.all.filter((s) =>
      [s.name, s.refId, `${s.component}/${s.action}`, s.code ?? ''].some((t) => t.toLowerCase().includes(q)),
    );
  }, [flow, query]);
  const matchSet = useMemo(() => new Set(matches), [matches]);

  // ---------------------------------------------------------------- navigation

  const selectStep = useCallback((step: Step) => {
    setFlowIndex(step.flow.index);
    setSel({ type: 'step', flow: step.flow.index, step: step.refId });
  }, []);

  const nav: InspectorNav = {
    selectStep,
    selectStepId: (f, id) => {
      const st = f.all.find((s) => s.refId === id);
      if (st) selectStep(st);
      else say(`No step "${id}" in flow "${f.name}"`, 'error');
    },
    selectVar: (key) => {
      if (model?.configVars.some((c) => c.key === key)) setSel({ type: 'var', key });
      else say(`Config var "${key}" is not declared`, 'error');
    },
    clear: () => setSel({ type: 'none' }),
    openInEditor: (line) => {
      if (!doc) return;
      api
        .openInEditor(doc.abs, line)
        .then((r) => say(r.ok ? `Opening ${doc.path}:${line} in your editor` : `Could not open editor (HTTP ${r.status}). Set LAUNCH_EDITOR.`, r.ok ? 'info' : 'error'))
        .catch((e) => say(String(e), 'error'));
    },
    copy: (text, label) => {
      navigator.clipboard.writeText(text).then(
        () => say(`Copied ${label}: ${text.length > 60 ? `${text.slice(0, 60)}…` : text}`),
        () => say('Clipboard not available', 'error'),
      );
    },
  };

  const pickIssue = (i: Issue) => {
    if (!model || !i.target) return;
    if (i.target.flow != null && i.target.step) {
      const st = model.flows[i.target.flow - 1]?.all.find((s) => s.refId === i.target!.step);
      if (st) selectStep(st);
    } else if (i.target.flow != null) {
      setFlowIndex(i.target.flow);
      setSel({ type: 'none' });
    } else if (i.target.configVar) nav.selectVar(i.target.configVar);
  };

  // Keep the selected step in view.
  useEffect(() => {
    if (!selectedStep) return;
    const el = document.querySelector(`[data-step="${CSS.escape(`${selectedStep.flow.index}/${selectedStep.refId}`)}"]`);
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [selectedStep]);

  // Deep link
  useEffect(() => {
    writeHash({
      file: filePath,
      flow: flowIndex,
      step: sel.type === 'step' ? sel.step : undefined,
      var: sel.type === 'var' ? sel.key : undefined,
    });
  }, [filePath, flowIndex, sel]);

  // Keyboard: Esc clears selection, "/" focuses search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.key === 'Escape') {
        if (typing) (e.target as HTMLElement).blur();
        else setSel({ type: 'none' });
      } else if (e.key === '/' && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ---------------------------------------------------------------- notes

  const notesOp = async (op: NotesOp) => {
    if (!filePath) return;
    try {
      const r = await api.notesOp(filePath, op);
      setNotes(r.notes);
    } catch (e) {
      say(`Could not save note: ${(e as Error).message}`, 'error');
      throw e;
    }
  };
  const actionsFor = (anchor: { flow: string; step?: string }): NotesActions => ({
    add: (text) => notesOp({ op: 'add', note: { ...anchor, text, author: me } }),
    update: (id, patch) => notesOp({ op: 'update', id, patch }),
    remove: (id) => notesOp({ op: 'delete', id }),
  });

  // ---------------------------------------------------------------- render

  const fitZoom = () => {
    const c = canvasRef.current;
    const inner = innerRef.current;
    if (!c || !inner) return;
    const natural = inner.scrollWidth / zoom;
    setZoom(Math.min(1, (c.clientWidth - 16) / natural));
  };

  const canvasState: CanvasState = {
    selected: selectedStep,
    up,
    down,
    matches: matchSet,
    issuesByStep,
    notesByStep: notesIndex.byStep,
    onSelect: selectStep,
  };

  const groupedFiles = useMemo(() => {
    const g = new Map<string, ExportFile[]>();
    for (const f of files ?? []) {
      const dir = f.path.split('/').slice(0, -1).join('/') || '.';
      g.set(dir, [...(g.get(dir) ?? []), f]);
    }
    return [...g.entries()];
  }, [files]);

  const flowIssueCount = (f: Flow) => result?.issues.filter((i) => i.target?.flow === f.index).length ?? 0;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">Flow Viewer</div>
        <select
          className="file-select"
          value={filePath ?? ''}
          onChange={(e) => {
            setFilePath(e.target.value);
            setFlowIndex(1);
            setSel({ type: 'none' });
            setDoc(null);
          }}
          aria-label="Integration export"
        >
          {!files?.length && <option value="">No exports found</option>}
          {groupedFiles.map(([dir, fs]) => (
            <optgroup key={dir} label={dir}>
              {fs.map((f) => (
                <option key={f.path} value={f.path}>
                  {f.path.split('/').slice(1).join('/')}
                  {f.openNotes > 0 ? `  (${f.openNotes} open notes)` : ''}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {model && (
          <select
            className="flow-select"
            value={flow?.index ?? 1}
            onChange={(e) => {
              setFlowIndex(Number(e.target.value));
              setSel({ type: 'none' });
            }}
            aria-label="Flow"
          >
            {model.flows.map((f) => {
              const n = flowIssueCount(f);
              return (
                <option key={f.index} value={f.index}>
                  #{f.index} {f.name} · {f.all.length} steps{n ? ` · ${n} issue${n > 1 ? 's' : ''}` : ''}
                </option>
              );
            })}
          </select>
        )}
        <div className="search">
          <input
            ref={searchRef}
            type="search"
            placeholder="Search steps, ids, code  ( / )"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setMatchIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && matches.length) {
                const i = (matchIdx + (e.shiftKey ? matches.length - 1 : 0)) % matches.length;
                selectStep(matches[i]!);
                setMatchIdx((i + 1) % matches.length);
              }
            }}
          />
          {query && <span className="muted search-count">{matches.length} match{matches.length === 1 ? '' : 'es'}</span>}
        </div>
        <label className="toggle" title="Highlight the whole chain, not only direct neighbours">
          <input type="checkbox" checked={transitive} onChange={(e) => setTransitive(e.target.checked)} /> transitive lineage
        </label>
        <div className="zoom">
          <button type="button" onClick={() => setZoom(zoom - 0.1)} title="Zoom out">−</button>
          <button type="button" onClick={() => setZoom(1)} title="Reset zoom">{Math.round(zoom * 100)}%</button>
          <button type="button" onClick={() => setZoom(zoom + 0.1)} title="Zoom in">+</button>
          <button type="button" onClick={fitZoom} title="Fit width">Fit</button>
        </div>
        {result && (
          <button type="button" className="check-summary" onClick={() => setSel({ type: 'none' })} title="Consistency checks (same as iview check)">
            <span className={result.errors ? 'sev-error' : 'muted'}>✖ {result.errors}</span>
            <span className={result.warnings ? 'sev-warn' : 'muted'}>⚠ {result.warnings}</span>
          </button>
        )}
      </header>

      <main className="main">
        <div className="canvas" ref={canvasRef} onClick={() => setSel({ type: 'none' })}>
          {loadError && <div className="banner banner-error">{loadError}</div>}
          {parsed?.error && <div className="banner banner-error">YAML parse error: {parsed.error}</div>}
          {files && !files.length && (
            <div className="banner">No exports found. Put integration YAML exports under <code>examples/</code> or <code>integrations/</code>.</div>
          )}
          {flow && (
            <div className="canvas-inner" ref={innerRef} style={{ zoom }}>
              <FlowCanvas flow={flow} state={canvasState} />
            </div>
          )}
        </div>
        <aside className="inspector">
          {model && selectedStep && doc ? (
            <StepInspector
              key={`${selectedStep.flow.index}/${selectedStep.refId}`}
              model={model}
              step={selectedStep}
              issues={issuesByStep.get(selectedStep) ?? []}
              notes={notesIndex.byStep.get(selectedStep) ?? []}
              notesActions={actionsFor({ flow: selectedStep.flow.name, step: selectedStep.refId })}
              me={me}
              file={doc.path}
              nav={nav}
            />
          ) : model && selectedVar && result ? (
            <VarInspector key={selectedVar.key} model={model} cv={selectedVar} issues={result.issues.filter((i) => i.target?.configVar === selectedVar.key)} nav={nav} />
          ) : model && flow && result ? (
            <FlowOverview
              model={model}
              flow={flow}
              flowIssues={result.issues.filter((i) => i.target?.flow === flow.index)}
              globalIssues={result.issues.filter((i) => i.target?.flow == null)}
              flowNotes={notesIndex.byFlow.get(flow) ?? []}
              orphanNotes={notesIndex.orphans}
              notesActions={actionsFor({ flow: flow.name })}
              me={me}
              nav={nav}
              onPickIssue={pickIssue}
            />
          ) : (
            <div className="inspector-body muted">{filePath ? 'Loading…' : 'Pick an export.'}</div>
          )}
        </aside>
      </main>
      {toast && <div className={`toast toast-${toast.kind}`} role="status">{toast.text}</div>}
    </div>
  );
}
