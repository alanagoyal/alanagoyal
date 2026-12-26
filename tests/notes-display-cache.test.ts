import assert from "node:assert/strict";
import test from "node:test";
import { withDisplayCreatedAt, withDisplayCreatedAtForNotes } from "../lib/notes/display-created-at";

test("public note batches persist all new timestamps together", (t) => {
  const writes: string[] = [];
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { sessionStorage: {
      getItem: () => null,
      setItem: (_key: string, value: string) => writes.push(value),
    } },
  });
  t.after(() => Reflect.deleteProperty(globalThis, "window"));

  const notes = ["first", "second", "private"].map((id) => ({
    id, slug: id, title: id, content: "", session_id: null,
    public: id !== "private", category: "older", created_at: "2026-01-01T00:00:00.000Z",
  }));
  const result = withDisplayCreatedAtForNotes(notes);
  assert.equal(writes.length, 1);
  assert.deepEqual(Object.values(JSON.parse(writes[0])), result.slice(0, 2).map(note => note.display_created_at));
  assert.equal(result[2].display_created_at, notes[2].created_at);
  assert.deepEqual(withDisplayCreatedAtForNotes(notes), result);
  assert.equal(writes.length, 1);
  withDisplayCreatedAt({ ...notes[0], id: "single" });
  assert.equal(writes.length, 2);
});
