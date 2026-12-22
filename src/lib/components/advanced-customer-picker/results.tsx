import { ChevronLeft, ChevronRight } from "lucide-react";
import { useId, useState } from "react";
import { formatCustomerDocument } from "@/lib/customer-document";
import { formatContactPhoneInput } from "@/lib/crm-contact-phone";
import { displayName, place, type CustomerOption } from "./model";

export function clientCount(n: number) {
  return n.toLocaleString("pt-BR") + (n === 1 ? " cliente" : " clientes");
}

export type CountLabels = readonly [string, string] | false;
export const appointments = ["agendamento", "agendamentos"] as const;
export function appointmentCount(n: number, labels: CountLabels = appointments) {
  return labels ? n.toLocaleString("pt-BR") + " " + labels[n === 1 ? 0 : 1] : "";
}

export function CustomerRow({
  countLabels = appointments,
  item,
  groupName,
  multiple,
  checked,
  disabled,
  onChange,
}: {
  countLabels?: CountLabels;
  item: CustomerOption;
  groupName: string;
  multiple: boolean;
  checked: boolean;
  disabled: boolean;
  onChange: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const name = displayName(item);
  const previous = item.historicalNames.filter((entry) => entry && entry !== name);
  const document =
    item.document && /^(\d{11}|\d{14})$/.test(item.document)
      ? formatCustomerDocument(item.document, "CPF_CNPJ")
      : item.document;
  const phone =
    item.phone && /^\d{10,11}$/.test(item.phone.replace(/[()\s.-]/g, ""))
      ? formatContactPhoneInput(item.phone)
      : item.phone;
  const status = item.status === "SIM" ? "Ativo" : item.status === "NAO" ? "Inativo" : item.status;
  const details = [
    ["Telefone", phone],
    ["E-mail", item.email],
    ["Responsável pelo cadastro", item.ownerName],
    ["Campanha do cadastro", item.campaignName],
    ["Código ERP", item.erpCode],
    ["Situação", status],
  ].filter(([, value]) => value);

  return (
    <div className="cp-record" data-checked={checked}>
      <label className="cp-choice">
        <input
          type={multiple ? "checkbox" : "radio"}
          name={groupName}
          checked={checked}
          disabled={disabled}
          onChange={onChange}
        />
        <span>
          <strong>{name}</strong>
          {item.tradeName && item.tradeName !== name && (
            <span className="cp-muted">{item.tradeName}</span>
          )}
          {!!previous.length && (
            <span className="cp-muted">Na transferência · {previous.join(", ")}</span>
          )}
          {item.removed && <span className="cp-removed">Cadastro removido</span>}
        </span>
        <span className="cp-place">
          {place(item)}
          {document && <span className="cp-muted">{document}</span>}
        </span>
        {countLabels && (
          <span className="cp-quantity">
            <strong>{item.count.toLocaleString("pt-BR")}</strong>
            {countLabels[item.count === 1 ? 0 : 1]}
          </span>
        )}
      </label>
      {!!details.length && (
        <div className="cp-details">
          <button
            type="button"
            className="cp-link"
            aria-expanded={expanded}
            aria-controls={expanded ? detailsId : undefined}
            onClick={() => setExpanded(!expanded)}
          >
            <ChevronRight size={14} aria-hidden />
            {expanded ? "Ocultar detalhes" : "Ver detalhes"}
          </button>
          {expanded && (
            <dl id={detailsId} className="cp-grid">
              {details.map(([label, value]) => (
                <div key={label}>
                  <dt className="cp-muted">{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
    </div>
  );
}

export function Pager({
  page,
  pages,
  disabled,
  onChange,
}: {
  page: number;
  pages: number;
  disabled: boolean;
  onChange: (n: number) => void;
}) {
  return (
    <div className="cp-flex cp-page" aria-hidden={!pages}>
      <button
        type="button"
        aria-label="Página anterior de clientes"
        disabled={disabled || page <= 1}
        onClick={() => onChange(page - 1)}
      >
        <ChevronLeft size={17} aria-hidden />
      </button>
      <span>
        <span className="cp-page-prefix">Página </span>
        {page} de {pages}
      </span>
      <button
        type="button"
        aria-label="Próxima página de clientes"
        disabled={disabled || page >= pages}
        onClick={() => onChange(page + 1)}
      >
        <ChevronRight size={17} aria-hidden />
      </button>
    </div>
  );
}
