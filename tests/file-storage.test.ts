import assert from "node:assert/strict";
import test from "node:test";
import { getLocalFinderFiles, getLocalTextFileContent, HOME_DIR } from "../lib/file-route-utils";
import {
  getTextEditContent,
  loadFileModifiedDates,
  renameTextEditDocument,
  saveTextEditContent,
} from "../lib/file-storage";

function mockStorage(t: { after(callback: () => void): void }) {
  const values = new Map<string, string>();
  for (const [key, value] of Object.entries({
    window: new EventTarget(),
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  return values;
}

test("textedit can read and save after either storage map is damaged", (t) => {
  const values = mockStorage(t);
  const path = "/Documents/draft.txt";
  for (const value of ["null", "[]", "42", '"stale"', "invalid"]) {
    values.set("textedit-file-contents", value);
    values.set("file-modified-dates", value);
    assert.equal(getTextEditContent(path), undefined);
    saveTextEditContent(path, "recovered");
    assert.equal(getTextEditContent(path), "recovered");
    assert.equal(typeof loadFileModifiedDates()[path], "number");
  }

  values.set("textedit-file-contents", '{"valid":"","broken":42}');
  values.set("file-modified-dates", '{"valid":123,"broken":"yesterday"}');
  assert.equal(getTextEditContent("broken"), undefined);
  saveTextEditContent(path, "new");
  assert.equal(getTextEditContent("valid"), "");
  assert.deepEqual(Object.keys(loadFileModifiedDates()).sort(), [path, "valid"]);
  assert.equal(loadFileModifiedDates().valid, 123);
});

test("renaming a restored sample moves the edited file without reviving the original", (t) => {
  mockStorage(t);
  const directory = HOME_DIR + "/Documents";
  const sample = directory + "/hello.md";
  const draft = directory + "/draft.md";

  for (const [from, to] of [[sample, draft], [draft, sample], [sample, draft]]) {
    renameTextEditDocument(from, to, "edited");
    assert.deepEqual(getLocalFinderFiles(directory).map(file => file.path), [to]);
    assert.equal(getLocalTextFileContent(from), null);
    assert.equal(getLocalTextFileContent(to), "edited");
  }
});
