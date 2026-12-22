export type CustomerOption = {
  id: number;
  name: string;
  tradeName: string | null;
  document: string | null;
  city: string | null;
  state: string | null;
  phone: string | null;
  email: string | null;
  ownerName: string | null;
  campaignName: string | null;
  erpCode: string | null;
  status: string | null;
  count: number;
  historicalNames: string[];
  removed: boolean;
};

export type CustomerPage = { items: CustomerOption[]; total: number; pageSize: number };
export const lookupKinds = {
  contactRoleId: "positions",
  ownerId: "operators",
  unitId: "units",
  segmentId: "segments",
  groupId: "groups",
  originId: "origins",
  mediaId: "medias",
  campaignId: "campaigns",
} as const;
export type LookupField = keyof typeof lookupKinds;
export type LookupKind = (typeof lookupKinds)[LookupField];
export type Choice = { value: string; label: string; state?: string };
export type LoadCatalog = (kind: LookupKind, signal: AbortSignal) => Promise<Choice[]>;
type Assignment = "operator" | "representative" | "none";
export type CustomerFilters = Partial<Record<LookupField, string | string[]>> & {
  search?: string;
  name?: string;
  tradeName?: string;
  document?: string;
  stateRegistration?: string;
  crmCode?: string;
  erpCode?: string;
  ddd?: string;
  phone?: string;
  email?: string;
  contactName?: string;
  contactRole?: string;
  hasPhone?: "yes" | "no";
  hasEmail?: "yes" | "no";
  hasDocument?: "yes" | "no";
  hasErpCode?: "yes" | "no";
  street?: string;
  neighborhood?: string;
  zipCode?: string;
  city?: string;
  cityExact?: string | { state: string; city: string }[];
  state?: string | string[];
  personType?: "F" | "J";
  status?: "SIM" | "NAO";
  registeredFrom?: string;
  registeredTo?: string;
  owner?: string;
  assignment?: Assignment | Assignment[];
  unit?: string;
  media?: string;
  hasCampaign?: "yes" | "no";
  segment?: string;
  group?: string;
  origin?: string;
  campaign?: string;
  purchaseStatus?: "yes" | "no";
  purchaseFrom?: string;
  purchaseTo?: string;
};

export type FieldName = Exclude<keyof CustomerFilters, "search">;
export type FilterValue = string | Choice[];
export type FilterInput = Partial<Record<FieldName, FilterValue>> & { search?: string };
export type Field = {
  name: FieldName;
  label: string;
  options?: Record<string, string>;
  date?: boolean;
  inputMode?: "numeric" | "tel" | "email";
  maxLength?: number;
};

