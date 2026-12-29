import { z } from "zod";
import type { EmailRecipient, Variables } from "./components/crm-email/types";
import { canFillCustomerField, type CustomerRegistrationAccess } from "./customer-edit-access";
import type { Customer, CustomerContactDetail } from "./sdk-local/types/customers.types";

export type EmailCustomer = Pick<
  Customer,
  "CODIGO" | "RAZAO" | "FANTASIA" | "COD_ERP" | "EMAIL" | "EMAIL2" | "CONTATO_MAIL"
>;

export interface EmailCustomerDetail {
  customer: EmailCustomer;
  contacts: Pick<CustomerContactDetail, "CODIGO" | "CLIENTE" | "NOME" | "EMAIL">[];
  registrationAccess?: CustomerRegistrationAccess | null;
}

export type AddressChoice = EmailRecipient & { key: string; origin: string };

const singleAddress = z.string().max(254).email();
export function validRecipientEmail(email: string) {
  return singleAddress.safeParse(email.trim()).success;
}

export function recipientVariables(customer: EmailCustomer | undefined, contact?: string | null) {
  const values: Variables = {};
  if (customer && customer.CODIGO > 0) {
    values.CODIGO_CLI = String(customer.CODIGO);
    if (customer.RAZAO?.trim()) values.RAZAO_SOCIAL = customer.RAZAO.trim();
    if (customer.COD_ERP?.trim()) values.CODIGO_ERP = customer.COD_ERP.trim();
  }
  if (contact?.trim()) values.CONTATO_MAIL = contact.trim();
  return values;
}

export function customerAddresses({ customer, contacts }: EmailCustomerDetail): AddressChoice[] {
  if (!(customer.CODIGO > 0)) return [];
  const choices: AddressChoice[] = [];
  const add = (raw: string | null, contact: string | null, origin: string, id: string) => {
    for (const item of raw?.split(/[,;\n]/) ?? []) {
      const email = item.trim().toLowerCase();
      if (!validRecipientEmail(email)) continue;
      const variables = recipientVariables(customer, contact);
      // A shared mailbox can belong to two different people. Keep both greetings selectable.
      if (
        choices.some(
          (c) => c.email === email && c.variables.CONTATO_MAIL === variables.CONTATO_MAIL,
        )
      )
        continue;
      choices.push({
        key: `customer:${customer.CODIGO}:${id}:${email}`,
        email,
        variables,
        label: [variables.CONTATO_MAIL, customer.RAZAO || customer.FANTASIA, `#${customer.CODIGO}`]
          .filter(Boolean)
          .join(" · "),
        origin,
      });
    }
  };
  add(customer.EMAIL, customer.CONTATO_MAIL, "E-mail principal", "EMAIL");
  add(customer.EMAIL2, customer.CONTATO_MAIL, "E-mail alternativo", "EMAIL2");
  for (const contact of contacts) {
    if (Number(contact.CLIENTE) !== customer.CODIGO) continue;
    add(contact.EMAIL, contact.NOME, "Contato", `contact:${contact.CODIGO}`);
  }
  return choices;
}

export type AddressDestination = "EMAIL" | "EMAIL2" | "CONTACT";

/** The attendance shortcut only fills empty slots. Existing addresses stay in the full editor. */
export function saveDestinations(detail: EmailCustomerDetail): AddressDestination[] {
  const { customer, registrationAccess: access } = detail;
  if (!access || !(customer.CODIGO > 0)) return [];
  const destinations: AddressDestination[] = [];
  for (const field of ["EMAIL", "EMAIL2"] as const) {
    if (
      customer[field] !== undefined &&
      !customer[field]?.trim() &&
      canFillCustomerField(access, customer[field])
    )
      destinations.push(field);
  }
  if (access.editContacts) destinations.push("CONTACT");
  return destinations;
}
