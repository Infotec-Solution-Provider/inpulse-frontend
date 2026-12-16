"use client";
import CustomerCrmDetailModal from "../../../(main)/(chats-menu)/(start-chat-modal)/customer-crm-detail-modal";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { isExternalOperator } from "@/lib/permissions/operator-access";
import { CrmToolbar } from "@/lib/ui-system";
import { CustomerListRow } from "@/lib/sdk-local";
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
import { useContext, useEffect, useState } from "react";
import { AppContext } from "../../../app-context";
import { useCustomersContext } from "../customers-context";
import { isSystemDefaultCustomer } from "@/lib/utils/customer-guards";
import { toast } from "react-toastify";
import ContactsModal from "./(modal)/contacts-modal";
import ClientTableHeader from "./table-header";
import CustomersTableItem from "./table-item";
import type { CustomerListFilters } from "./customers-reducer";
import { COMPACT_CUSTOMER_COLUMNS, CUSTOMER_COLUMNS, CUSTOMER_SORT_FIELDS, DEFAULT_CUSTOMER_COLUMNS, SORTABLE_CUSTOMER_COLUMNS, validColumns, type Sort } from "../_views/model";
import ViewToolbar from "../_views/view-toolbar";

import ViewColumns from "../_views/view-columns";

function sortCustomerColumns(sort: Sort | undefined) {
  return {
    sortBy: sort && Object.hasOwn(SORTABLE_CUSTOMER_COLUMNS, sort.field) ? sort.field as keyof typeof SORTABLE_CUSTOMER_COLUMNS : "CODIGO" as const,
    sortDirection: sort?.direction === "desc" ? "desc" as const : "asc" as const,
  };
}

function CustomerFile({
  customerId, startEditing, editor, canEditAdminObservation, onClose, onChange,
}: {
  customerId: number;
  startEditing: boolean;
  editor: "operational" | "registration" | null;
  canEditAdminObservation: boolean;
  onClose: () => void;
  onChange: () => void;
}) {
  const [editing, setEditing] = useState(startEditing);

  return (
    <CustomerCrmDetailModal
      customerId={customerId}
      canEdit={editing && editor !== null}
      canEditRegistration={editing && editor === "registration"}
      canManageWhatsappContacts
      canRemoveContacts={false}
      canEditAdminObservation={canEditAdminObservation}
      initialTab="main"
      onRequestEdit={editor && !editing ? () => setEditing(true) : undefined}
      onCustomerChange={onChange}
      onClose={onClose}
    />
  );
}

export default function CustomersTable({ customizable = false }: { customizable?: boolean }) {
  const { parameters } = useWhatsappContext();
  const fullRegistration = isFeatureEnabled(parameters, FEATURE_FLAGS.crmCustomers);
  const { user, instance, token } = useAuthContext();
  const { openModal, closeModal } = useContext(AppContext);
  const { state, dispatch, loadCustomers, loadCustomer } = useCustomersContext();
  const defaultColumns = customizable ? DEFAULT_CUSTOMER_COLUMNS : COMPACT_CUSTOMER_COLUMNS;
  const columns = state.columns ?? defaultColumns;
  const unavailable = state.loadError;
  const headers = columns.map((column) => CUSTOMER_COLUMNS[column]);
  useEffect(() => {
    if (token) void loadCustomers();
  }, [token, loadCustomers]);

  const setColumns = (next: string[]) => dispatch({
    type: "change-columns", columns: validColumns(next, CUSTOMER_COLUMNS, defaultColumns),
  });
  const filters = Object.fromEntries(Object.entries(state.filters).filter(
    ([key, value]) => !["page", "perPage", "sortBy", "sortDirection"].includes(key) && value,
  ));
  const currentSort = sortCustomerColumns(
    state.filters.sortBy ? { field: state.filters.sortBy, direction: state.filters.sortDirection ?? "asc" } : undefined,
  );

  function openCustomerFile(customer: CustomerListRow, edit = false) {
    const editor = !user || isExternalOperator(user.NIVEL) || isSystemDefaultCustomer(customer.CODIGO)
      ? null
      : user.NIVEL === "ADMIN" && fullRegistration ? "registration" : "operational";

    openModal(
      <CustomerFile
        key={customer.CODIGO}
        customerId={customer.CODIGO}
        startEditing={edit}
        editor={editor}
        canEditAdminObservation={user?.NIVEL === "ADMIN"}
        onChange={loadCustomers}
        onClose={closeModal}
      />,
    );
  }

  function openEditCustomerModal(customer: CustomerListRow) {
    if (isSystemDefaultCustomer(customer.CODIGO)) {
      toast.info("O cliente padrão do sistema não pode ser editado.");
      return;
    }

    openCustomerFile(customer, true);
  }

  function openContactModal(customer: CustomerListRow) {
    openModal(<ContactsModal customer={customer} loadCustomer={() => loadCustomer(customer.CODIGO)} />);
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
            sortFields={CUSTOMER_SORT_FIELDS}
            total={state.totalRows}
            exportDisabled={state.isLoading || unavailable}
            onLayout={(nextColumns, sort) => {
              setColumns(nextColumns);
              const query = sortCustomerColumns(sort);
              if (query.sortBy !== currentSort.sortBy || query.sortDirection !== currentSort.sortDirection) {
                dispatch({ type: "apply-filters", filters: { ...state.filters, ...query } });
              }
            }}
            onApply={(preset) => {
              setColumns(preset.columns);
              dispatch({ type: "apply-filters", filters: {
                ...preset.filters as CustomerListFilters,
                perPage: state.filters.perPage,
                ...sortCustomerColumns(preset.sort),
              } });
            }}
          />
        ) : (controls, refreshControl) => (
          <CrmToolbar>
            {controls}
            {refreshControl}
            <ViewColumns columns={columns} columnLabels={CUSTOMER_COLUMNS} onApply={setColumns} />
          </CrmToolbar>
        )}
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
                    columns={columns}
                    compactIdentity={!customizable}
                    openEditModalHandler={openEditCustomerModal}
                    openContactModalHandler={openContactModal}
                    openDetailsHandler={openCustomerFile}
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