export const catalog = {
  identity: {
    label: "Identificação",
    fields: [
      { name: "name", label: "Razão social ou nome" },
      { name: "tradeName", label: "Nome fantasia" },
      { name: "document", label: "CPF/CNPJ", inputMode: "numeric" },
      { name: "stateRegistration", label: "Inscrição estadual ou RG" },
      { name: "crmCode", label: "Código CRM", inputMode: "numeric", maxLength: 10 },
      { name: "erpCode", label: "Código ERP" },
    ],
  },
  contact: {
    label: "Contato",
    fields: [
      { name: "ddd", label: "DDD", inputMode: "numeric", maxLength: 2 },
      { name: "phone", label: "Telefone", inputMode: "tel" },
      { name: "email", label: "E-mail", inputMode: "email" },
      { name: "contactName", label: "Nome do contato" },
      { name: "contactRoleId", label: "Cargo do contato" },
      {
        name: "hasPhone",
        label: "Telefone no cadastro",
        options: { yes: "Com telefone", no: "Sem telefone" },
      },
      {
        name: "hasEmail",
        label: "E-mail no cadastro",
        options: { yes: "Com e-mail", no: "Sem e-mail" },
      },
    ],
  },
  location: {
    label: "Localização",
    fields: [
      { name: "state", label: "UF", maxLength: 2 },
      { name: "cityExact", label: "Cidade" },
      { name: "neighborhood", label: "Bairro" },
      { name: "street", label: "Logradouro" },
      { name: "zipCode", label: "CEP completo ou início", inputMode: "numeric" },
    ],
  },
  registration: {
    label: "Cadastro",
    fields: [
      { name: "personType", label: "Tipo de pessoa", options: { F: "Física", J: "Jurídica" } },
      { name: "status", label: "Situação", options: { SIM: "Ativo", NAO: "Inativo" } },
      { name: "registeredFrom", label: "Cadastro de", date: true },
      { name: "registeredTo", label: "Cadastro até", date: true },
      {
        name: "hasDocument",
        label: "Documento no cadastro",
        options: { yes: "Com CPF/CNPJ", no: "Sem CPF/CNPJ" },
      },
      {
        name: "hasErpCode",
        label: "Código ERP no cadastro",
        options: { yes: "Com código ERP", no: "Sem código ERP" },
      },
    ],
  },
  commercial: {
    label: "Comercial",
    fields: [
      { name: "ownerId", label: "Responsável pelo cadastro" },
      {
        name: "assignment",
        label: "Tipo de responsável",
        options: { operator: "Operador", representative: "Representante", none: "Sem responsável" },
      },
      { name: "unitId", label: "Unidade" },
      { name: "segmentId", label: "Segmento" },
      { name: "groupId", label: "Grupo" },
      { name: "originId", label: "Origem" },
      { name: "mediaId", label: "Mídia" },
      { name: "campaignId", label: "Campanha do cadastro" },
      {
        name: "hasCampaign",
        label: "Vínculo com campanha",
        options: { yes: "Com campanha", no: "Sem campanha" },
      },
    ],
  },
  purchases: {
    label: "Compras",
    fields: [
      {
        name: "purchaseStatus",
        label: "Compras",
        options: { yes: "Com compras", no: "Sem compras" },
      },
      { name: "purchaseFrom", label: "Compras de", date: true },
      { name: "purchaseTo", label: "Compras até", date: true },
    ],
  },
} satisfies Record<string, { label: string; fields: Field[] }>;

export type CustomerFilterGroup = keyof typeof catalog;

const exclusions = [
  ["hasDocument", "no", ["document"]],
  ["hasErpCode", "no", ["erpCode"]],
  ["hasPhone", "no", ["phone", "ddd"]],
  ["hasEmail", "no", ["email"]],
  ["hasCampaign", "no", ["campaign", "campaignId"]],
  ["assignment", "none", ["owner"]],
] as const;

export function hasValue(value: FilterValue | undefined) {
  return Array.isArray(value) ? value.length > 0 : !!value?.trim();
}

function single(value: FilterValue | undefined) {
  return Array.isArray(value) ? (value.length === 1 ? value[0].value : undefined) : value;
}

export function stateCodes(input: FilterInput) {
  const value = input.state;
  return Array.isArray(value) ? value.map((item) => item.value) : value ? [value] : [];
}

/** Keep names in the dialog. Send scalar values for single choices and exact keys for unions. */
export function customerCriteria(input: FilterInput): CustomerFilters {
  const filters: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(input)) {
    if (!hasValue(value)) continue;
    if (typeof value === "string") {
      filters[name] = value.trim();
    } else if (name === "cityExact" && (value.length > 1 || stateCodes(input).length > 1)) {
      filters[name] = value.map(({ state, value: city }) => ({ state, city }));
    } else if (value.length === 1) {
      filters[name] = value[0].value;
    } else if (
      name === "state" ||
      Object.hasOwn(lookupKinds, name) ||
      (name === "assignment" && value.length < 3)
    ) {
      filters[name] = value.map((item) => item.value);
    }
    // Both answers to a binary question (or all three assignments) impose no restriction.
  }
  return filters;
}

