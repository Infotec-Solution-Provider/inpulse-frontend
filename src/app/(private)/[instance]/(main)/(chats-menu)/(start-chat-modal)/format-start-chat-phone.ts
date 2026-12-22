import { Formatter } from "@in.pulse-crm/utils";

export default function formatStartChatPhone(phone: string) {
  const digits = phone?.replace(/\D/g, "") ?? "";
  if (digits.length < 10 || digits.length > 13) return phone;
  try {
    return Formatter.phone(phone);
  } catch {
    return phone;
  }
}
