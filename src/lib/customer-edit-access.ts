export interface CustomerRegistrationAccess {
  mode: "TOTAL" | "NULOS";
  editContacts: boolean;
  deleteContacts: boolean;
  admin: boolean;
}

/** Check the saved snapshot. Draft values must stay editable until the user saves. */
export function canFillCustomerField(
  access: CustomerRegistrationAccess | null | undefined,
  saved: unknown,
) {
  return access?.mode === "TOTAL" ||
    (access?.mode === "NULOS" && (saved == null || (typeof saved === "string" && saved.trim() === "")));
}
