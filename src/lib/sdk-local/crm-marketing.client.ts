import type {
  CatalogOrderKind,
  CatalogOrderSnapshot,
  CatalogOrderSave,
} from "./types/crm-marketing.types";
import axios, { type AxiosInstance, type AxiosRequestConfig } from "axios";
import type {
  CrmUnit,
  CrmUnitList,
  CrmUnitDetail,
  CrmInactivityWarning,
  CrmUnitCreate,
  CrmCampaignContext,
} from "./types/crm-units.types";
import type {
  CrmMarketingCatalog,
  CrmMarketingField,
  CrmMarketingRecord,
  CrmMarketingPage,
  CrmMarketingListParams,
  CrmMarketingPatch,
  CrmExceptionKind,
  CrmExceptionRecord,
  CrmSelectionCriteria,
  CrmCampaignConfiguration,
  CrmSelectionPreview,
  CrmOrdering,
  CrmOrderingSnapshot,
  LocalityOrdering,
  LocalityOrderingCommand,
  CrmOrderCriterion,
  CrmMarketingValue,
  CrmCampaignMember,
  CrmCampaignMemberOption,
  CrmCampaignMemberExpected,
  CampaignRepairPreview,
  CampaignRepairRoutine,
} from "./types/crm-marketing.types";
export type CrmResultAction<Code extends string | number> = {
  CODIGO: Code;
  NOME: string;
  DESCRICAO: string;
};
export interface CrmResultActions {
  supported: boolean;
  data: CrmResultAction<number>[];
  whatsapp: CrmResultAction<string>[];
}
/** Administrative writes deliberately have no authentication retry interceptor. */
export default class CrmMarketingClient {
  public readonly ax: AxiosInstance;
  private readonly root = "/api/marketing/crm";
  constructor(
    baseURL: string,
    private readonly token?: string,
    private readonly instance?: string,
  ) {
    this.ax = axios.create({
      baseURL,
      timeout: 30_000,
      headers: { "Content-Type": "application/json" },
      ...this.pinned(),
    });
  }
  private pinned(): AxiosRequestConfig & { skipAuthInjection: true; skipAuthRefresh: true } {
    return {
      headers: {
        ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
        ...(this.instance ? { "x-crm-instance": this.instance } : {}),
      },
      skipAuthInjection: true,
      skipAuthRefresh: true,
    };
  }
  async schema(catalog: CrmMarketingCatalog) {
    return (
      await this.ax.get<{ data: { fields: CrmMarketingField[] } }>(`${this.root}/${catalog}/schema`)
    ).data.data;
  }
  async repairCampaign(routine: CampaignRepairRoutine, customerId: number, revision?: string) {
    return (await this.ax.post<{ data: CampaignRepairPreview }>(
      `${this.root}/campaign-repair`, { routine, customerId, revision }, this.pinned(),
    )).data.data;
  }
  async units(): Promise<CrmUnitList> {
    return (await this.ax.get<CrmUnitList>(`${this.root}/units`, this.pinned())).data;
  }
  async unit(id: number): Promise<CrmUnitDetail> {
    return (
      await this.ax.get<CrmUnitDetail>(
        `${this.root}/units/${encodeURIComponent(id)}`,
        this.pinned(),
      )
    ).data;
  }
  async inactivityWarning(id: number, signal: AbortSignal) {
    const { data } = await this.ax.get<{ data: CrmInactivityWarning }>(
      `${this.root}/units/${encodeURIComponent(id)}/inactivity-warning`, { ...this.pinned(), signal },
    );
    return data.data;
  }
  async saveInactivityWarning(id: number, days: number, expectedDays: number | null) {
    const { data } = await this.ax.put<{ data: CrmInactivityWarning }>(
      `${this.root}/units/${encodeURIComponent(id)}/inactivity-warning`, { days, expectedDays }, this.pinned(),
    );
    return data.data;
  }
  async campaignContext(id: number): Promise<CrmCampaignContext> {
    return (
      await this.ax.get<{ data: CrmCampaignContext }>(
        `${this.root}/campaigns/${encodeURIComponent(id)}/context`,
        this.pinned(),
      )
    ).data.data;
  }
  async createUnit(data: CrmUnitCreate) {
    return (
      await this.ax.post<{ data: { CODIGO: number } }>(`${this.root}/units`, data, this.pinned())
    ).data.data;
  }
  async patchUnit(
    id: number,
    changes: { DESCRICAO?: string; INATIVOS_RECENTES?: number; INATIVOS_ANTIGOS?: number },
    expected: CrmUnit,
  ) {
    const snapshot = {
      CODIGO: expected.CODIGO,
      DESCRICAO: expected.DESCRICAO,
      INATIVOS_RECENTES: expected.INATIVOS_RECENTES,
      INATIVOS_ANTIGOS: expected.INATIVOS_ANTIGOS,
    };
    return (
      await this.ax.patch<{ data: CrmUnit }>(
        `${this.root}/units/${encodeURIComponent(id)}`,
        { changes, expected: snapshot },
        this.pinned(),
      )
    ).data.data;
  }
  async list(catalog: CrmMarketingCatalog, params: CrmMarketingListParams = {}) {
    return (
      await this.ax.get<CrmMarketingPage<CrmMarketingRecord>>(`${this.root}/${catalog}`, { params })
    ).data;
  }
  async detail(catalog: CrmMarketingCatalog, id: number) {
    return (
      await this.ax.get<{ data: CrmMarketingRecord }>(
        `${this.root}/${catalog}/${encodeURIComponent(id)}`,
      )
    ).data.data;
  }
  async create(catalog: CrmMarketingCatalog, data: Record<string, CrmMarketingValue>) {
    return (
      await this.ax.post<{ data: CrmMarketingRecord }>(
        `${this.root}/${catalog}`,
        data,
        this.pinned(),
      )
    ).data.data;
  }
  async patch(catalog: CrmMarketingCatalog, id: number, data: CrmMarketingPatch) {
    return (
      await this.ax.patch<{ data: CrmMarketingRecord }>(
        `${this.root}/${catalog}/${encodeURIComponent(id)}`,
        data,
        this.pinned(),
      )
    ).data.data;
  }
  async remove(
    catalog: CrmMarketingCatalog,
    id: number,
    expected: Record<string, CrmMarketingValue>,
  ) {
    await this.ax.delete(`${this.root}/${catalog}/${encodeURIComponent(id)}`, {
      ...this.pinned(),
      data: { expected },
    });
  }
  async actions() {
    return (await this.ax.get<CrmResultActions>(`${this.root}/results/actions`, this.pinned())).data;
  }
  async options(
    kind: "units" | "groups" | "segments" | "origins" | "operators" | "cities" | "states",
    search = "",
    page = 1,
  ) {
    return (
      await this.ax.get<{
        data: { id: string; label: string | null }[];
        page: { current: number; hasNext: boolean };
        supported: boolean;
      }>(`${this.root}/options/${kind}`, { params: { search, page, perPage: 30 } })
    ).data;
  }
  async exceptions(
    kind: CrmExceptionKind,
    params: { page?: number; perPage?: number; search?: string } = {},
  ) {
    return (
      await this.ax.get<CrmMarketingPage<CrmExceptionRecord>>(`${this.root}/exceptions/${kind}`, {
        params,
      })
    ).data;
  }
  async createException(kind: CrmExceptionKind, data: CrmExceptionRecord) {
    return (
      await this.ax.post<{ data: CrmExceptionRecord }>(
        `${this.root}/exceptions/${kind}`,
        data,
        this.pinned(),
      )
    ).data.data;
  }
  async inspectException(kind: CrmExceptionKind, data: CrmExceptionRecord) {
    return (
      await this.ax.post<{ data: CrmExceptionRecord[] }>(
        `${this.root}/exceptions/${kind}/inspect`,
        data,
        this.pinned(),
      )
    ).data.data;
  }
  async patchException(
    kind: CrmExceptionKind,
    changes: CrmExceptionRecord,
    expected: CrmExceptionRecord,
  ) {
    return (
      await this.ax.patch<{ data: CrmExceptionRecord }>(
        `${this.root}/exceptions/${kind}`,
        { changes, expected },
        this.pinned(),
      )
    ).data.data;
  }
  async removeException(kind: CrmExceptionKind, expected: CrmExceptionRecord) {
    await this.ax.delete(`${this.root}/exceptions/${kind}`, {
      ...this.pinned(),
      data: { expected },
    });
  }
  async configuration(id: number) {
    return (
      await this.ax.get<{ data: CrmCampaignConfiguration }>(
        `${this.root}/campaigns/${encodeURIComponent(id)}/configuration`,
      )
    ).data.data;
  }
  async campaignMembers(id: number) {
    return (
      await this.ax.get<{ data: CrmCampaignMember[] }>(
        `${this.root}/campaigns/${encodeURIComponent(id)}/members`,
        this.pinned(),
      )
    ).data;
  }
  async campaignMemberOptions(id: number, search = "", page = 1) {
    return (
      await this.ax.get<{
        data: CrmCampaignMemberOption[];
        page: { current: number; hasNext: boolean };
      }>(`${this.root}/campaigns/${encodeURIComponent(id)}/members/options`, {
        ...this.pinned(),
        params: { search, page, perPage: 20 },
      })
    ).data;
  }
  async addCampaignMember(id: number, data: { CODIGO?: number; OPERADOR: number }) {
    return (
      await this.ax.post<{ data: CrmCampaignMember }>(
        `${this.root}/campaigns/${encodeURIComponent(id)}/members`,
        data,
        this.pinned(),
      )
    ).data;
  }
  async removeCampaignMember(id: number, linkId: number, expected: CrmCampaignMemberExpected) {
    await this.ax.delete(
      `${this.root}/campaigns/${encodeURIComponent(id)}/members/${encodeURIComponent(linkId)}`,
      { ...this.pinned(), data: { expected } },
    );
  }
  async preview(criteria: CrmSelectionCriteria) {
    return (
      await this.ax.post<{ data: CrmSelectionPreview }>(
        `${this.root}/selection/preview`,
        { criteria },
        this.pinned(),
      )
    ).data.data;
  }
  async configure(
    id: number,
    criteria: CrmSelectionCriteria,
    expected: Pick<CrmCampaignConfiguration, "SQL_CAMPANHA" | "GERADO_LISTA">,
  ) {
    return (
      await this.ax.patch<{ data: CrmCampaignConfiguration }>(
        `${this.root}/campaigns/${encodeURIComponent(id)}/configuration`,
        { criteria, expected },
        this.pinned(),
      )
    ).data.data;
  }
  async ordering() {
    return (await this.ax.get<CrmOrdering>(`${this.root}/ordering`)).data;
  }
  async localityOrdering(command?: LocalityOrderingCommand) {
    const path = `${this.root}/ordering/localities`;
    return (command
      ? await this.ax.post<LocalityOrdering>(path, command)
      : await this.ax.get<LocalityOrdering>(path)).data;
  }
  async saveOrdering(
    criteria: CrmOrderCriterion[],
    expected: CrmOrderingSnapshot,
    cityMode?: "S" | "N",
  ) {
    return (
      await this.ax.patch<CrmOrdering>(
        `${this.root}/ordering`,
        { criteria, expected, ...(cityMode ? { cityMode } : {}) },
        this.pinned(),
      )
    ).data;
  }
  async catalogOrdering(kind: CatalogOrderKind, scope = kind === "cities" ? "national" : "all") {
    return (
      await this.ax.get<CatalogOrderSnapshot>(`/api/crm/catalog-ordering/${kind}`, {
        params: { scope },
      })
    ).data;
  }
  async saveCatalogOrdering(kind: CatalogOrderKind, data: CatalogOrderSave) {
    return (
      await this.ax.put<CatalogOrderSnapshot>(
        `/api/crm/catalog-ordering/${kind}`,
        data,
        this.pinned(),
      )
    ).data;
  }
}
