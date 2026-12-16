import ApiClient from "@/lib/sdk-local/api-client";
import { crmMutationConfig, type CrmRequestContext } from "@/lib/sdk-local/crm-request-context";

export interface NamedHolidayDate {
  date: string;
  name: string | null;
}

interface ClosedDatesResponse {
  data: string[];
  namedDates?: NamedHolidayDate[];
  enabled: boolean;
  calendarSource?: "crm" | "whatsapp";
}

const client = new ApiClient(process.env.NEXT_PUBLIC_WHATSAPP_URL || "http://localhost:8005");
const path = "/api/whatsapp/parameter-settings/closed-dates";

const chatClosureDatesService = {
  async getClosedDates(signal: AbortSignal, context: CrmRequestContext) {
    const response = await client.ax.get<ClosedDatesResponse>(path, { ...crmMutationConfig(context), signal });
    return response.data;
  },
  async addClosedDate(date: string, context: CrmRequestContext, name?: string | null) {
    const body = name === undefined ? {} : { name };
    await client.ax.put(`${path}/${encodeURIComponent(date)}`, body, crmMutationConfig(context));
  },
  async removeClosedDate(date: string, context: CrmRequestContext) {
    await client.ax.delete(`${path}/${encodeURIComponent(date)}`, crmMutationConfig(context));
  },
};

export default chatClosureDatesService;
