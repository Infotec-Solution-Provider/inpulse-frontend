import type { ScheduleWindowInput, ScheduleWindow } from "@/lib/components/schedule-picker/window";
import { CustomersClient } from "@/lib/sdk-local";
import type { CrmRequestContext } from "@/lib/sdk-local/crm-request-context";

import type { CustomerLookupOption } from "@/lib/types/sdk-local.types";

const NEXT_PUBLIC_CUSTOMERS_URL = process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002";

interface StartTelephonyScheduleCallPayload {
	dialedPhone?: string;
}

interface TelephonyScheduleCallStatus {
	callId: string | null;
	scheduleId: number;
	state: "idle" | "dialing" | "answered" | "failed" | "ended";
	startedAt: string | null;
	endedAt: string | null;
	dialedPhone: string | null;
	errorReason: string | null;
}

export interface ScheduleAvailability {
  periods: { start: string; end: string }[];
  appointments: string[];
  dailyLimit: number;
  blockDailyLimit: boolean;
  individualDailyLimit?: number;
  individualDailyCounts?: Record<string, number>;
  holidays?: { date: string; description: string | null }[];
  blockHolidays?: boolean;
}

class FrontendCustomersService extends CustomersClient {
  public async scheduleWindow(input: ScheduleWindowInput, signal: AbortSignal) {
    const response = await this.ax.post<{ data: ScheduleWindow }>("/api/customers/schedules/window", input, { signal });
    return response.data.data;
  }

  public async scheduleAvailability(from: string, to: string): Promise<ScheduleAvailability> {
    const response = await this.ax.get('/api/customers/schedules/availability', { params: { from, to } });
    return response.data.data;
  }
	public async reportTelephonyCall(scheduleId: number, callId: string, state: "answered" | "ended" | "failed") {
		await this.ax.post(`/api/customers/schedules/telephony/${scheduleId}/call/end`, { callId, state });
	}

	public async startTelephonyScheduleCall(
		scheduleId: number,
		data: StartTelephonyScheduleCallPayload,
	) {
		const response = await this.ax.post<{
			message: string;
			data: TelephonyScheduleCallStatus;
		}>(`/api/customers/schedules/telephony/${scheduleId}/call/start`, data);

		return response.data.data;
	}

	public async getTelephonyScheduleCallStatus(scheduleId: number) {
		const response = await this.ax.get<{
			message: string;
			data: TelephonyScheduleCallStatus;
		}>(`/api/customers/schedules/telephony/${scheduleId}/call`);

		return response.data.data;
	}

	public async getCampaigns() {
		const response = await this.ax.get<{
			message: string;
			data: CustomerLookupOption[];
		}>(`/api/customers/campaigns`);

		return response.data.data;
	}

	public async getSegments(context?: CrmRequestContext) {
		return super.getSegments(context);
	}

	public async getOperators() {
		const response = await this.ax.get<{
			message: string;
			data: CustomerLookupOption[];
		}>(`/api/customers/operators`);

		return response.data.data;
	}
}

const customersService = new FrontendCustomersService(NEXT_PUBLIC_CUSTOMERS_URL);

export default customersService;

