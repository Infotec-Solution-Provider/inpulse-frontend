export type EmailLocation = "INDIVIDUAL" | "CALL" | "WHATSAPP" | "CAMPAIGN";
export type Variables = Record<string, string>;
export type EmailRecipient = { email: string; variables: Variables; key?: string; label?: string };
export type Attachment = { name: string; content: string };
export type Content = {
  kind: "INDIVIDUAL" | "CAMPAIGN" | "TEST";
  name: string;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  html: string;
  attachments: Attachment[];
  excluded: string[];
  typeId?: number;
  location?: EmailLocation;
  expected?: string;
  variables?: Variables;
  recipients?: { email: string; variables: Variables }[];
};
export type EmailType = {
  id: number;
  description: string;
  subject: string;
  html: string;
  cc: string[];
  bcc: string[];
  editable: boolean;
  expected: string;
  hasAttachments: boolean;
  invalidCopies?: boolean;
};
export type EmailTemplate = Omit<EmailType, "hasAttachments"> & {
  active: boolean;
  locations: EmailLocation[];
  userIds: number[];
  blockedIds: number[];
  sectorIds: number[];
  profiles: string[];
  editorIds: number[];
  attachments: Attachment[];
  compatibilityWarning: boolean;
};
export type TemplateChanges = Partial<
  Omit<EmailTemplate, "id" | "expected" | "compatibilityWarning" | "invalidCopies">
>;
export type TemplateCatalog = {
  admin: boolean;
  templates: Pick<EmailTemplate, "id" | "description" | "active">[];
  users: { id: number; name: string; sectorId: number | null; profile: string; active: boolean }[];
  sectors: { id: number; name: string }[];
  profiles: string[];
};
export type Account = {
  id: string;
  scope: "GENERAL" | "INDIVIDUAL";
  version: number;
  fromEmail: string;
  fromName: string;
  active: boolean;
  host?: string;
  port?: number;
  username?: string;
};
export type Settings = {
  mode: "GENERAL" | "INDIVIDUAL" | null;
  version: number;
  accounts: Account[];
  individualOnly?: boolean;
  smtpEnabled?: boolean;
  senderSmtpEnabled?: boolean;
};
export type Preview = Omit<Content, "attachments"> & {
  template?: { html: string; subject: string };
  attachments: { name: string; bytes: number }[];
  token: string;
  total: number;
  sender: { email: string; name: string; id: string };
};
export type Job = {
  id: string;
  name: string;
  kind: string;
  state: string;
  version: number;
  fromEmail: string;
  deliveries?: {
    id: string;
    recipient: string;
    state: string;
    errorCode: string | null;
    attempt: number;
  }[];
};
export type ImporterRow = { CODIGO: number; EMAIL: string; ATIVO: string };
export type Importer = {
  supported: boolean;
  writable: boolean;
  maxLength: number;
  reason: string | null;
  data: ImporterRow[];
  page: number;
  hasNext: boolean;
};
