
import { useEffect, useState } from 'react';

const STORAGE_KEY = 'scanty-hub-notes';

export default function Notes() {
  const [notes, setNotes] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch {
      return [];
    }
  });

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState(null);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
  }, [notes]);

  function saveNote(event) {
    event.preventDefault();

    if (!title.trim() || !content.trim()) return;

    if (editingId) {
      setNotes(previous =>
        previous.map(note =>
          note.id === editingId
            ? {
                ...note,
                title: title.trim(),
                content: content.trim(),
                updatedAt: new Date().toISOString()
              }
            : note
        )
      );
    } else {
      setNotes(previous => [
        {
          id: crypto.randomUUID(),
          title: title.trim(),
          content: content.trim(),
          updatedAt: new Date().toISOString()
        },
        ...previous
      ]);
    }

    setTitle('');
    setContent('');
    setEditingId(null);
  }

  function editNote(note) {
    setTitle(note.title);
    setContent(note.content);
    setEditingId(note.id);
  }

  function deleteNote(id) {
    setNotes(previous => previous.filter(note => note.id !== id));

    if (editingId === id) {
      setTitle('');
      setContent('');
      setEditingId(null);
    }
  }

  const filteredNotes = notes.filter(note =>
    `${note.title} ${note.content}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <section>
      <h1 className="page-title">Notes</h1>
      <p className="page-subtitle">
        Capture ideas, reminders and important information.
      </p>

      <form className="notes-form" onSubmit={saveNote}>
        <h2>{editingId ? 'Edit Note' : 'Create Note'}</h2>

        <input
          value={title}
          onChange={e => setTitle(e.target.value)}
          placeholder="Note title"
          required
        />

        <textarea
          value={content}
          onChange={e => setContent(e.target.value)}
          placeholder="Write your note..."
          rows={6}
          required
        />

        <button type="submit">
          {editingId ? 'Update Note' : 'Save Note'}
        </button>

        {editingId && (
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setTitle('');
              setContent('');
            }}
          >
            Cancel Editing
          </button>
        )}
      </form>

      <input
        value={search}
        onChange={e => setSearch(e.target.value)}
        placeholder="Search your notes..."
      />

      <div className="notes-list">
        {filteredNotes.length === 0 ? (
          <p>No matching notes found.</p>
        ) : (
          filteredNotes.map(note => (
            <article className="note-item" key={note.id}>
              <h3>{note.title}</h3>
              <p>{note.content}</p>
              <small>
                Updated: {new Date(note.updatedAt).toLocaleString()}
              </small>

              <button type="button" onClick={() => editNote(note)}>
                Edit
              </button>

              <button
                type="button"
                onClick={() => deleteNote(note.id)}
              >
                Delete
              </button>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
