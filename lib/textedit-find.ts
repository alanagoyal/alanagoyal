export const TEXTEDIT_OPEN_FIND_EVENT = "textedit:open-find";

export interface TextEditMatch {
  start: number;
  end: number;
}

export function findTextMatches(content: string, query: string): TextEditMatch[] {
  if (!query) return [];

  const matches: TextEditMatch[] = [];
  const literalQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(literalQuery, "giu");
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(content)) !== null) {
    matches.push({ start: match.index, end: pattern.lastIndex });
  }

  return matches;
}

export function replaceTextMatch(
  content: string,
  match: TextEditMatch,
  replacement: string
): string {
  return `${content.slice(0, match.start)}${replacement}${content.slice(match.end)}`;
}

export function replaceAllTextMatches(
  content: string,
  matches: TextEditMatch[],
  replacement: string
): string {
  if (matches.length === 0) return content;

  const parts: string[] = [];
  let cursor = 0;
  for (const { start, end } of matches) {
    parts.push(content.slice(cursor, start), replacement);
    cursor = end;
  }
  parts.push(content.slice(cursor));
  return parts.join("");
}
