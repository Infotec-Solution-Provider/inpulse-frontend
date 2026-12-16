const checkedAt = "2026-12-02T12:00:00.000Z";
const evidenceAt = "2026-12-02T11:55:00.000Z";
const check = (status, reason, evidence) => ({ status, checkedAt, reason, evidenceAt: evidence });

export function healthFixture(environment, id) {
  const infotec = id === "infotec";
  return {
    tenant: { id, name: infotec ? "Infotec" : "Cliente" },
    database: infotec ? check("ok") : check("failed", "database_unreachable"),
    files: infotec
      ? {
          service: check("ok"),
          defaultStorage: check("ok"),
          agents: [{ id: 7, isDefault: true, process: check("ok"), readiness: check("ok") }],
        }
      : {
          service: check("failed", "SOURCE_NO_RESPONSE"),
          defaultStorage: check("unknown", "SOURCE_UNAVAILABLE"),
          agents: [],
        },
    whatsapp: {
      status: check("ok"),
      clients: [
        {
          id: 2,
          name: infotec
            ? environment === "production"
              ? "Comercial de produção"
              : "Comercial de homologação"
            : "Canal oficial",
          provider: infotec ? "REMOTE" : "WABA",
          phone: null,
          session: check("ok", infotec ? "ONGOING_SESSION" : "CLIENT_LOADED"),
          receive: check("ok", "RECENT_INBOUND", evidenceAt),
          send: !infotec
            ? check("ok", "RECENT_SEND_ACCEPTED", evidenceAt)
            : environment === "production"
              ? check("ok", "RECENT_RECEIPT_MESSAGE_TIME", evidenceAt)
              : check("unknown", "NO_RECENT_EVIDENCE"),
        },
      ],
    },
  };
}
