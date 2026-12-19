import assert from "node:assert/strict";
import test from "node:test";
import {
  getTextEditContent,
  loadFileModifiedDates,
  saveTextEditContent,
} from "../lib/file-storage";

test("textedit can read and save after either storage map is damaged", (t) => {
  const values = new Map<string, string>();
  for (const [key, value] of Object.entries({
    window: {},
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
