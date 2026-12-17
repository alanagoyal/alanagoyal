export type FinderSortKey = "name" | "kind" | "date";
export type FinderSortDirection = "ascending" | "descending";

export interface FinderSort {
  key: FinderSortKey;
  direction: FinderSortDirection;
}

export function parseFinderSort(value: unknown): FinderSort | null {
  if (!value || typeof value !== "object") return null;
  const { key, direction } = value as Partial<FinderSort>;
  if (
    (key !== "name" && key !== "kind" && key !== "date") ||
    (direction !== "ascending" && direction !== "descending")
  ) {
    return null;
  }
  return { key, direction };
}

export interface FinderSortableEntry {
  name: string;
  displayName?: string;
  kind: string;
  modifiedAt: number;
}

const textCollator = new Intl.Collator("en", {
  numeric: true,
  sensitivity: "base",
});

export function getDefaultFinderSort(path: string): FinderSort {
  return path === "recents"
    ? { key: "date", direction: "descending" }
    : { key: "name", direction: "ascending" };
}

export function getNextFinderSort(
  current: FinderSort | null,
  key: FinderSortKey
): FinderSort {
  if (current?.key === key) {
    return {
      key,
      direction:
        current.direction === "ascending" ? "descending" : "ascending",
    };
  }

  return {
    key,
    direction: key === "date" ? "descending" : "ascending",
  };
}

export function sortFinderEntries<T extends FinderSortableEntry>(
  entries: readonly T[],
  sort: FinderSort
): T[] {
  const direction = sort.direction === "ascending" ? 1 : -1;
  const compareNames = (left: T, right: T) =>
    textCollator.compare(left.displayName ?? left.name, right.displayName ?? right.name);

  const sorted = [...entries];
  if (sort.key === "name") {
    return sorted.sort((left, right) => direction * compareNames(left, right));
  }

  return sorted.sort((left, right) => {
    const comparison = sort.key === "kind"
      ? textCollator.compare(left.kind, right.kind)
      : left.modifiedAt - right.modifiedAt;
    return comparison !== 0 ? direction * comparison : compareNames(left, right);
  });
}
