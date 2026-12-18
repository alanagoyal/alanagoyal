import assert from "node:assert/strict";
import test from "node:test";
import { getAllLocalFinderFiles, getLocalFinderFiles, HOME_DIR } from "../lib/file-route-utils";

test("finder builds the local search index from one fresh read of each metadata list", (t) => {
  const documents = HOME_DIR + "/Documents";
  const paths = ["note10.txt", "note2.txt", "note2.txt"].map(name => documents + "/" + name);
  paths.push(HOME_DIR + "/Downloads/download.txt");
  const hiddenPaths = [documents + "/hello.md"];
  const reads: string[] = [];
  const storage = {
    getItem(key: string) {
      reads.push(key);
      return key === "textedit-hidden-paths"
        ? JSON.stringify(hiddenPaths)
        : JSON.stringify(paths.map(path => ({ path, createdAt: 1 })));
    },
  };
  for (const [key, value] of Object.entries({ window: {}, localStorage: storage })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else Reflect.deleteProperty(globalThis, key);
    });
  }

  const files = getAllLocalFinderFiles();
  assert.deepEqual(reads.sort(), ["textedit-hidden-paths", "textedit-user-documents"]);
  assert.deepEqual(files[documents].map(item => item.name), ["note2.txt", "note10.txt"]);
  for (const [path, items] of Object.entries(files)) assert.deepEqual(items, getLocalFinderFiles(path));
  hiddenPaths.pop();
  assert.equal(getAllLocalFinderFiles()[documents][0].name, "hello.md");
});
