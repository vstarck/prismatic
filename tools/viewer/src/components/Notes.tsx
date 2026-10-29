import { useState } from 'react';
import type { Note } from '../types';

export interface NotesActions {
  add: (text: string) => Promise<void>;
  update: (id: string, patch: { text?: string; status?: Note['status'] }) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

function ago(iso: string) {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (!Number.isFinite(s)) return iso;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}

export function NoteItem({ note, actions, anchor }: { note: Note; actions: NotesActions; anchor?: string }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note.text);
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <li className={`note note-${note.status}`}>
      <div className="note-head">
        <strong>{note.author}</strong>
        <span className="muted" title={note.created}>{ago(note.created)}{note.updated ? ' · edited' : ''}</span>
        {anchor && <span className="muted">· {anchor}</span>}
        <span className={`pill pill-${note.status}`}>{note.status}</span>
      </div>
      {editing ? (
        <div className="note-edit">
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} />
          <div className="row">
            <button type="button" onClick={() => actions.update(note.id, { text: draft }).then(() => setEditing(false))} disabled={!draft.trim()}>
              Save
            </button>
            <button type="button" className="link" onClick={() => { setDraft(note.text); setEditing(false); }}>Cancel</button>
          </div>
        </div>
      ) : (
        <p className="note-text">{note.text}</p>
      )}
      {!editing && (
        <div className="row note-actions">
          {note.status === 'open' ? (
            <button type="button" className="link" onClick={() => actions.update(note.id, { status: 'resolved' })}>Resolve</button>
          ) : (
            <button type="button" className="link" onClick={() => actions.update(note.id, { status: 'open' })}>Reopen</button>
          )}
          <button type="button" className="link" onClick={() => setEditing(true)}>Edit</button>
          {confirmDelete ? (
            <>
              <span className="muted">Delete?</span>
              <button type="button" className="link danger" onClick={() => actions.remove(note.id)}>Yes</button>
              <button type="button" className="link" onClick={() => setConfirmDelete(false)}>No</button>
            </>
          ) : (
            <button type="button" className="link" onClick={() => setConfirmDelete(true)}>Delete</button>
          )}
        </div>
      )}
    </li>
  );
}

export function NotesPanel({ notes, actions, placeholder, me }: { notes: Note[]; actions: NotesActions; placeholder: string; me: string }) {
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [showResolved, setShowResolved] = useState(false);
  const open = notes.filter((n) => n.status === 'open');
  const resolved = notes.filter((n) => n.status === 'resolved');
  const submit = async () => {
    if (!draft.trim()) return;
    setBusy(true);
    try {
      await actions.add(draft);
      setDraft('');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="notes">
      <ul className="note-list">
        {open.map((n) => <NoteItem key={n.id} note={n} actions={actions} />)}
        {showResolved && resolved.map((n) => <NoteItem key={n.id} note={n} actions={actions} />)}
      </ul>
      {resolved.length > 0 && (
        <button type="button" className="link" onClick={() => setShowResolved(!showResolved)}>
          {showResolved ? 'Hide' : 'Show'} {resolved.length} resolved
        </button>
      )}
      <div className="note-new">
        <textarea
          value={draft}
          placeholder={placeholder}
          rows={2}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit();
          }}
        />
        <div className="row">
          <button type="button" onClick={submit} disabled={busy || !draft.trim()}>Add note</button>
          <span className="muted">as {me} · Ctrl+Enter</span>
        </div>
      </div>
    </div>
  );
}
