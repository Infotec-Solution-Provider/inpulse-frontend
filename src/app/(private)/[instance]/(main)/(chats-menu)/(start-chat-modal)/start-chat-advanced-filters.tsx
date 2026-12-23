import { useState } from "react";
import {
  Autocomplete,
  Box,
  Checkbox,
  DialogActions,
  DialogContent,
  FormControlLabel,
  MenuItem,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import CustomerBusinessFiltersPanel from "@/lib/components/customer-business-filters";
import CustomerSearchLookup from "@/lib/components/customer-search-lookup";
import {
  createEmptyCustomerBusinessFilters,
  type CustomerBusinessFilterOptions,
  type StartChatBusinessFilters as Filters,
} from "@/lib/types/customer-business-filters";
import { OperationalIconButton } from "@/lib/ui-system/actions";
import { UiIcon } from "@/lib/ui-system/icons";
import StartChatLocalityFilters from "./start-chat-locality-filters";
import {
  filterCounts,
  filtersWithPresets,
  purchaseRanges,
  validateFilters,
  withoutPurchaseMetrics,
} from "./start-chat-filter-values";

const sections = {
  attendance: "Atendimento",
  schedule: "Agenda",
  customer: "Cliente",
  location: "Localização",
  purchases: "Compras",
};
type Section = keyof typeof sections;
type Props = {
  filters: Filters;
  onChange: (next: Filters) => void;
  onApply: () => void;
  onCancel: () => void;
  options: CustomerBusinessFilterOptions;
  loading: boolean;
  failed: boolean;
  wallets: ReadonlyArray<{ id: number; name: string }>;
  userId?: number;
  canFilterPurchases: boolean;
  canFilterSchedule: boolean;
  loyaltyPresetApplied: boolean;
  purchasePresetApplied: boolean;
  customerSearch: boolean;
};

const grid = "grid gap-4 sm:grid-cols-2";
type Choice = [string, string];
function SelectField({
  label,
  value,
  choices,
  onChange,
  disabled,
}: {
  label: string;
  value?: string;
  choices: Choice[];
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <TextField
      size="small"
      select
      label={label}
      disabled={disabled}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value)}
    >
      <MenuItem value="">Qualquer</MenuItem>
      {choices.map(([id, text]) => (
        <MenuItem key={id} value={id}>
          {text}
        </MenuItem>
      ))}
    </TextField>
  );
}

