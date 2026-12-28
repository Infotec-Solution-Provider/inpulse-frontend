import {
  countCustomerBusinessFilters,
  type StartChatBusinessFilters as Filters,
} from "@/lib/types/customer-business-filters";

export const purchaseRanges = [
  ["Total comprado (R$)", "spendMin", "spendMax"],
  ["Ticket médio (R$)", "ticketMin", "ticketMax"],
  ["Quantidade de pedidos", "ordersMin", "ordersMax"],
] as const;

export function withoutPurchaseMetrics(f: Filters): Filters {
  const next = { ...f };
  for (const [, min, max] of purchaseRanges) {
    delete next[min];
    delete next[max];
  }
  delete next.noPurchaseDays;
  return next;
}

export function filtersWithPresets(
  filters: Filters,
  mineOnly: boolean,
  skipPurchases: boolean,
): Filters {
  const next = skipPurchases ? withoutPurchaseMetrics(filters) : { ...filters };
  if (mineOnly) next.loyaltyOperatorIds = [];
  if (skipPurchases) {
    next.purchaseStatus = "";
    next.purchaseFrom = "";
    next.purchaseTo = "";
  }
  return next;
}

const count = (...values: unknown[]) => values.filter(Boolean).length;

export function filterCounts(f: Filters) {
  const address = count(f.states.length, f.cityPairs?.length);
  const purchase = count(f.purchaseStatus || f.purchaseFrom || f.purchaseTo);
  return {
    attendance: count(
      f.hasCustomer !== undefined,
      f.chatStatus,
      f.walletId,
      f.agentId,
      f.ddd,
      f.idleDays,
    ),
    schedule: count(f.scheduleWindow, f.scheduledFor),
    customer:
      countCustomerBusinessFilters(f) -
      address -
      purchase +
      count(f.ownerIds, f.lastResults?.length, f.ATIVO, f.PESSOA),
    location: address + count(f.neighborhood?.trim(), f.zipFrom || f.zipTo),
    purchases:
      purchase + count(f.noPurchaseDays, ...purchaseRanges.map(([, min, max]) => f[min] || f[max])),
  };
}

function money(value?: string) {
  return value
    ?.trim()
    .replace(/^(?=\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$)[\d.]+/, (n) => n.replaceAll(".", ""))
    .replace(",", ".");
}

export function toContactFilters(f: Filters) {
  const { phone, email, purchaseStatus, lastResults, ...criteria } = f;
  return {
    ...criteria,
    lastResultIds: lastResults?.map((result) => result.id),
    purchaseStatus: purchaseStatus || undefined,
    customerPhone: phone.trim(),
    customerEmail: email.trim(),
    spendMin: money(f.spendMin),
    spendMax: money(f.spendMax),
    ticketMin: money(f.ticketMin),
    ticketMax: money(f.ticketMax),
    zipFrom: f.zipFrom?.trim().replace("-", ""),
    zipTo: f.zipTo?.trim().replace("-", ""),
  };
}

const validDays = (days: string) => /^[1-9]\d{0,4}$/.test(days) && Number(days) <= 36500;

export function validateFilters(f: Filters, userId?: number) {
  const { customer, location, purchases } = filterCounts(f);
  if (f.hasCustomer === false && (customer || location || purchases))
    return "Sem cliente vinculado, remova os filtros de Cliente, Localização e Compras.";
  if (f.ddd && !/^[1-9]\d$/.test(f.ddd)) return "Informe os dois dígitos do DDD.";
  const assigned = f.agentId || f.walletId || f.chatStatus === "mine" || f.chatStatus === "others";
  if (assigned && (f.chatStatus === "available" || f.idleDays))
    return "Retire a atribuição atual para buscar contatos fora de atendimento.";
  if (
    f.agentId &&
    ((f.chatStatus === "mine" && Number(f.agentId) !== userId) ||
      (f.chatStatus === "others" && Number(f.agentId) === userId))
  )
    return "O atendente atual deve corresponder à situação do atendimento.";
  if (f.scheduleWindow === "none" && f.scheduledFor)
    return "Retire o operador para buscar contatos sem agendamento.";
  if (
    (f.idleDays && f.idleDays !== "never" && !validDays(f.idleDays)) ||
    (f.noPurchaseDays && !validDays(f.noPurchaseDays))
  )
    return "Informe entre 1 e 36.500 dias inteiros.";
  if (
    f.phone.trim() &&
    (!/^\+?[\d ()\-.]+$/.test(f.phone.trim()) || f.phone.replace(/\D/g, "").length < 3)
  )
    return "Informe ao menos três dígitos do telefone do cliente.";
  if (f.lastResults && f.lastResults.length > 100) return "Selecione até 100 resultados.";
  if (
    (f.registeredTo && f.registeredFrom > f.registeredTo) ||
    (f.purchaseTo && f.purchaseFrom > f.purchaseTo)
  )
    return "A data inicial deve ser anterior ou igual à final.";
  if ([f.zipFrom, f.zipTo].some((zip) => zip && !/^\d{5}-?\d{3}$/.test(zip.trim())))
    return "Informe o CEP com oito dígitos.";
  const values = toContactFilters(f);
  if (values.zipFrom && values.zipTo && values.zipFrom > values.zipTo)
    return "O CEP inicial deve ser menor ou igual ao final.";
  for (const [label, min, max] of purchaseRanges) {
    const from = values[min],
      to = values[max];
    for (const value of [from, to]) {
      if (!value) continue;
      if (min === "ordersMin") {
        if (!/^\d{1,10}$/.test(value) || Number(value) > 2147483647)
          return "Use uma quantidade inteira de pedidos a partir de zero.";
      } else if (!/^\d{1,13}(?:\.\d{1,2})?$/.test(value))
        return "Informe um valor positivo ou zero, com até duas casas decimais.";
    }
    if (from && to && Number(from) > Number(to))
      return "Em " + label + ", o mínimo deve ser menor ou igual ao máximo.";
  }
  return null;
}
