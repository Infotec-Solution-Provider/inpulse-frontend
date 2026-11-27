import ApiClient from "@/lib/sdk-local/api-client";

const client = new ApiClient(process.env.NEXT_PUBLIC_WHATSAPP_URL || "http://localhost:8005");
const path = "/api/whatsapp/parameter-settings/closed-dates";

const chatClosureDatesService = {
  async getClosedDates(signal?: AbortSignal) {
    const response = await client.ax.get<{ data: string[]; enabled: boolean }>(path, { signal });
    return response.data;
  },
  async addClosedDate(date: string) {
    await client.ax.put(`${path}/${encodeURIComponent(date)}`);
  },
  async removeClosedDate(date: string) {
    await client.ax.delete(`${path}/${encodeURIComponent(date)}`);
  },
};

export default chatClosureDatesService;
