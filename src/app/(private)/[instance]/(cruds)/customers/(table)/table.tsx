"use client";
import CustomerCrmDetailModal from "../../../(main)/(chats-menu)/(start-chat-modal)/customer-crm-detail-modal";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { useRouter } from "next/navigation";
import { UiIcon } from "@/lib/ui-system";
import { Customer } from "@/lib/sdk-local";
import {
  Alert,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
} from "@mui/material";
import { useContext, useState } from "react";
import { AppContext } from "../../../app-context";
import { useCustomersContext } from "../customers-context";
import { isSystemDefaultCustomer } from "@/lib/utils/customer-guards";
import { toast } from "react-toastify";
import ContactsModal from "./(modal)/contacts-modal";
import EditCustomerModal from "./(modal)/edit-customer-modal";
import ClientTableHeader from "./table-header";
import CustomersTableItem from "./table-item";
import type { CustomerListFilters } from "./customers-reducer";
import { CUSTOMER_COLUMNS, DEFAULT_CUSTOMER_COLUMNS, validColumns, type CustomerColumn, type Sort } from "../_views/model";
import ViewToolbar from "../_views/view-toolbar";

const fixedHeaders = ["Cliente", "Situação", "Cidade", "Código ERP"];

function sortCustomerColumns(sort: Sort | undefined) {
  return {
    sortBy: sort && Object.hasOwn(CUSTOMER_COLUMNS, sort.field) ? sort.field as CustomerColumn : "CODIGO" as const,
    sortDirection: sort?.direction === "desc" ? "desc" as const : "asc" as const,
  };
}

export default function CustomersTable({ customizable = false }: { customizable?: boolean }) {
  const { parameters } = useWhatsappContext();
  const fullRegistration = isFeatureEnabled(parameters, FEATURE_FLAGS.crmCustomers);
  const { user, instance } = useAuthContext();
  const router = useRouter();
  const { openModal, closeModal } = useContext(AppContext);
  const { state, dispatch } = useCustomersContext();
  const [columns, setColumns] = useState(DEFAULT_CUSTOMER_COLUMNS);
  const unavailable = customizable && state.loadError;
  const headers = customizable ? columns.map((column) => CUSTOMER_COLUMNS[column]) : fixedHeaders;
  const filters = Object.fromEntries(Object.entries(state.filters).filter(
    ([key, value]) => !["page", "perPage", "sortBy", "sortDirection"].includes(key) && value,
  ));
  const currentSort = sortCustomerColumns(
    state.filters.sortBy ? { field: state.filters.sortBy, direction: state.filters.sortDirection ?? "asc" } : undefined,
  );

  function openEditCustomerModal(customer: Customer) {
    if (isSystemDefaultCustomer(customer.CODIGO)) {
      toast.info("O cliente padrão do sistema não pode ser editado.");
      return;
    }

    if (user?.NIVEL === "ADMIN" && fullRegistration) router.push(`/${instance}/crm-customers/${customer.CODIGO}`);
    else openModal(<EditCustomerModal customer={customer} />);
  }

  function openContactModal(customer: Customer) {
    openModal(<ContactsModal customer={customer} />);
  }

  const onChangePage = (page: number) => {
    dispatch({ type: "change-page", page });
  };

  const onChangePerPage = (perPage: number) => {
    dispatch({ type: "change-per-page", perPage });
  };

  return (
    <div className="flex min-w-0 w-full flex-col gap-4">
      <ClientTableHeader
        key={`${instance}:${user?.CODIGO}`}
        customizable={customizable}
        renderToolbar={customizable ? (controls, refreshControl) => (
          <ViewToolbar
            leadingControls={controls}
            refreshControl={refreshControl}
            instance={instance}
            definition={{
              view: "customers", filters, columns,
              sort: { field: currentSort.sortBy, direction: currentSort.sortDirection },
            }}
            columnLabels={CUSTOMER_COLUMNS}
            total={state.totalRows}
            exportDisabled={state.isLoading || unavailable}
            onLayout={(nextColumns, sort) => {
              setColumns(validColumns(nextColumns, CUSTOMER_COLUMNS, DEFAULT_CUSTOMER_COLUMNS));
              const query = sortCustomerColumns(sort);
              if (query.sortBy !== currentSort.sortBy || query.sortDirection !== currentSort.sortDirection) {
                dispatch({ type: "apply-filters", filters: { ...state.filters, ...query } });
              }
            }}
            onApply={(preset) => {
              setColumns(validColumns(preset.columns, CUSTOMER_COLUMNS, DEFAULT_CUSTOMER_COLUMNS));
              dispatch({ type: "apply-filters", filters: {
                ...preset.filters as CustomerListFilters,
                perPage: state.filters.perPage,
                ...sortCustomerColumns(preset.sort),
              } });
            }}
          />
        ) : undefined}
      />
      {unavailable && <Alert severity="error">Não foi possível consultar os clientes deste recorte. Use Atualizar para tentar novamente.</Alert>}
      <div className="ip-crud-table">
        <TableContainer className="w-full overflow-auto">
          <Table
            className="scrollbar-whatsapp"
            stickyHeader
            sx={{ width: "100%", minWidth: "100%", tableLayout: "auto" }}
          >
            <TableHead>
              <TableRow>
                {[...headers, "Ações"].map((label) => (
                  <TableCell key={label} align={label === "Ações" ? "right" : "left"}>
                    {label}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody
              sx={{
                minHeight: state.isLoading || state.customers.length === 0 ? "300px" : "auto",
              }}
            >
              {state.isLoading && (
                <TableRow sx={{ height: "300px" }}>
                  <TableCell
                    colSpan={headers.length + 1}
                    className="border-0"
                    sx={{
                      textAlign: "center",
                      backgroundColor: "transparent",
                    }}
                  >
                    <div className="flex flex-col items-center gap-3 py-8">
                      <CircularProgress size={40} />
                      <span className="text-sm font-medium text-gray-600 dark:text-gray-300">
                        Carregando clientes...
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              )}
              {!state.isLoading && !unavailable && state.customers.length === 0 && (
                <TableRow className="h-[30rem]">
                  <TableCell
                    colSpan={headers.length + 1}
                    align="center"
                    sx={{
                      borderBottom: "none",
                    }}
                  >
                    <div className="flex flex-col items-center gap-2 py-8">
                      <span className="text-sm text-gray-500 dark:text-gray-400">
                        Nenhum cliente encontrado
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              )}
              {!state.isLoading && !unavailable &&
                state.customers.map((client) => (
                  <CustomersTableItem
                    key={`${client.CODIGO}`}
                    customer={client}
                    columns={customizable ? columns : undefined}
                    openEditModalHandler={openEditCustomerModal}
                    openContactModalHandler={openContactModal}
                    openDetailsHandler={(customer) => openModal(<CustomerCrmDetailModal customerId={customer.CODIGO} canEdit={false} onClose={closeModal} />)}
                  />
                ))}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={unavailable ? 0 : Number(state.totalRows || 0)}
          page={unavailable ? 0 : Number(state.filters.page || 1) - 1}
          rowsPerPage={Number(state.filters.perPage || 10)}
          labelRowsPerPage="Por página"
          labelDisplayedRows={(info) => {
            const { from, to, count } = info;
            return `${from}-${to} de ${count}`;
          }}
          onRowsPerPageChange={(e) => onChangePerPage(+e.target.value)}
          onPageChange={(_, newPage) => onChangePage(newPage)}
          sx={{
            ".MuiTablePagination-selectLabel, .MuiTablePagination-displayedRows": {
              marginBottom: 0,
            },
          }}
        />
      </div>
    </div>
  );
}
