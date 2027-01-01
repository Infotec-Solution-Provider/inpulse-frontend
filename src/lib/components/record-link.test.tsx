import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RecordLink from "./record-link";
import type { RecordReference } from "@/lib/record-links";

const session = vi.hoisted(() => ({
  instance: "homolog", user: { NIVEL: "ADMIN" }, impersonating: false,
  parameters: { disable_contacts_crud: "false" },
}));
vi.mock("@/app/auth-context", () => ({ useAuthContext: () => session }));
vi.mock("@/app/(private)/[instance]/whatsapp-context", () => ({ useWhatsappContext: () => session }));

function render(reference: RecordReference, adminOnly = false) {
  return renderToStaticMarkup(<RecordLink reference={reference} adminOnly={adminOnly}>Nome</RecordLink>);
}

describe("Atalhos de cadastro", () => {
  beforeEach(() => {
    session.user.NIVEL = "ADMIN";
    session.impersonating = false;
    session.parameters.disable_contacts_crud = "false";
  });

  it.each(["user", "customer", "whatsapp-contact", "customer-contact"] as const)(
    "abre %s como diálogo sem endereço de navegação", (kind) => {
      const html = render({ kind, id: "17", customerId: 8 });
      expect(html).toMatch(/^<button type="button" aria-haspopup="dialog"[^>]*>Nome<\/button>$/);
      expect(html).not.toContain("href=");
      session.impersonating = true;
      expect(render({ kind, id: 17, customerId: 8 })).toBe("Nome");
      session.impersonating = false;
      session.user.NIVEL = "EXTERNO";
      expect(render({ kind, id: 17, customerId: 8 })).toBe("Nome");
    },
  );

  it("exige o cliente do contato CRM e códigos válidos", () => {
    expect(render({ kind: "customer-contact", id: 17 })).toBe("Nome");
    expect(render({ kind: "customer-contact", id: 17, customerId: 0 })).toBe("Nome");
    expect(render({ kind: "customer", id: "1/2" })).toBe("Nome");
  });

  it("respeita perfis, contatos exclusivos e o bloqueio de contatos WhatsApp", () => {
    session.user.NIVEL = "AMBOS";
    expect(render({ kind: "user", id: 17 })).toBe("Nome");
    expect(render({ kind: "whatsapp-contact", id: 17 }, true)).toBe("Nome");
    expect(render({ kind: "whatsapp-contact", id: 17 })).toContain("<button");
    session.parameters.disable_contacts_crud = "true";
    expect(render({ kind: "whatsapp-contact", id: 17 })).toBe("Nome");
    expect(render({ kind: "customer-contact", id: 17, customerId: 8 })).toContain("<button");
  });
});
