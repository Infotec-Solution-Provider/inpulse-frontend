import { createContext, useSyncExternalStore } from "react";
import type { CatalogRecord } from "../../src/lib/crm-catalogs-form";
import type {
  CrmUserCatalogName,
  CrmUserRegistrationField,
  CrmUserRegistrationDetail,
  CrmUserGroupMember,
} from "../../src/lib/sdk-local/types/crm-users.types";
import type { CrmRequestContext } from "../../src/lib/sdk-local/crm-request-context";
const params = new URLSearchParams(location.search);
export const finishResults = [
  { id: 1, name: "Finalizado", COD_ACAO: 1 },
  { id: 2, name: "Reagendar", COD_ACAO: 2 },
  { id: 3, name: "Outro reagendamento", COD_ACAO: 2 },
];
let auth = {
  instance: "tenant-a",
  token: "token-a",
  user: { CODIGO: 7, NIVEL: params.has("operator") ? "OPERADOR" : "ADMIN" },
};
let snapshot = JSON.stringify(auth);
const listeners = new Set<() => void>();
export function switchAuth(instance: string, token: string, actorId = auth.user.CODIGO) {
  auth = { ...auth, instance, token, user: { ...auth.user, CODIGO: actorId } };
  snapshot = JSON.stringify(auth);
  for (const listener of listeners) listener();
}
export function useAuthContext() {
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => snapshot,
  );
  return auth;
}
const validityAvailable = !params.has("legacy-access");
const fields: CrmUserRegistrationField[] = [
  {
    name: "NOME",
    label: "Nome",
    type: "text",
    group: "Identificação",
    nullable: false,
    maxLength: 50,
    requiredOnCreate: true,
  },
  { name: "AVATAR_ID", label: "Avatar", type: "number", group: "Identificação", nullable: true },
  {
    name: "LOGIN",
    label: "Login",
    type: "text",
    group: "Acesso",
    nullable: false,
    maxLength: 35,
    requiredOnCreate: true,
  },
  {
    name: "SENHA",
    label: "Senha",
    type: "password",
    group: "Acesso",
    nullable: false,
    maxLength: 50,
    requiredOnCreate: true,
  },
  {
    name: "NIVEL",
    label: "Perfil de acesso",
    type: "select",
    group: "Acesso",
    nullable: false,
    options: ["ADMIN", "ATIVO", "EXTERNO"],
    requiredOnCreate: true,
  },
  {
    name: "ATIVO",
    label: "Ativo",
    type: "select",
    group: "Acesso",
    nullable: true,
    options: ["SIM", "NAO"],
  },
  { name: "SETOR", label: "Código do setor", type: "number", group: "Organização", nullable: true },
  {
    name: "DESATIVAR_EXIBICAO_WHATS",
    label: "Ocultar nas listas de WhatsApp (0 ou 1)",
    type: "number",
    group: "Organização",
    nullable: true,
  },
  {
    name: "EMAIL",
    label: "E-mail",
    type: "text",
    group: "Comunicação",
    nullable: true,
    maxLength: 100,
  },
];
if (params.has("full")) {
  fields.push(
    { name: "NOME_EXIBICAO", label: "Nome de exibição", type: "text", group: "Identificação", nullable: true },
    { name: "CADASTRO", label: "Cadastro", type: "select", options: ["TOTAL","NULOS"], group: "Permissões CRM", nullable: true },
    { name: "VISUALIZA_COMPRAS", label: "Visualizar compras", type: "select", options: ["SIM","NAO"], group: "Permissões CRM", nullable: true },
    { name: "EDITA_CONTATOS", label: "Editar", type: "select", options: ["SIM","NAO"], group: "Permissões CRM", nullable: true },
    { name: "EXPIRA_EM", label: "Validade anterior", type: "date", group: "Acesso", nullable: true },
    { name: "LIGA_REPRESENTANTE", label: "Representantes", type: "select", options: ["SIM","NAO"], group: "Telefonia", nullable: true },
    { name: "LIGA_REPRESENTANTE_DIAS", label: "Dias", type: "number", group: "Telefonia", nullable: true },
    { name: "CODEC", label: "Codec", type: "text", group: "Telefonia", nullable: true },
    { name: "CODTELEFONIA", label: "Código", type: "text", group: "Telefonia", nullable: true },
    { name: "LIMITE_DIARIO_AGENDAMENTO", label: "Limite", type: "number", group: "Agendamento", nullable: true },
    { name: "WHATSAPP", label: "WhatsApp", type: "text", group: "WhatsApp", nullable: true },
  );
  if (validityAvailable) fields.push(
    { name: "EXCLUI_CONTATOS", label: "Excluir", type: "select", options: ["SIM","NAO"], group: "Permissões CRM", nullable: true },
    { name: "ALTERA_SENHA", label: "Senha própria", type: "select", options: ["SIM","NAO"], group: "Permissões CRM", nullable: true },
  );
}
const shift = {
  CODIGO: 1,
  DESCRICAO: "Noturno",
  HORARIO_1: "SIM",
  ENTRADA_1: "23:30:00",
  SAIDA_1: "04:15:00",
  HORARIO_2: null,
  ENTRADA_2: "-838:59:59",
  SAIDA_2: null,
  HORARIO_3: "NAO",
  ENTRADA_3: null,
  SAIDA_3: null,
};
const rows: Record<CrmUserCatalogName, CatalogRecord[]> = {
  "user-groups": [{ CODIGO: 1, DESCRICAO: "Equipe inicial" }],
  shifts: [shift, { ...shift, CODIGO: 2, DESCRICAO: "Diurno" }],
  "pause-reasons": [
    { CODIGO: 1, DESCRICAO: "Pausa inicial", TEMPO_MAX_SEG: 0, PRODUTIVIDADE: "SIM" },
  ],
  "sales-types": [
    {
      ID: "0001",
      NOME: "Venda inicial",
      PAGAMENTO: "1.50",
      ID_COUNT: params.has("duplicate") ? 2 : 1,
    },
  ],
};
interface State {
  rows: typeof rows;
  detail: CrmUserRegistrationDetail;
  members: CrmUserGroupMember[];
  writes: {
    operation: string;
    catalog?: string;
    id?: string | number;
    data: unknown;
    context: CrmRequestContext;
  }[];
  reads: string[];
  failure: string;
  delay: number;
  readDelay: number;
  shift: number | null;
  saved: number;
  uploads: number;
  closed: number;
  finishes: { resultId: number; scheduleDate: string | null }[];
  finishRequests: { operationId: string; finishedAt: string }[];
  finishFailure: number;
  finishStatus: "applied" | "not_confirmed";
  finishChecks: string[];
  blockHolidays: boolean;
  holidays: { date: string; description: string | null }[];
}
declare global {
  interface Window {
    userTest: State;
  }
}
window.userTest = {
  rows,
  detail: {
    record: {
      CODIGO: 42,
      NOME: "Maria",
      LOGIN: "maria",
      NIVEL: "ADMIN",
      ATIVO: "SIM",
      SETOR: 0,
      DESATIVAR_EXIBICAO_WHATS: 0,
      ...(params.has("full") ? {CODEC:"0,15", LIGA_REPRESENTANTE: "NAO", LIGA_REPRESENTANTE_DIAS: 60, WHATSAPP:"antigo"} : {}),
      EMAIL: params.has("full") ? "operador@example.invalid" : null,
      AVATAR_ID: null,
    },
    version: "opaque-v1",
    fields,
    validityAvailable,
  },
  members: [],
  writes: [],
  reads: [],
  failure: "",
  delay: 0,
  readDelay: 0,
  shift: 0,
  saved: 0,
  uploads: 0,
  closed: 0,
  finishes: [],
  finishRequests: [],
  finishFailure: 0,
  finishStatus: "not_confirmed",
  finishChecks: [],
  blockHolidays: params.get("holidays") === "blocked",
  holidays: params.has("holidays") ? [
    { date: "2026-12-25", description: "Natal" },
    { date: "2026-12-26", description: "Recesso natalino" },
  ] : [],
};
const state = window.userTest;
export const AuthContext = createContext(auth);
const app = {
  closeModal: () => {
    state.closed += 1;
  },
};
export const AppContext = createContext(app);
export function useAppContext() {
  return app;
}
const whatsapp = {
  loaded: true,
  parameters: { feature_crm_email_enabled: params.has("full") ? "true" : "false", feature_crm_users_enabled: new URLSearchParams(location.search).has("flags-off") ? "false" : "true" },
  currentChat: { id: 42 },
  wppApi: {
    current: {
      setAuth() {},
      async getResults() {
        return finishResults;
      },
    },
  },
  async finishChat(_chatId: number, resultId: number, scheduleDate: Date | null) {
    state.finishes.push({ resultId, scheduleDate: scheduleDate?.toISOString() ?? null });
  },
};
export const WhatsappContext = createContext(whatsapp);
export function useWhatsappContext() {
  return whatsapp;
}
export function useUsersContext() {
  return {
    modal: true,
    createUser() { throw new Error("Basic user write not configured in this read fixture"); },
    updateUser() { throw new Error("Basic user write not configured in this read fixture"); },
    sectors: [{ id: 2, name: "Atendimento" }],
    closeModal: () => {
      state.closed += 1;
    },
    loadUsers: () => {
      state.saved += 1;
    },
  };
}
const copy = <T>(data: T): T => structuredClone(data);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function fail() {
  if (!state.failure) return;
  if (state.failure === "network") throw new Error("timeout");
  throw new Error("Recarregue os dados atuais.", {
    cause: {
      response: {
        status: state.failure === "unknown" ? 503 : 409,
        data: {
          code: state.failure === "in-use" ? "CRM_CATALOG_IN_USE" : "CRM_CATALOG_CHANGED",
          message: "O registro foi alterado ou possui vínculos. Recarregue os dados.",
          ...(state.failure === "unknown" ? { outcome: "UNKNOWN" } : {}),
        },
      },
    },
  });
}
async function write(
  operation: string,
  data: unknown,
  context: CrmRequestContext,
  catalog?: string,
  id?: string | number,
) {
  state.writes.push(copy({ operation, data, context, catalog, id }));
  await wait(state.delay);
  fail();
}
export const customersService = {
  setAuth() {},
  async scheduleAvailability(from: string, to: string) {
    return {
      periods: [{ start: "08:00", end: "18:00" }],
      appointments: [],
      dailyLimit: 0,
      blockDailyLimit: false,
      blockHolidays: state.blockHolidays,
      holidays: state.holidays.filter(({ date }) => date >= from && date <= to),
    };
  },
  async getCallSatisfaction() {
    return { required: false, questions: [] };
  },
};
let access = {
  status: params.has("exempt") ? "exempt" : params.has("pending") ? "pending" : "none",
  date: params.has("pending") ? "2020-02-01" : null,
  version: "access-v1",
};
export const operatorSettings = {
  async getAccess() { state.reads.push("access"); return copy(access); },
  async saveAccess(userId: number, input: { action: string; date: string | null }, context: CrmRequestContext) {
    await write("access", input, context, undefined, userId);
    access = { date: input.date, status: input.date === null ? "none" : input.date === "2020-02-01" ? "expired" : "valid", version: "access-v2" };
    return copy(access);
  },
  async getFilters(){
    return {available:{ddd:true,states:true},ddd:[51],states:["RS"],version:"v1"};
  },
  async saveFilters(userId:number, changes:object, version:string, context:CrmRequestContext){
    await write("filters",{changes,version},context,undefined,userId);
    return {...await operatorSettings.getFilters(), ...changes, version:"v2"};
  },
  async getEmail(){
    return {account:null, mode:"INDIVIDUAL", signatureSupported:true, typesSupported:true,
      types:[{id:1,description:"Boas-vindas"}],typeIds:[],signature:null};
  },
  async saveEmailAccount(userId:number, input:{password?:string}, context:CrmRequestContext){
    const {password,...data}=input;
    await write("smtp",{...data,passwordEntered:!!password},context,undefined,userId);
    return {account:{...data,version:1,hasPassword:true},mode:"INDIVIDUAL"};
  },
};
export const filesService = {
  getFileDownloadUrl: (id: number) => `/files/${id}`,
  uploadBrowserFile: async () => {
    state.uploads += 1;
    return { id: 77 };
  },
};
const deactivationCustomer = { id: 10, name: "Cliente Alfa", erp: "00010", active: true };
const nextSchedule = { id: 55, customerId: 10, campaignId: 2, campaign: "Renovação", scheduledAt: "2026-12-17 14:00:00" };
let deactivationReceipt: import("../../src/lib/sdk-local/types/user-deactivation.types").DeactivationReceipt | null = null;
let reviewed = false;
let erpConfirmed = false;
export const crmUsersService = {
  async previewDeactivation() {
    state.reads.push("deactivation-preview");
    return {
      version: "deactivation-v1", active: state.detail.record.ATIVO === "SIM",
      customers: [deactivationCustomer], loyaltyCount: 1,
      next: [nextSchedule], review: [{ ...nextSchedule, id: 56 }], returning: [],
      blocked: new URLSearchParams(location.search).has("deactivation-blocked") ? [55] : [],
      activeCall: false, options: [{ campaignId: 2, id: 43, name: "João" }],
    };
  },
  async deactivate(
    operatorId: number,
    input: { operationId: string; decisions: import("../../src/lib/sdk-local/types/user-deactivation.types").DeactivationDecision[] },
    context: CrmRequestContext,
  ) {
    await write("deactivate", input, context, undefined, operatorId);
    state.detail.record.ATIVO = "NAO";
    deactivationReceipt = { operationId: input.operationId, operatorId, loyaltyCount: 1,
      decisions: input.decisions, pendingReview: 1, erpCustomers: [deactivationCustomer] };
    return deactivationReceipt;
  },
  async deactivationReview(operatorId: number, _context: CrmRequestContext, operationId?: string) {
    if (params.has("deactivation-history")) {
      const cases = [
        { operationId: "12345678-0000-4000-8000-000000000001", createdAt: "2026-12-30 11:44:00" },
        { operationId: "87654321-0000-4000-8000-000000000002", createdAt: "2026-12-21 01:15:00" },
      ];
      const receipt = { operationId: operationId ?? cases[0].operationId, operatorId, loyaltyCount: 0,
        decisions: [], pendingReview: 0, erpCustomers: [] };
      return { receipt, cases, items: [], options: [], erpConfirmed: false };
    }
    if (!deactivationReceipt) return null;
    return { receipt: deactivationReceipt, items: [{ ...nextSchedule, id: 56, resolved: reviewed,
      alreadyResolved: false, blocked: false, version: "review-v1" }],
      cases: [{ operationId: deactivationReceipt.operationId, createdAt: "2026-12-30 11:44:00" }],
      options: [], erpConfirmed };
  },
  async resolveDeactivationSchedule(userId: number, input: unknown, context: CrmRequestContext) {
    await write("deactivation-review", input, context, undefined, userId);
    reviewed = true;
  },
  async confirmDeactivationErp(userId: number, operationId: string, context: CrmRequestContext) {
    await write("deactivation-erp", operationId, context, undefined, userId);
    erpConfirmed = true;
  },
  setAuth() {},
  async list(catalog: CrmUserCatalogName, filters: Record<string, unknown>) {
    state.reads.push(catalog);
    let data = copy(rows[catalog]);
    if (filters.DESCRICAO || filters.NOME)
      data = data.filter((row) =>
        String(row.DESCRICAO ?? row.NOME)
          .toLowerCase()
          .includes(String(filters.DESCRICAO ?? filters.NOME).toLowerCase()),
      );
    if (filters.CODIGO !== undefined || filters.ID !== undefined)
      data = data.filter(
        (row) => String(row.CODIGO ?? row.ID) === String(filters.CODIGO ?? filters.ID),
      );
    await wait(state.readDelay);
    return { data, page: { totalRows: data.length, current: 1 } };
  },
  async get(catalog: CrmUserCatalogName, id: string | number) {
    return { data: copy(rows[catalog].find((row) => (row.CODIGO ?? row.ID) === id)!) };
  },
  async create(catalog: CrmUserCatalogName, data: CatalogRecord, context: CrmRequestContext) {
    await write("create", data, context, catalog);
    const record = { ...rows[catalog][0], ...(catalog === "sales-types" ? { ID: "22" } : { CODIGO: 22 }), ...data };
    rows[catalog].push(record);
    return { data: record };
  },
  async update(
    catalog: CrmUserCatalogName,
    id: string | number,
    changes: CatalogRecord,
    expected: CatalogRecord,
    context: CrmRequestContext,
  ) {
    await write("update", { changes, expected }, context, catalog, id);
    const row = rows[catalog].find((row) => (row.CODIGO ?? row.ID) === id)!;
    Object.assign(row, changes);
    return { data: row };
  },
  async remove(
    catalog: CrmUserCatalogName,
    id: string | number,
    expected: CatalogRecord,
    context: CrmRequestContext,
  ) {
    await write("delete", { expected }, context, catalog, id);
    rows[catalog].splice(
      rows[catalog].findIndex((row) => (row.CODIGO ?? row.ID) === id),
      1,
    );
  },
  async listMembers() {
    state.reads.push("members");
    return { data: copy(state.members) };
  },
  async lookupUsers() {
    return {
      data: [
        { CODIGO: 42, NOME: "Maria", ATIVO: "SIM" },
        { CODIGO: 43, NOME: "João", ATIVO: "SIM" },
      ],
      page: { totalRows: 2 },
    };
  },
  async addMember(
    groupId: number,
    data: { CODIGO?: number; OPERADOR: number },
    context: CrmRequestContext,
  ) {
    await write("add-member", data, context, "user-groups", groupId);
    const row = { ...data, CODIGO: data.CODIGO ?? 55, GRUPO: groupId, OPERADOR_NOME: "João", OPERADOR_ATIVO: "SIM" };
    state.members.push(row);
    return { data: row };
  },
  async removeMember(
    groupId: number,
    id: number,
    expected: { OPERADOR: number | null },
    context: CrmRequestContext,
  ) {
    await write("remove-member", { expected }, context, "user-groups", id);
    state.members.splice(
      state.members.findIndex((member) => member.CODIGO === id),
      1,
    );
  },
  async getUserShift(userId: number) {
    return { data: { CODIGO: userId, HORARIO: state.shift } };
  },
  async setShift(
    userId: number,
    target: number | null,
    expected: { HORARIO: number | null },
    context: CrmRequestContext,
  ) {
    await write("set-shift", { HORARIO: target, expected }, context, undefined, userId);
    state.shift = target;
    return { data: { CODIGO: userId, HORARIO: target } };
  },
  async registrationSchema() {
    state.reads.push("registration-schema");
    return { data: { fields: copy(fields), validityAvailable } };
  },
  async getRegistration(userId: number) {
    state.reads.push("registration");
    const detail = copy(state.detail);
    await wait(state.readDelay);
    return { data: { ...detail, record: { ...detail.record, CODIGO: userId } } };
  },
  async createRegistration(data: CatalogRecord, context: CrmRequestContext) {
    await write("create-registration", data, context);
    const record = { ...data };
    delete record.SENHA;
    state.detail = { record: { ...record, CODIGO: 70 }, version: "opaque-v2", fields, validityAvailable };
    return { data: copy(state.detail) };
  },
  async updateRegistration(
    userId: number,
    changes: CatalogRecord,
    version: string,
    context: CrmRequestContext,
  ) {
    await write("update-registration", { changes, version }, context, undefined, userId);
    const record = { ...changes };
    delete record.SENHA;
    state.detail = {
      ...state.detail,
      record: { ...state.detail.record, ...record },
      version: "opaque-v2",
    };
    return { data: copy(state.detail) };
  },
};
