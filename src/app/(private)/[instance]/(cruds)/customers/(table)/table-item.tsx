"use client";
import RecordLink from "@/lib/components/record-link";
import formatCpfCnpj from "@/lib/utils/format-cnpj";
import { isSystemDefaultCustomer } from "@/lib/utils/customer-guards";
import { CustomerListRow } from "@/lib/sdk-local";
import { TableCell, TableRow } from "@mui/material";
import { ClipboardList, ContactRound } from "lucide-react";
import { OperationalIconButton, UiIcon } from "@/lib/ui-system";
import { CUSTOMER_COLUMNS, CUSTOMER_LINK_COLUMNS, formatRegistrationDate, type CustomerColumn } from "../_views/model";
import CustomerChangeHistoryAction from "../../operational-log/customer-change-history-action";
interface Props {
  customer: CustomerListRow;
  columns: CustomerColumn[];
  compactIdentity: boolean;
  openEditModalHandler: (customer: CustomerListRow) => void;
  openContactModalHandler: (customer: CustomerListRow) => void;
  openDetailsHandler: (customer: CustomerListRow) => void;
}

function customerCell(customer: CustomerListRow, column: CustomerColumn, onOpen: () => void) {
  switch (column) {
    case "RAZAO": return <strong style={{ fontWeight: 500 }}><RecordLink reference={{ kind: "customer", id: customer.CODIGO }} onOpen={onOpen}>{customer.RAZAO || `Cliente #${customer.CODIGO}`}</RecordLink></strong>;
    case "FANTASIA": return customer.FANTASIA ? <RecordLink reference={{ kind: "customer", id: customer.CODIGO }} onOpen={onOpen}>{customer.FANTASIA}</RecordLink> : "—";
    case "ATIVO": return customer.ATIVO === "SIM" ? "Ativo" : customer.ATIVO === "NAO" ? "Inativo" : "Não informada";
    case "PESSOA": return customer.PESSOA === "FIS" ? "Pessoa física" : customer.PESSOA === "JUR" ? "Pessoa jurídica" : "—";
    case "CPF_CNPJ": return customer.CPF_CNPJ ? formatCpfCnpj(customer.CPF_CNPJ) : "—";
    case "DATACAD": return formatRegistrationDate(customer.DATACAD ?? null);
    default: return Object.hasOwn(CUSTOMER_LINK_COLUMNS, column)
      ? customer[column] || "Nenhum"
      : customer[column] ?? "—";
  }
}

export default function CustomersTableItem({
  customer,
  columns,
  compactIdentity,
  openEditModalHandler,
  openContactModalHandler,
  openDetailsHandler,
}: Props) {
  const system = isSystemDefaultCustomer(customer.CODIGO),
    name = customer.RAZAO || `Cliente #${customer.CODIGO}`;
  const openDetails = () => openDetailsHandler(customer);
  return (
    <TableRow hover>
      {columns.map((column) => {
        if (column === "RAZAO" && compactIdentity) return (
          <TableCell key={column} className="ip-crud-customer-identity" data-label="Cliente" sx={{ width: "45%" }}>
            <div>
              <strong style={{ fontWeight: 500 }}><RecordLink reference={{ kind: "customer", id: customer.CODIGO }} onOpen={openDetails}>{name}</RecordLink></strong>
              <div className="ip-muted" style={{ fontSize: 12, marginTop: 3 }}>
                #{customer.CODIGO}
                {customer.CPF_CNPJ ? ` · ${formatCpfCnpj(customer.CPF_CNPJ)}` : ""}
                {customer.PESSOA
                  ? ` · ${customer.PESSOA === "FIS" ? "Pessoa física" : customer.PESSOA === "JUR" ? "Pessoa jurídica" : customer.PESSOA}`
                  : ""}
              </div>
            </div>
          </TableCell>
        );
        if (compactIdentity && (column === "CIDADE" || column === "COD_ERP")) {
          return <TableCell key={column} data-label={CUSTOMER_COLUMNS[column]}>{customer[column] || "—"}</TableCell>;
        }
        return <TableCell key={column} data-label={CUSTOMER_COLUMNS[column]}>{customerCell(customer, column, openDetails)}</TableCell>;
      })}
      <TableCell data-label="Ações" align="right" sx={{ whiteSpace: "nowrap" }}>
        <div className="flex justify-end gap-1">
          <OperationalIconButton
            label={`Editar ${name}`}
            tooltip={system ? "Cadastro do sistema somente para consulta" : "Editar cliente"}
            disabled={system}
            onClick={() => openEditModalHandler(customer)}
          >
            <UiIcon name="edit" scale="row" style={{ color: "var(--ip-warning)" }} />
          </OperationalIconButton>
          <OperationalIconButton
            label={`Ver ficha de ${name}`}
            tooltip="Ver ficha e agenda"
            onClick={openDetails}
          >
            <UiIcon icon={ClipboardList} scale="row" style={{ color: "var(--ip-accent)" }} />
          </OperationalIconButton>
          <OperationalIconButton
            label={`Ver contatos de ${name}`}
            tooltip="Ver contatos"
            onClick={() => openContactModalHandler(customer)}
          >
            <UiIcon icon={ContactRound} scale="row" style={{ color: "var(--ip-success)" }} />
          </OperationalIconButton>
          <CustomerChangeHistoryAction
            customerId={customer.CODIGO}
            customerName={name}
            iconOnly
            accessibleLabel={`Ver registro de alterações de ${name}`}
          />
        </div>
      </TableCell>
    </TableRow>
  );
}
