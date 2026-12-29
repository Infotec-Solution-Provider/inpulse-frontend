import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { customerAddresses, type EmailCustomerDetail } from "@/lib/email-recipients";
import AttendanceEmailWindow from "./attendance-email-window";

const { readCustomer, renderDialog } = vi.hoisted(() => ({
  readCustomer: vi.fn(),
  renderDialog: vi.fn(({ recipientPicker }: { recipientPicker: ReactNode }) => recipientPicker),
}));
vi.mock("@/app/auth-context", () => ({
  useAuthContext: () => ({ instance: "tenant-a", token: "test-token", user: { CODIGO: 1 } }),
}));
vi.mock("@/lib/services/customers.service", () => ({ default: {} }));
vi.mock("./crm-email/attendance", () => ({ EmailAttendanceDialog: renderDialog }));
vi.mock("./email-recipient-picker", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./email-recipient-picker")>()),
  useEmailCustomer: readCustomer,
}));

function render(detail: EmailCustomerDetail | null, observation?: string) {
  readCustomer.mockReturnValue({
    detail,
    choices: detail ? customerAddresses(detail) : [],
    loading: false,
    failed: false,
  });
  return renderToStaticMarkup(
    <AttendanceEmailWindow
      open
      instance="tenant-a"
      token="test-token"
      contextKey="123"
      location={observation ? "CALL" : "WHATSAPP"}
      customerId={detail?.customer.CODIGO ?? null}
      title="Atendimento"
      canSave
      onClose={vi.fn()}
      onSent={vi.fn()}
      observation={observation}
    />,
  );
}

const customer = {
  CODIGO: 42,
  RAZAO: "Solar Móveis",
  FANTASIA: null,
  EMAIL: "comercial@solar.example",
  EMAIL2: null,
  CONTATO_MAIL: "Estela",
  COD_ERP: "8003",
};

describe("E-mail durante o atendimento", () => {
  it("sugere o único destinatário e transmite a observação completa da finalização", () => {
    const observation = "Primeira linha\n  Observação interna.\nÚltima linha.";
    render({ customer, contacts: [] }, observation);
    expect(renderDialog.mock.calls.at(-1)?.[0]).toMatchObject({
      observation,
      recipient: {
        email: "comercial@solar.example",
        variables: { CONTATO_MAIL: "Estela", CODIGO_CLI: "42", CODIGO_ERP: "8003" },
      },
    });
  });
  it("exige escolha explícita entre dois destinatários", () => {
    const html = render({ customer: { ...customer, EMAIL2: "outro@solar.example" }, contacts: [] });
    expect(html).toContain("Escolha o destinatário");
    expect(renderDialog.mock.calls.at(-1)?.[0]).toMatchObject({ recipient: null });
  });
  it("oferece endereço avulso sem vínculo ou alteração automática da ficha", () => {
    const html = render(null);
    expect(html).toContain("E-mail do destinatário");
    expect(html).toContain("Buscar cliente no CRM");
    expect(html).not.toContain("Salvar na ficha");
    expect(renderDialog.mock.calls.at(-1)?.[0]).toMatchObject({ recipient: null });
  });
});
