import type { Note } from "./types";
import { getNotePreviewText } from "./note-utils";

const searchableBodies = new WeakMap<Note, { content: string; text: string }>();

function getSearchableBody(note: Note): string {
  const cached = searchableBodies.get(note);
  if (cached && cached.content === note.content) return cached.text;

  const text = getNotePreviewText(note.content).toLowerCase();
  searchableBodies.set(note, { content: note.content, text });
  return text;
}

export function searchNotes(notes: Note[], searchTerm: string, sessionId: string): Note[] {
  const query = searchTerm.trim().toLowerCase();

  return notes.filter((note) =>
    (note.public || note.session_id === sessionId) &&
    (note.title.toLowerCase().includes(query) || getSearchableBody(note).includes(query))
  );
}
