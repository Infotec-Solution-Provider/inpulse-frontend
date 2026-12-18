"use client";
import { monitorHighlight } from "./monitor-highlight";
import type { ReactNode } from "react";

import { useAuthContext } from "@/app/auth-context";
import monitorService, { type MonitorPeoplePage, type MonitorPeopleSearchColumn } from "@/lib/services/monitor.service";
import { readRequestLimitMessage } from "@/lib/utils/read-request-limit";
import { Alert, Button } from "@mui/material";
import { useEffect, useId, useRef, useState } from "react";
import formatCpfCnpj from "@/lib/utils/format-cnpj";
import type { SearchMatch } from "../search-fields";
import { MonitorSearchMatches } from "./search-field-controls";
import { MonitorRequestGate } from "../request-gate";

export type MonitorConversationTarget =
  | { contactId: number; name: string }
  | { customerId: number; name: string; phone: string | null };

type SearchResult =
  | { status: "loading" }
  | { status: "ready"; data: MonitorPeoplePage }
  | { status: "error"; message: string };

type Props = {
  searchText: string;
  searchColumn: MonitorPeopleSearchColumn;
  hasConversations: boolean;
  onSelect: (target: MonitorConversationTarget) => void;
};

export default function MonitorPeopleResults({ searchText, searchColumn, hasConversations, onSelect }: Props) {
  const { token } = useAuthContext();
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const [result, setResult] = useState<SearchResult>({ status: "loading" });
  const requestGate = useRef(new MonitorRequestGate());
  const panelId = useId();
  const open = expanded ?? !hasConversations;

  useEffect(() => {
    if (!token) return;
    const gate = requestGate.current;
    setResult({ status: "loading" });
    const timer = setTimeout(async () => {
      const request = gate.begin();
      if (!request) return;
      try {
        const data = await monitorService.searchPeople({ searchText, searchColumn, page }, request.controller.signal);
        if (gate.isCurrent(request)) setResult({ status: "ready", data });
      } catch (error) {
        if (!gate.isCurrent(request)) return;
        gate.recordFailure(error);
        setResult({
          status: "error",
          message: readRequestLimitMessage(error) || "Não foi possível buscar clientes e contatos.",
        });
      } finally {
        gate.complete(request);
      }
    }, Math.max(0, gate.retryAfterUntil - Date.now()));

    return () => {
      clearTimeout(timer);
      gate.invalidate();
    };
  }, [attempt, page, searchColumn, searchText, token]);

  const data = result.status === "ready" ? result.data : null;
  const hasResults = Boolean(data?.contacts.length || data?.customers.length);
  if (hasConversations && data && !hasResults && page === 1) return null;

  const highlight = (matches?: SearchMatch[]) => monitorHighlight(searchText, matches);
  return (
    <section aria-label="Clientes e contatos" className="ip-card my-2 rounded-xl border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Clientes e contatos</h2>
        <Button size="small" aria-expanded={open} aria-controls={panelId} onClick={() => setExpanded(!open)}>
          {open ? "Ocultar cadastros" : "Mostrar cadastros"}
        </Button>
      </div>
      <div id={panelId} hidden={!open} aria-busy={result.status === "loading"}>
        {result.status === "loading" && <p role="status" className="ip-muted text-sm">Buscando cadastros…</p>}
        {result.status === "error" && (
          <Alert severity="warning" action={<Button color="inherit" onClick={() => setAttempt((value) => value + 1)}>Tentar novamente</Button>}>
            {result.message}
          </Alert>
        )}
        {data && !hasResults && <p className="ip-muted text-sm">Nenhum cadastro encontrado para esta busca.</p>}
        {hasResults && data && (
          <ul aria-label="Cadastros encontrados" className="m-0 list-none space-y-1 p-0">
            {[
              ...data.contacts.map((contact) => ({
                key: `contact-${contact.id}`, name: contact.name,
                title: highlight(contact.searchMatches)("contactName", contact.name),
                details: ["Contato WhatsApp", contact.phone && highlight(contact.searchMatches)("phone", contact.phone)],
                searchMatches: contact.searchMatches, rank: contact.exactSearchMatch ? 2 : Number(Boolean(contact.prefixSearchMatch)),
                target: { contactId: contact.id, name: contact.name },
              })),
              ...data.customers.map((customer) => ({
                key: `customer-${customer.id}`, name: customer.name,
                title: highlight(customer.searchMatches)("legalName", customer.name),
                details: [
                  "Cliente CRM",
                  customer.searchMatches?.includes("customerCode") && <>Código do cliente {highlight(customer.searchMatches)("customerCode", String(customer.id))}</>,
                  customer.erp && <>Código ERP {highlight(customer.searchMatches)("erpCode", customer.erp)}</>,
                  customer.document && highlight(customer.searchMatches)("document", formatCpfCnpj(customer.document)),
                  customer.phone && highlight(customer.searchMatches)("phone", customer.phone),
                ],
                searchMatches: customer.searchMatches, rank: customer.exactSearchMatch ? 2 : Number(Boolean(customer.prefixSearchMatch)),
                target: { customerId: customer.id, name: customer.name, phone: customer.phone },
              })),
            ].sort((a, b) => b.rank - a.rank).map((person) => (
              <PersonRow key={person.key} name={person.name} title={person.title} details={person.details}
                searchMatches={person.searchMatches} onStart={() => onSelect(person.target)} />
            ))}
          </ul>
        )}
        {data && (data.hasNext || page > 1) && (
          <nav aria-label="Paginação de clientes e contatos" className="flex flex-wrap items-center justify-end gap-1">
            <Button size="small" disabled={page === 1} onClick={() => setPage(page - 1)}>Cadastros anteriores</Button>
            <span className="ip-muted text-sm">Página {page}</span>
            <Button size="small" disabled={!data.hasNext} onClick={() => setPage(page + 1)}>Próximos cadastros</Button>
          </nav>
        )}
      </div>
    </section>
  );
}

function PersonRow({ name, title, details, searchMatches, onStart }: {
  name: string;
  title: ReactNode;
  details: ReactNode[];
  searchMatches?: SearchMatch[];
  onStart: () => void;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2">
      <div className="min-w-0 break-words">
        <p className="text-sm font-semibold">{title}</p>
        <p className="ip-muted text-xs">{details.filter(Boolean).map((value, i) => <span key={i}>{i > 0 && " · "}{value}</span>)}</p>
        <MonitorSearchMatches matches={searchMatches} />
      </div>
      <Button size="small" aria-label={`Iniciar conversa com ${name}`} onClick={onStart}>Iniciar conversa</Button>
    </li>
  );
}
