import CustomerBusinessFiltersPanel from "@/lib/components/customer-business-filters";
import useCustomerBusinessFilterOptions from "@/lib/hooks/use-customer-business-filter-options";
import { WppContactWithCustomer } from "@/lib/sdk-local";
import {
  countCustomerBusinessFilters,
  createEmptyCustomerBusinessFilters,
  type CustomerBusinessFilters,
} from "@/lib/types/customer-business-filters";
import { OperationalIconButton } from "@/lib/ui-system/actions";
import { UiIcon } from "@/lib/ui-system/icons";
import { PilotDesignProvider } from "@/lib/ui-system/provider";
import {
  Box,
  Button,
  Chip,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  MenuItem,
  Popover,
  Skeleton,
  TextField,
  Typography,
} from "@mui/material";
import { type ChangeEventHandler, useContext, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { useAuthContext } from "@/app/auth-context";
import { WhatsappContext } from "../../../whatsapp-context";
import useChatActionScope from "../../(chat)/(actions)/use-chat-action-scope";
import StartChatModalItem from "./start-chat-modal-item";

function getSearchValue(value: string, key: string) {
  switch (key) {
    case "nome":
      return value.toLocaleLowerCase().trim().replace(/\s+/g, " ");
    case "telefone":
    case "cpf-cnpj":
      return value.replace(/\D/g, "");
    case "razao-social":
      return value.toLocaleLowerCase();
    case "codigo":
    case "codigo-erp":
      return value.trim();
    default:
      return "";
  }
}

function toContactFilters(filters: CustomerBusinessFilters) {
  return {
    ...(filters.purchaseStatus ? { purchaseStatus: filters.purchaseStatus } : {}),
    ...(filters.purchaseStatus !== "without_purchases" && filters.purchaseFrom
      ? { purchaseFrom: filters.purchaseFrom }
      : {}),
    ...(filters.purchaseStatus !== "without_purchases" && filters.purchaseTo
      ? { purchaseTo: filters.purchaseTo }
      : {}),
    ...(filters.campaignIds.length ? { campaignIds: filters.campaignIds } : {}),
    ...(filters.segmentIds.length ? { segmentIds: filters.segmentIds } : {}),
    ...(filters.registeredFrom ? { registeredFrom: filters.registeredFrom } : {}),
    ...(filters.registeredTo ? { registeredTo: filters.registeredTo } : {}),
    ...(filters.loyaltyOperatorIds.length
      ? { loyaltyOperatorIds: filters.loyaltyOperatorIds }
      : {}),
  };
}

export default function StartChatModal({ onClose }: { onClose: () => void }) {
  const { wppApi, transferAttendance } = useContext(WhatsappContext);
  const { user } = useAuthContext();
  const scope = useChatActionScope();
  const transferInProgress = useRef(false);
  const [transferringChatId, setTransferringChatId] = useState<number | null>(null);
  const { options: businessFilterOptions, loading: loadingBusinessFilterOptions } =
    useCustomerBusinessFilterOptions();
  const [canTransfer, setCanTransfer] = useState(false);
  const [contacts, setContacts] = useState<WppContactWithCustomer[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [appliedSearchTerm, setAppliedSearchTerm] = useState("");
  const [searchField, setSearchField] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("startChatModalFilterType") || "codigo-erp";
    }
    return "codigo-erp";
  });
  const [businessFilters, setBusinessFilters] = useState(createEmptyCustomerBusinessFilters);
  const [appliedBusinessFilters, setAppliedBusinessFilters] = useState(
    createEmptyCustomerBusinessFilters,
  );
  const [filtersAnchor, setFiltersAnchor] = useState<HTMLButtonElement | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalResults, setTotalResults] = useState(0);
  const [loading, setLoading] = useState(false);
  const resultsArea = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!wppApi.current) return;

    let active = true;
    setLoading(true);
    const params: Parameters<typeof wppApi.current.getContactsWithCustomer>[0] = {
      page,
      perPage: 10,
      ...toContactFilters(appliedBusinessFilters),
    };
    const sanitizedTerm = getSearchValue(appliedSearchTerm, searchField);

    if (sanitizedTerm) {
      if (searchField === "nome") params.name = sanitizedTerm;
      if (searchField === "telefone") params.phone = sanitizedTerm;
      if (searchField === "codigo") params.customerId = Number(sanitizedTerm) || undefined;
      if (searchField === "codigo-erp") params.customerErp = sanitizedTerm;
      if (searchField === "cpf-cnpj") params.customerCnpj = sanitizedTerm;
      if (searchField === "razao-social") params.customerName = sanitizedTerm;
    }

    wppApi.current
      .getContactsWithCustomer(params)
      .then((response) => {
        if (!active) return;
        setCanTransfer(response.canTransfer === true);
        setContacts(Array.isArray(response.data) ? response.data : []);
        setTotalPages(Math.max(1, Number(response.pagination?.totalPages) || 1));
        setTotalResults(Number(response.pagination?.total) || 0);
      })
      .catch((error) => {
        console.error("Erro ao buscar contatos:", error);
        if (!active) return;
        setContacts([]);
        setTotalPages(1);
        setTotalResults(0);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [appliedBusinessFilters, appliedSearchTerm, page, searchField, wppApi]);

  const handleChangeTerm: ChangeEventHandler<HTMLInputElement | HTMLTextAreaElement> = (event) => {
    setSearchTerm(event.target.value);
  };

  const handleChangeField: ChangeEventHandler<HTMLInputElement | HTMLTextAreaElement> = (event) => {
    const value = event.target.value;
    setSearchField(value);
    setSearchTerm("");
    setAppliedSearchTerm("");
    setPage(1);
    if (typeof window !== "undefined") localStorage.setItem("startChatModalFilterType", value);
  };

  const handleSearch = () => {
    setAppliedSearchTerm(searchTerm);
    setAppliedBusinessFilters({ ...businessFilters });
    setPage(1);
  };

  const handleClearBusinessFilters = () => {
    const empty = createEmptyCustomerBusinessFilters();
    setBusinessFilters(empty);
    setAppliedBusinessFilters(createEmptyCustomerBusinessFilters());
    setPage(1);
  };

  const handleTransfer = async (chatId: number) => {
    const userId = user?.CODIGO;
    if (!canTransfer || !userId || userId <= 0 || !scope.isActive() || transferInProgress.current) return;

    transferInProgress.current = true;
    setTransferringChatId(chatId);
    try {
      await transferAttendance(chatId, userId);
      if (!scope.isActive()) return;
      toast.success("Atendimento transferido para você.");
      onClose();
    } catch {
      if (scope.isActive()) {
        toast.error("Não foi possível confirmar a transferência. Confira sua fila antes de tentar novamente.");
      }
    } finally {
      transferInProgress.current = false;
      if (scope.isActive()) setTransferringChatId(null);
    }
  };

  useEffect(() => {
    resultsArea.current?.scrollTo({ top: 0 });
  }, [appliedBusinessFilters, appliedSearchTerm, page, searchField]);

  const activeBusinessFiltersCount = countCustomerBusinessFilters(businessFilters);

  return (
    <PilotDesignProvider className="ip-crud-dialog" style={{ display: "contents" }}>
      <Box
        role="dialog"
        aria-modal="true"
        aria-labelledby="start-chat-heading"
        sx={{
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          width: "min(54rem, calc(100vw - 24px))",
          maxHeight: "min(42rem, calc(100dvh - 24px))",
          bgcolor: "var(--ip-surface-raised)",
          color: "text.primary",
          border: "1px solid",
          borderColor: "divider",
          borderRadius: "var(--ip-panel-radius)",
          boxShadow: "var(--ip-shadow-overlay)",
        }}
      >
        <DialogTitle
          component="header"
          sx={{ display: "flex", alignItems: "center", gap: 1, px: { xs: 1.5, sm: 2.5 }, py: 1 }}
        >
          <Typography component="h1" variant="h2" id="start-chat-heading" sx={{ flex: 1 }}>
            Iniciar Conversa
          </Typography>
          <OperationalIconButton label="Fechar início de conversa" onClick={onClose}>
            <UiIcon name="close" scale="toolbar" />
          </OperationalIconButton>
        </DialogTitle>

        <DialogContent
          ref={resultsArea}
          dividers
          sx={{ minHeight: 0, px: { xs: 1.5, sm: 2.5 }, py: 1.5 }}
        >
          <Box
            component="form"
            aria-label="Busca de contatos"
            onSubmit={(event) => {
              event.preventDefault();
              handleSearch();
            }}
            sx={{
              display: "grid",
              alignItems: "center",
              gap: 1,
              gridTemplateColumns: "minmax(0, 1fr) auto",
              "@media (min-width: 520px)": { gridTemplateColumns: "minmax(0, 1fr) auto auto" },
            }}
          >
            <TextField
              id="start-chat-search"
              size="small"
              label="Buscar contato"
              value={searchTerm}
              onChange={handleChangeTerm}
              sx={{ gridColumn: "1 / -1", "@media (min-width: 520px)": { gridColumn: "auto" } }}
              slotProps={{
                htmlInput: { enterKeyHint: "search" },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <UiIcon name="search" />
                    </InputAdornment>
                  ),
                },
              }}
            />
            <TextField
              select
              id="start-chat-search-field"
              size="small"
              label="Filtrar por"
              value={searchField}
              onChange={handleChangeField}
              sx={{ "@media (min-width: 520px)": { minWidth: 142 } }}
            >
              <MenuItem value="nome">Nome</MenuItem>
              <MenuItem value="telefone">Telefone</MenuItem>
              <MenuItem value="codigo">Código InPulse</MenuItem>
              <MenuItem value="codigo-erp">Código ERP</MenuItem>
              <MenuItem value="cpf-cnpj">CPF/CNPJ</MenuItem>
              <MenuItem value="razao-social">Razão Social</MenuItem>
            </TextField>
            <Button type="submit" variant="contained" disabled={loading}>
              Pesquisar
            </Button>
          </Box>

          <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1, my: 1.5 }}>
            <Button
              size="small"
              variant="outlined"
              aria-haspopup="dialog"
              aria-expanded={Boolean(filtersAnchor)}
              aria-controls={filtersAnchor ? "start-chat-crm-filters" : undefined}
              onClick={(event) => setFiltersAnchor(event.currentTarget)}
              startIcon={<UiIcon name="filter" />}
            >
              Filtros CRM{activeBusinessFiltersCount ? ` (${activeBusinessFiltersCount})` : ""}
            </Button>
            {activeBusinessFiltersCount > 0 && (
              <Button size="small" onClick={handleClearBusinessFilters}>
                Limpar filtros
              </Button>
            )}
            {appliedSearchTerm && <Chip size="small" variant="outlined" label={`Busca: ${appliedSearchTerm}`} />}
            <Typography role="status" variant="body2" color="text.secondary" sx={{ ml: "auto" }}>
              {loading ? "Carregando contatos…" : `${totalResults} ${totalResults === 1 ? "resultado" : "resultados"}`}
            </Typography>
          </Box>

          <Popover
            open={Boolean(filtersAnchor)}
            anchorEl={filtersAnchor}
            onClose={() => setFiltersAnchor(null)}
            anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
            slotProps={{
              paper: {
                id: "start-chat-crm-filters",
                role: "dialog",
                "aria-labelledby": "start-chat-crm-heading",
                sx: {
                  display: "flex",
                  flexDirection: "column",
                  overflow: "hidden",
                  width: 620,
                  maxWidth: "calc(100vw - 32px)",
                  maxHeight: "min(32rem, calc(100dvh - 32px))",
                },
              },
            }}
          >
            <DialogTitle id="start-chat-crm-heading">Filtros CRM</DialogTitle>
            <DialogContent dividers sx={{ minHeight: 0, px: { xs: 1.5, sm: 2.5 }, py: 1.5 }}>
              {loadingBusinessFilterOptions && (
                <Typography role="status" variant="body2" color="text.secondary" sx={{ pb: 1 }}>
                  Carregando opções…
                </Typography>
              )}
              <CustomerBusinessFiltersPanel
                filters={businessFilters}
                options={businessFilterOptions}
                onChange={setBusinessFilters}
              />
            </DialogContent>
            <DialogActions>
              <Button
                onClick={() => {
                  setBusinessFilters(appliedBusinessFilters);
                  setFiltersAnchor(null);
                }}
              >
                Cancelar
              </Button>
              <Button
                variant="contained"
                onClick={() => {
                  handleSearch();
                  setFiltersAnchor(null);
                }}
              >
                Aplicar filtros
              </Button>
            </DialogActions>
          </Popover>

          <Box component="ul" aria-label="Contatos" aria-busy={loading} sx={{ display: "grid", gap: 1, m: 0, p: 0 }}>
            {loading ? (
              Array.from({ length: 3 }, (_, index) => (
                <Box component="li" key={index} aria-hidden="true" sx={{ display: "flex", alignItems: "center", gap: 1.5, p: 1.5 }}>
                  <Skeleton variant="circular" width={36} height={36} />
                  <Box sx={{ flex: 1 }}>
                    <Skeleton width="45%" />
                    <Skeleton width="28%" />
                  </Box>
                </Box>
              ))
            ) : contacts.length ? (
              contacts.map((contact) => (
                <StartChatModalItem
                  key={contact.id}
                  contact={{
                    ...contact,
                    customerId: contact.customerId ?? undefined,
                    avatarUrl: contact.avatarUrl ?? undefined,
                  }}
                  customer={contact.customer}
                  chatingWith={contact.chatingWith}
                  transferChatId={canTransfer ? contact.activeChatId : null}
                  transferringChatId={transferringChatId}
                  onTransfer={handleTransfer}
                  onSelect={onClose}
                />
              ))
            ) : (
              <li className="ip-crud-state">
                <UiIcon name="empty" scale="empty" />
                <Typography variant="body2">Nenhum contato encontrado</Typography>
              </li>
            )}
          </Box>
        </DialogContent>

        <DialogActions disableSpacing sx={{ justifyContent: "space-between", px: { xs: 1.5, sm: 2.5 }, py: 1 }}>
          <Button
            size="small"
            variant="outlined"
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={page === 1 || loading}
          >
            Anterior
          </Button>
          <Typography variant="body2" color="text.secondary">
            Página {page} de {totalPages}
          </Typography>
          <Button
            size="small"
            variant="outlined"
            onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
            disabled={page >= totalPages || loading}
          >
            Próxima
          </Button>
        </DialogActions>
      </Box>
    </PilotDesignProvider>
  );
}