export default function StartChatAdvancedFilters({
  filters: f,
  onChange,
  onApply,
  onCancel,
  options,
  loading,
  failed,
  wallets,
  userId,
  canFilterPurchases,
  canFilterSchedule,
  purchasePresetApplied,
  loyaltyPresetApplied,
  customerSearch,
}: Props) {
  const [section, setSection] = useState<Section>("attendance");
  const effective = filtersWithPresets(
    f,
    loyaltyPresetApplied,
    purchasePresetApplied || !canFilterPurchases,
  );
  const counts = filterCounts(effective);
  const quickFilter = purchasePresetApplied || loyaltyPresetApplied;
  const error =
    f.ATIVO === "NAO" && quickFilter
      ? "Desative os filtros rápidos para pesquisar clientes inativos."
      : f.hasCustomer === false && (customerSearch || quickFilter)
        ? "Limpe a busca por dados do cliente e os filtros rápidos antes de escolher Sem cliente."
        : validateFilters(effective, userId);
  const update = (fields: Partial<Filters>) => onChange({ ...f, ...fields });
  const panel = {
    filters: f,
    onChange,
    options,
    loyaltyPresetApplied,
    purchasePresetApplied,
    lazyLookups: true,
  };
  const operators = (key: "agentId" | "scheduledFor" | "ownerIds", label: string) => {
    const choices = options.operators
      .filter((o) => (key === "ownerIds" ? o.CODIGO !== 0 : o.CODIGO > 0))
      .map((o) => ({
        id: String(o.CODIGO),
        name: (o.NOME?.trim() || "Operador") + " (#" + o.CODIGO + ")",
      }));
    if (key === "ownerIds") choices.unshift({ id: "none", name: "Sem responsável" });
    if (key === "scheduledFor") choices.unshift({ id: "mine", name: "Para mim" });
    const id = f[key];
    return (
      <Autocomplete
        size="small"
        loading={loading}
        options={choices}
        disabled={key === "scheduledFor" && f.scheduleWindow === "none"}
        value={choices.find((o) => o.id === id) ?? (id ? { id, name: "#" + id } : null)}
        getOptionLabel={(o) => o.name}
        isOptionEqualToValue={(a, b) => a.id === b.id}
        onChange={(_, o) => update({ [key]: o?.id })}
        clearText="Limpar"
        noOptionsText="Nenhum operador encontrado"
        renderInput={(params) => <TextField {...params} label={label} />}
      />
    );
  };
  const input = (
    key: keyof Filters,
    label: string,
    digits: number,
    mode: "numeric" | "decimal" | "text" = "numeric",
    disabled = false,
  ) => (
    <TextField
      label={label}
      value={f[key] ?? ""}
      size="small"
      disabled={disabled}
      onChange={(e) => update({ [key]: e.target.value })}
      slotProps={{ htmlInput: { inputMode: mode, maxLength: digits } }}
    />
  );
  const visible = (Object.keys(sections) as Section[]).filter(
    (key) =>
      (key !== "purchases" || canFilterPurchases) && (key !== "schedule" || canFilterSchedule),
  );
  return (
    <>
      <Tabs
        value={section}
        variant="scrollable"
        scrollButtons="auto"
        allowScrollButtonsMobile
        onChange={(_, next) => setSection(next)}
        aria-label="Grupos de filtros"
        sx={{
          minHeight: 40,
          flexShrink: 0,
          "& .MuiTab-root": { textTransform: "none", px: 1.5, minHeight: 40, minWidth: 0 },
        }}
      >
        {visible.map((key) => (
          <Tab
            key={key}
            value={key}
            id={"filter-tab-" + key}
            aria-controls={"filter-panel-" + key}
            label={sections[key] + (counts[key] ? " (" + counts[key] + ")" : "")}
          />
        ))}
      </Tabs>
      <DialogContent
        key={section}
        dividers
        sx={{
          minHeight: 0,
          px: { xs: 1.5, sm: 2.5 },
          py: 2.5,
          "& .MuiFormControl-root, & .MuiAutocomplete-root": { minWidth: 0 },
          "& .MuiChip-root": { maxWidth: "100%" },
        }}
      >
        <div
          id={"filter-panel-" + section}
          role="tabpanel"
          aria-labelledby={"filter-tab-" + section}
          className="grid gap-4"
        >
          {failed && (
            <Typography color="error" variant="body2" role="status">
              Não foi possível carregar operadores, segmentos e campanhas.
            </Typography>
          )}
          {section === "attendance" && (
            <>
              <div className={grid}>
                <SelectField
                  label="Vínculo com cliente"
                  value={f.hasCustomer?.toString()}
                  choices={[
                    ["true", "Com cliente"],
                    ["false", "Sem cliente"],
                  ]}
                  onChange={(v) => update({ hasCustomer: v ? v === "true" : undefined })}
                />
                <SelectField
                  label="Situação do atendimento"
                  value={f.chatStatus}
                  choices={[
                    ["available", "Disponível"],
                    ["mine", "Em atendimento comigo"],
                    ["others", "Com outro atendente"],
                  ]}
                  onChange={(chatStatus) => update({ chatStatus })}
                />
                <SelectField
                  label="Carteira atual"
                  value={f.walletId}
                  choices={[
                    ["none", "Atendimento sem carteira"],
                    ...wallets.map(({ id, name }): Choice => [String(id), name]),
                  ]}
                  onChange={(walletId) => update({ walletId })}
                />
                {operators("agentId", "Atendente atual")}
                {input("ddd", "DDD do contato", 2)}
                <div>
                  <TextField
                    size="small"
                    fullWidth
                    label="Dias sem atendimento"
                    value={f.idleDays === "never" ? "" : (f.idleDays ?? "")}
                    disabled={f.idleDays === "never"}
                    onChange={(e) => update({ idleDays: e.target.value })}
                    slotProps={{ htmlInput: { inputMode: "numeric", maxLength: 5 } }}
                  />
                  <FormControlLabel
                    control={
                      <Checkbox
                        size="small"
                        checked={f.idleDays === "never"}
                        onChange={(_, v) => update({ idleDays: v ? "never" : undefined })}
                      />
                    }
                    label="Nunca atendido"
                  />
                </div>
              </div>
              <Typography variant="body2" color="text.secondary">
                Informe o mínimo de dias completos desde o último atendimento encerrado no WhatsApp.
                Esse filtro exclui conversas em andamento.
              </Typography>
            </>
          )}
          {section === "schedule" && canFilterSchedule && (
            <>
              <div className={grid}>
                <SelectField
                  label="Prazo do agendamento"
                  value={f.scheduleWindow}
                  choices={[
                    ["overdue", "Em atraso"],
                    ["today", "Hoje"],
                    ["next7", "Próximos 7 dias"],
                    ["none", "Sem agendamento pendente"],
                  ]}
                  onChange={(scheduleWindow) =>
                    update({
                      scheduleWindow,
                      ...(scheduleWindow === "none" ? { scheduledFor: undefined } : {}),
                    })
                  }
                />
                {operators("scheduledFor", "Agendado para")}
              </div>
              <Typography variant="body2" color="text.secondary">
                O prazo e o operador precisam coincidir no mesmo retorno pendente de WhatsApp ou
                telefonia. Sem cliente vinculado, a busca considera apenas o WhatsApp.
              </Typography>
            </>
          )}
          {section === "customer" && (
            <>
              <div className={grid}>
                {operators("ownerIds", "Responsável no CRM")}
                <CustomerSearchLookup
                  label="Último resultado no CRM"
                  kind="results"
                  loadOnOpen
                  value={f.lastResults?.map((result) => result.id) ?? []}
                  selectedOptions={f.lastResults}
                  onChange={(_, lastResults) => update({ lastResults })}
                />
                <SelectField
                  label="Situação do cliente"
                  value={f.ATIVO}
                  choices={[
                    ["SIM", "Ativo"],
                    ["NAO", "Inativo"],
                  ]}
                  onChange={(ATIVO) => update({ ATIVO })}
                />
                <SelectField
                  label="Tipo de pessoa"
                  value={f.PESSOA}
                  choices={[
                    ["FIS", "Física"],
                    ["JUR", "Jurídica"],
                  ]}
                  onChange={(PESSOA) => update({ PESSOA })}
                />
              </div>
              {loyaltyPresetApplied && (
                <Typography variant="body2">
                  Desative Meus fidelizados para mudar a fidelização.
                </Typography>
              )}
              <CustomerBusinessFiltersPanel
                {...panel}
                section="customer"
                phoneLabel="Telefone do cliente contém"
              />
            </>
          )}
          {section === "location" && (
            <>
              <div className={grid}>
                <StartChatLocalityFilters filters={f} onChange={onChange} />
                {input("neighborhood", "Bairro contém", 255, "text")}
                <div className="grid grid-cols-2 gap-2">
                  {input("zipFrom", "CEP de", 9)}
                  {input("zipTo", "CEP até", 9)}
                </div>
              </div>
              <Typography variant="body2" color="text.secondary">
                Para pesquisar um único CEP, repita o número nos dois campos.
              </Typography>
            </>
          )}
          {section === "purchases" &&
            canFilterPurchases &&
            (purchasePresetApplied ? (
              <Typography variant="body2">
                Desative o filtro rápido de vendas para usar os critérios de compra.
              </Typography>
            ) : (
              <>
                <CustomerBusinessFiltersPanel
                  {...panel}
                  section="purchases"
                  onChange={(next) =>
                    onChange(
                      next.purchaseStatus === "without_purchases"
                        ? withoutPurchaseMetrics(next)
                        : next,
                    )
                  }
                />
                {f.purchaseStatus !== "without_purchases" && (
                  <>
                    <Typography variant="body2" color="text.secondary">
                      O período vale para total, ticket e pedidos. Sem datas, a busca considera todo
                      o histórico de compras válidas.
                    </Typography>
                    {purchaseRanges.map(([label, min, max]) => (
                      <div
                        key={min}
                        role="group"
                        aria-label={label}
                        className="grid items-center gap-2 sm:grid-cols-[1fr_2fr]"
                      >
                        <Typography variant="body2">{label}</Typography>
                        <div className="grid grid-cols-2 gap-2">
                          {input(min, "Mínimo", 20, min === "ordersMin" ? "numeric" : "decimal")}
                          {input(max, "Máximo", 20, min === "ordersMin" ? "numeric" : "decimal")}
                        </div>
                      </div>
                    ))}
                    {input("noPurchaseDays", "Dias desde a última compra", 5)}
                    <Typography variant="caption" color="text.secondary">
                      O mínimo de dias considera a última compra válida de todo o histórico.
                    </Typography>
                  </>
                )}
              </>
            ))}
        </div>
      </DialogContent>
      <DialogActions>
        <Box sx={{ flex: 1 }}>
          {error && (
            <Typography variant="caption" color="error" role="alert">
              {error}
            </Typography>
          )}
        </Box>
        <OperationalIconButton
          label="Limpar seleção de filtros"
          onClick={() => onChange(createEmptyCustomerBusinessFilters())}
        >
          <UiIcon name="clear" />
        </OperationalIconButton>
        <OperationalIconButton label="Cancelar" onClick={onCancel}>
          <UiIcon name="close" />
        </OperationalIconButton>
        <OperationalIconButton
          label="Aplicar filtros"
          tone="success"
          onClick={onApply}
          disabled={!!error}
        >
          <UiIcon name="finish" />
        </OperationalIconButton>
      </DialogActions>
    </>
  );
}
