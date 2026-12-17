export const customerSearchColumns = ["all", "name", "phone", "document", "customerCode", "erpCode"] as const;
export type CustomerSearchColumn = (typeof customerSearchColumns)[number];
export const conversationSearchColumns = [...customerSearchColumns, "customer", "message"] as const;
export type ConversationSearchColumn = (typeof conversationSearchColumns)[number];

export const searchColumnLabels: Record<ConversationSearchColumn, string> = {
  all: "Todos os campos",
  name: "Nome",
  phone: "Telefone",
  document: "CPF/CNPJ",
  customerCode: "Código do cliente",
  erpCode: "Código ERP",
  customer: "Cadastro do cliente",
  message: "Mensagem ou descrição",
};

export const matchLabels = {
  contactName: "Nome do contato",
  groupName: "Nome do grupo",
  legalName: "Razão social",
  tradeName: "Nome fantasia",
  phone: searchColumnLabels.phone,
  document: searchColumnLabels.document,
  customerCode: searchColumnLabels.customerCode,
  erpCode: searchColumnLabels.erpCode,
  message: "Última mensagem",
  scheduleDescription: "Descrição do agendamento",
};

export type SearchMatch = keyof typeof matchLabels;
