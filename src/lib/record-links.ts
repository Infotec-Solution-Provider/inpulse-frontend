export type RecordReference =
  | { kind: "user" | "customer" | "whatsapp-contact"; id?: number | string | null }
  | { kind: "customer-contact"; id?: number | string | null; customerId?: number | string | null };

export function recordId(value: unknown): number | null {
  if (typeof value === "string" && /^[1-9]\d*$/.test(value)) value = Number(value);
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 2147483647
    ? value
    : null;
}

export function recordPath(instance: string, reference: RecordReference, fullCustomer = false): string | null {
  const id = recordId(reference.id);
  if (!instance || id === null) return null;
  const tenant = "/" + encodeURIComponent(instance);
  switch (reference.kind) {
    case "user": return `${tenant}/users/${id}`;
    case "customer": return `${tenant}/${fullCustomer ? "crm-customers" : "customers"}/${id}`;
    case "whatsapp-contact": return `${tenant}/contacts/${id}`;
    case "customer-contact": {
      const customer = recordId(reference.customerId);
      return customer === null ? null : `${tenant}/customers/${customer}/contacts/${id}`;
    }
  }
}

export function recordReturnPath(path: string | null | undefined, instance: string): string | null {
  const tenant = "/" + encodeURIComponent(instance);
  if (!instance || !path?.startsWith(tenant + "/")) return null;
  const parts = path.slice(tenant.length + 1).split("/");
  const [section, id, subpage, contact] = parts;
  if (recordId(id) === null) return null;
  if (parts.length === 2 && ["users", "customers", "crm-customers", "contacts"].includes(section)) return path;
  return parts.length === 4 && section === "customers" && subpage === "contacts" && recordId(contact) !== null ? path : null;
}
