import ApiClient from "@/lib/sdk-local/api-client";
import { crmMutationConfig, type CrmRequestContext } from "@/lib/sdk-local/crm-request-context";

export interface HolidayValues {
  DATA: string | null;
  DESCRICAO: string | null;
}

export interface CrmHoliday extends HolidayValues {
  CODIGO: number;
}

export interface HolidayPage {
  data: CrmHoliday[];
  page: { current: number; totalRows: number };
}

const path = "/api/crm-catalogs/holidays";
const client = new ApiClient(process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002");
export const holidaysPerPage = 20;

const crmHolidaysService = {
  async list(page: number, context: CrmRequestContext, signal: AbortSignal): Promise<HolidayPage> {
    const result = await client.ax.get<HolidayPage>(path, {
      ...crmMutationConfig(context),
      signal,
      params: { page, perPage: holidaysPerPage, sortBy: "DATA", sortDirection: "asc" },
    });
    return result.data;
  },
  async create(values: RequiredHolidayValues, context: CrmRequestContext) {
    await client.ax.post(path, values, crmMutationConfig(context));
  },
  async update(
    id: number,
    changes: Partial<RequiredHolidayValues>,
    expected: HolidayValues,
    context: CrmRequestContext,
  ) {
    await client.ax.patch(`${path}/${id}`, { changes, expected }, crmMutationConfig(context));
  },
  async remove(id: number, expected: HolidayValues, context: CrmRequestContext) {
    await client.ax.delete(`${path}/${id}`, { ...crmMutationConfig(context), data: { expected } });
  },
};
type RequiredHolidayValues = { [K in keyof HolidayValues]: string };

export default crmHolidaysService;
