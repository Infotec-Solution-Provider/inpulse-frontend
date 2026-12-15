import instancesService from "@/lib/services/instances.service";

/** Validates only when a locality is supplied; an unavailable catalogue must not permit an unverified value. */
export async function validateCustomerLocality(state: string | null | undefined, city: string | null | undefined): Promise<string | null> {
  const uf = (state ?? "").trim().toUpperCase();
  const name = (city ?? "").trim();
  if (!uf && !name) return null;
  try {
    const states = await instancesService.getStates();
    if ((uf && !states.some(item => item.code === uf)) || (name && !uf)) return "Selecione um estado válido para a cidade.";
    if (name && !(await instancesService.getCitiesByState(uf)).some(item => item.localeCompare(name, "pt-BR", { sensitivity: "base" }) === 0)) return "Selecione uma cidade válida para o estado.";
    return null;
  } catch {
    return "Não foi possível validar a cidade e o estado. Tente novamente.";
  }
}