export function updateFilter(
  filters: FilterInput,
  name: keyof FilterInput,
  value: FilterValue,
): FilterInput {
  const next: FilterInput = {
    ...filters,
    [name]: name === "state" && typeof value === "string" ? value.toUpperCase() : value,
  };
  if (!value.length) delete next[name];
  if (name === "state") {
    const states = stateCodes(next);
    if (Array.isArray(next.cityExact)) {
      const cities = next.cityExact.filter((item) => item.state && states.includes(item.state));
      if (cities.length) next.cityExact = cities;
      else delete next.cityExact;
    } else if (next.state !== filters.state) delete next.cityExact;
    if (next.state !== filters.state) delete next.city;
  }
  // A escolha mais recente substitui só os critérios incompatíveis.
  for (const [flag, absent, fields] of exclusions) {
    if (single(next[flag]) !== absent) continue;
    if (name === flag) {
      for (const field of fields) delete next[field];
    } else if (hasValue(value) && fields.some((field) => field === name)) {
      delete next[flag];
    }
  }
  const assignment = next.assignment;
  if (
    assignment &&
    next.ownerId &&
    !(Array.isArray(assignment)
      ? assignment.some((item) => item.value === "operator")
      : assignment === "operator")
  ) {
    if (name === "ownerId") delete next.assignment;
    else delete next.ownerId;
  }
  if (single(next.purchaseStatus) === "no") {
    delete next.purchaseFrom;
    delete next.purchaseTo;
  }
  return next;
}

export function filterError(f: CustomerFilters) {
  if (f.document && (!/\d/.test(f.document) || !/^[\d\s()+./-]+$/.test(f.document)))
    return "Confira o CPF ou CNPJ.";
  if (f.phone && (!/\d/.test(f.phone) || !/^[\d\s()+./-]+$/.test(f.phone)))
    return "Confira o telefone.";
  if (f.ddd && !/^\d{1,2}$/.test(f.ddd)) return "Informe apenas os números do DDD.";
  if (f.crmCode && !/^\d{1,10}$/.test(f.crmCode)) return "O código CRM deve conter apenas números.";
  if (f.state && [f.state].flat().some((code) => !/^[A-Z]{2}$/.test(code)))
    return "Informe as duas letras da UF.";
  if (f.zipCode && !/^\d{1,8}$/.test(f.zipCode.replace(/[ .-]/g, "")))
    return "Informe de 1 a 8 dígitos do CEP.";
  if (f.stateRegistration && !/[a-z0-9]/i.test(f.stateRegistration))
    return "Confira a inscrição estadual ou o RG.";
  if (f.registeredFrom && f.registeredTo && f.registeredFrom > f.registeredTo)
    return "Confira o período de cadastro.";
  if (f.purchaseFrom && f.purchaseTo && f.purchaseFrom > f.purchaseTo)
    return "Confira o período de compras.";
}

export function selectCustomer(
  current: CustomerOption[],
  option: CustomerOption,
  multiple: boolean,
) {
  if (!multiple) return [option];
  return current.some((item) => item.id === option.id)
    ? current.filter((item) => item.id !== option.id)
    : [...current, option];
}

export function displayName(customer: CustomerOption) {
  return customer.name || customer.tradeName || customer.historicalNames[0] || "Nome indisponível";
}

export function place(customer: CustomerOption) {
  return [customer.city, customer.state].filter(Boolean).join("/");
}

export function shortName(customer: CustomerOption) {
  return customer.tradeName || displayName(customer);
}

export function customerLabels(selected: CustomerOption[]) {
  const counts = new Map<string, number>();
  const names = selected.map(shortName);
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return selected.map((item, index) => {
    const name = names[index];
    if (counts.get(name) === 1) return name;
    return [name, place(item), item.document, item.removed && "Cadastro removido"]
      .filter(Boolean)
      .join(" · ");
  });
}

export function selectionText(selected: CustomerOption[]) {
  if (!selected.length) return "Todos os clientes";
  if (selected.length === 1)
    return [displayName(selected[0]), place(selected[0]) || selected[0].document]
      .filter(Boolean)
      .join(" · ");
  const names = customerLabels(selected).slice(0, 2).join(", ");
  return names + (selected.length > 2 ? " e mais " + (selected.length - 2) : "");
}
