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

// finder rebuilds rows on render. retain only sort keys and positions so a
// cache hit always returns the current row objects.
interface SortOrder extends FinderSort {
  names: string[];
  dates?: number[];
  kinds?: string[];
  indices: number[];
}

let lastOrder: SortOrder | undefined;

export function sortFinderEntries<T extends FinderSortableEntry>(
  entries: readonly T[],
  sort: FinderSort
): T[] {
  const { key, direction } = sort;
  const previous = lastOrder;
  if (
    previous?.key === key &&
    previous.direction === direction &&
    previous.indices.length === entries.length &&
    entries.every((entry, index) =>
      (entry.displayName ?? entry.name) === previous.names[index] &&
      (!previous.dates || entry.modifiedAt === previous.dates[index]) &&
      (!previous.kinds || entry.kind === previous.kinds[index])
    )
  ) {
    return previous.indices.map(index => entries[index]);
  }

  const names = entries.map(entry => entry.displayName ?? entry.name);
  const dates = key === "date" ? entries.map(entry => entry.modifiedAt) : undefined;
  const kinds = key === "kind" ? entries.map(entry => entry.kind) : undefined;
  const sign = direction === "ascending" ? 1 : -1;
  const indices = entries.map((_, index) => index).sort((left, right) => {
    if (dates) {
      const difference = dates[left] - dates[right];
      if (difference !== 0) return sign * difference;
    }
    if (kinds) {
      const difference = textCollator.compare(kinds[left], kinds[right]);
      if (difference !== 0) return sign * difference;
    }
    const byName = textCollator.compare(names[left], names[right]);
    return key === "name" ? sign * byName : byName;
  });

  lastOrder = { key, direction, names, dates, kinds, indices };
  return indices.map(index => entries[index]);
}
