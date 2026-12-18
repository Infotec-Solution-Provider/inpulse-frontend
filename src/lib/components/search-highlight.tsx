type MatchMode = "text" | "phone" | "document";

export function foldSearchText(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

// Map normalized UTF-16 offsets back to the original spelling and punctuation.
export function SearchHighlight({ text, query, mode = "text" }: {
  text: string;
  query: string;
  mode?: MatchMode;
}) {
  const term = query.trim();
  if (!term || !text) return text;
  const numeric = mode !== "text" && /^[+\s().\d/-]+$/.test(term) && /\d/.test(term);
  let needle = numeric ? term.replace(/\D/g, "") : foldSearchText(term);
  if (!needle) return text;

  let normalized = "";
  const starts: number[] = [];
  const ends: number[] = [];
  for (const part of text.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
    const original = part[0];
    const value = numeric ? original.replace(/[+\s()./-]/g, "") : foldSearchText(original);
    normalized += value;
    for (let i = 0; i < value.length; i++) {
      starts.push(part.index);
      ends.push(part.index + original.length);
    }
  }
  if (mode === "phone" && /^55\d{10,11}$/.test(needle) && !normalized.includes(needle)) {
    needle = needle.slice(2);
  }
  const nodes = [];
  let cursor = 0;
  for (let pos = normalized.indexOf(needle); pos >= 0; pos = normalized.indexOf(needle, pos + needle.length)) {
    const start = starts[pos];
    const end = ends[pos + needle.length - 1];
    if (start < cursor) continue;
    nodes.push(text.slice(cursor, start),
      <mark key={start} className="rounded-sm bg-amber-200 text-amber-950 dark:bg-amber-300 dark:text-amber-950">{text.slice(start, end)}</mark>);
    cursor = end;
  }
  return cursor ? <>{nodes}{text.slice(cursor)}</> : text;
}
