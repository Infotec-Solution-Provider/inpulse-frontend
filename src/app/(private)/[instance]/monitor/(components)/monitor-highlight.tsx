import { SearchHighlight } from "@/lib/components/search-highlight";
import type { SearchMatch } from "../search-fields";

// A visible value may contain the same digits as a different, filtered field.
export function monitorHighlight(query: string, matches?: SearchMatch[]) {
  return (field: SearchMatch, text: string) => matches?.includes(field)
    ? <SearchHighlight text={text} query={query} mode={field === "phone" || field === "document" ? field : "text"} />
    : text;
}
