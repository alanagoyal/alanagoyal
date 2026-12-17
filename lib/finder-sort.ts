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

// finder rebuilds row objects on render. reuse the date order while the
// timestamp and displayed name at every input position still match.
interface DateOrder {
  direction: FinderSortDirection;
  dates: number[];
  names: string[];
  indices: number[];
}

let lastDateOrder: DateOrder | undefined;

function sortByDate<T extends FinderSortableEntry>(
  entries: readonly T[],
  direction: FinderSortDirection,
): T[] {
  const previous = lastDateOrder;
  if (
    !previous ||
    previous.direction !== direction ||
    previous.indices.length !== entries.length ||
    !entries.every((entry, index) =>
      entry.modifiedAt === previous.dates[index] &&
      (entry.displayName ?? entry.name) === previous.names[index]
    )
  ) {
    const dates = entries.map(entry => entry.modifiedAt);
    const names = entries.map(entry => entry.displayName ?? entry.name);
    const sign = direction === "ascending" ? 1 : -1;
    const indices = entries.map((_, index) => index).sort((left, right) => {
      const difference = dates[left] - dates[right];
      return difference !== 0 ? sign * difference : textCollator.compare(names[left], names[right]);
    });
    lastDateOrder = { direction, dates, names, indices };
    return indices.map(index => entries[index]);
  }
  return previous.indices.map(index => entries[index]);
}

export function sortFinderEntries<T extends FinderSortableEntry>(
  entries: readonly T[],
  sort: FinderSort
): T[] {
  if (sort.key === "date") return sortByDate(entries, sort.direction);

  const direction = sort.direction === "ascending" ? 1 : -1;
  const compareNames = (left: T, right: T) =>
    textCollator.compare(left.displayName ?? left.name, right.displayName ?? right.name);

  const sorted = [...entries];
  if (sort.key === "name") {
    return sorted.sort((left, right) => direction * compareNames(left, right));
  }

  return sorted.sort((left, right) => {
    const comparison = textCollator.compare(left.kind, right.kind);
    return comparison !== 0 ? direction * comparison : compareNames(left, right);
  });
}
