import instancesService, { type GeoStateOption } from "@/lib/services/instances.service";
import { normalizeSearchText } from "@/lib/utils/normalize-search-text";

// GEO returns all UFs at once. Keep this list only for the lifetime of the selector.
export function createStateLookup() {
  let states: GeoStateOption[] | undefined;
  return async (search: string) => {
    if (!states) {
      const result = await instancesService.getStates();
      if (!result.length) throw new Error("Lista de estados indisponível.");
      states = result;
    }
    const term = normalizeSearchText(search);
    const data = states
      .filter(({ code, name }) =>
        normalizeSearchText(code).includes(term) || normalizeSearchText(name).includes(term),
      )
      .map(({ code, name }) => ({ id: code, label: name }));
    return { data, page: { current: 1, hasNext: false }, supported: true };
  };
}
