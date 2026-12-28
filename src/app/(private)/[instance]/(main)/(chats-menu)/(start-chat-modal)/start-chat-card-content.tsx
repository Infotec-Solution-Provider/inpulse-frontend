import type { Customer } from "@/lib/sdk-local";
import { OperationalIconButton } from "@/lib/ui-system/actions";
import { UiIcon, type UiIconName } from "@/lib/ui-system/icons";
import formatCpfCnpj from "@/lib/utils/format-cnpj";
import { Chip } from "@mui/material";
import { Headset, Store } from "lucide-react";
import { useId, useState, type ReactElement, type ReactNode } from "react";
import { formatScheduleDate, SCHEDULE_TIME_ZONE } from "../(schedules-modal)/schedule-query";
import type {
  CardSchedule,
  StartChatCardModel,
  StartChatCardSummary,
} from "./start-chat-card.types";
import styles from "./start-chat-card.module.css";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const shortDate = new Intl.DateTimeFormat("pt-BR", {
  timeZone: SCHEDULE_TIME_ZONE,
  dateStyle: "short",
});
const hour = new Intl.DateTimeFormat("pt-BR", { timeZone: SCHEDULE_TIME_ZONE, timeStyle: "short" });
const dayMonth = new Intl.DateTimeFormat("pt-BR", {
  timeZone: SCHEDULE_TIME_ZONE,
  day: "2-digit",
  month: "short",
});
const channels = {
  TELEFONIA: { label: "Telefonia", icon: "phone" },
  WHATSAPP: { label: "WhatsApp", icon: "conversations" },
} as const;

type StatusProps = { active: boolean; agent: string | null };

export function ChatStatus({ active, agent }: StatusProps) {
  const full = agent ? `Em atendimento com ${agent}` : undefined;
  const names = agent?.trim().split(/\s+/) ?? [];
  const short =
    names.length > 1 ? `${names[0]} ${names[names.length - 1][0].toUpperCase()}.` : agent;
  return (
    <Chip
      className={active ? styles.chip : `${styles.chip} ${styles.free}`}
      size="small"
      color={active ? "warning" : "success"}
      label={short ? `Em atendimento com ${short}` : active ? "Em atendimento" : "Disponível"}
      title={full}
      aria-label={full}
    />
  );
}

function Field({
  label,
  icon,
  children,
  tone,
}: {
  label: string;
  icon?: UiIconName | ReactElement;
  children?: ReactNode;
  tone?: string;
}) {
  return (
    <div>
      <div className={styles.label}>
        {typeof icon === "string" ? <UiIcon name={icon} scale="metadata" /> : icon}
        {label}
      </div>
      <div className={`${styles.value} ${tone ?? ""}`}>{children || "—"}</div>
    </div>
  );
}

function Meta({ label, children }: { label: string; children?: ReactNode }) {
  return children ? (
    <span className={styles.meta}>
      {label} <strong>{children}</strong>
    </span>
  ) : null;
}

function unavailable(agenda: StartChatCardSummary["agenda"]) {
  if (agenda === "restricted") return "Agenda restrita";
  if (agenda === "ok") return "Sem agendamento";
  return "Agenda indisponível";
}

function recipient(schedule: CardSchedule) {
  return schedule.operator || "Destinatário não informado";
}

function ScheduleTime({ schedule }: { schedule: CardSchedule }) {
  return <time dateTime={schedule.at}>{formatScheduleDate(schedule.at)}</time>;
}

function NextSchedule({
  summary,
  inline = false,
}: {
  summary: StartChatCardSummary;
  inline?: boolean;
}) {
  const next = summary.agenda === "ok" ? summary.next : null;
  const channel = next && channels[next.channel];
  const icon = channel?.icon ?? "calendar";
  if (inline) {
    return (
      <span className={styles.meta}>
        <UiIcon name={icon} scale="metadata" />
        {next && channel ? (
          <>
            {channel.label} · <ScheduleTime schedule={next} /> · <strong>{recipient(next)}</strong>
          </>
        ) : (
          unavailable(summary.agenda)
        )}
      </span>
    );
  }
  return (
    <Field
      label={channel ? `Próximo · ${channel.label}` : "Próximo agendamento"}
      icon={icon}
      tone={next ? styles.accent : styles.muted}
    >
      {next ? (
        <>
          {recipient(next)} · <ScheduleTime schedule={next} />
        </>
      ) : (
        unavailable(summary.agenda)
      )}
    </Field>
  );
}

function HighlightSchedule({ summary }: { summary: StartChatCardSummary }) {
  const schedule = summary.agenda === "ok" && summary.next;
  const date = schedule && new Date(schedule.at);
  if (!date || !Number.isFinite(date.getTime())) {
    if (summary.status === "unlinked") {
      return (
        <div className={styles.calendar}>
          <UiIcon name="calendar" />
          <Field label="Próximo agendamento · WhatsApp">{unavailable(summary.agenda)}</Field>
        </div>
      );
    }
    return (
      <div className={styles.inline}>
        <NextSchedule summary={summary} inline />
      </div>
    );
  }
  const parts = dayMonth.formatToParts(date);
  const channel = channels[schedule.channel];
  return (
    <div className={styles.calendar}>
      <time dateTime={schedule.at} className={styles.day}>
        <b>{parts.find(({ type }) => type === "day")?.value}</b>
        {parts.find(({ type }) => type === "month")?.value.replace(".", "")}
      </time>
      <div className={styles.grow}>
        <strong>
          {schedule.operator ? `Agendado para ${schedule.operator}` : recipient(schedule)}
        </strong>
        <div className={styles.meta}>
          <UiIcon name={channel.icon} scale="metadata" />
          {channel.label} · {shortDate.format(date)}
        </div>
      </div>
      <span className={styles.hour}>{hour.format(date)}</span>
    </div>
  );
}

function ChannelSchedules({ summary }: { summary: StartChatCardSummary }) {
  const unlinked = summary.status === "unlinked";
  if (summary.agenda === "restricted" || (!unlinked && !summary.whatsapp && !summary.telephony)) {
    return (
      <div className={styles.inline}>
        {summary.agenda === "ok"
          ? "Sem agendamento de WhatsApp ou telefonia"
          : unavailable(summary.agenda)}
      </div>
    );
  }
  const next = summary.agenda === "ok" ? summary.next?.channel : undefined;
  const first = next ?? (unlinked || summary.whatsapp ? "WHATSAPP" : "TELEFONIA");
  const order: CardSchedule["channel"][] = [first, first === "WHATSAPP" ? "TELEFONIA" : "WHATSAPP"];
  return (
    <div className={styles.dual}>
      {order.map((channel) => {
        const schedule = channel === "WHATSAPP" ? summary.whatsapp : summary.telephony;
        return (
          <div key={channel} className={styles.channel} data-next={next === channel}>
            <div className={styles.meta}>
              <UiIcon name={channels[channel].icon} scale="metadata" />
              {channels[channel].label}
              {next === channel && " · Próximo"}
            </div>
            {unlinked && channel === "TELEFONIA" ? (
              <span className={styles.muted}>Requer cliente vinculado</span>
            ) : schedule ? (
              <>
                <b>{recipient(schedule)}</b>
                <ScheduleTime schedule={schedule} />
              </>
            ) : (
              <span className={styles.muted}>{unavailable(summary.agenda)}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function PurchaseSummary({ summary }: { summary: StartChatCardSummary }) {
  const { commercial, purchases } = summary;
  if (summary.status === "unlinked") {
    return (
      <div className={styles.sales}>
        <div className={styles.label}>
          <UiIcon icon={Store} scale="metadata" />
          <strong>Resumo de compras</strong>
        </div>
        O histórico de compras depende de um cliente vinculado.
      </div>
    );
  }
  if (commercial !== "ok" || !purchases) {
    return (
      <div className={styles.inline}>
        {commercial === "restricted" ? "Compras restritas" : "Compras indisponíveis"}
      </div>
    );
  }
  const last = purchases.lastAt ? Date.parse(purchases.lastAt) : NaN;
  return (
    <div className={`${styles.columns} ${styles.sales}`}>
      <Field
        label={
          Number.isFinite(last) ? `Última compra · ${shortDate.format(last)}` : "Última compra"
        }
      >
        {purchases.lastAmount != null ? brl.format(purchases.lastAmount) : "—"}
      </Field>
      <Field label="Últimos 12 meses">
        {purchases.count} {purchases.count === 1 ? "pedido" : "pedidos"}
      </Field>
      <Field label="Ticket médio">
        {purchases.average != null ? brl.format(purchases.average) : "—"}
      </Field>
    </div>
  );
}

function LastMessage({ summary }: { summary: StartChatCardSummary }) {
  if (summary.messageAccess !== "ok") {
    return (
      <div className={styles.inline}>
        {summary.messageAccess === "restricted" ? "Mensagem restrita" : "Mensagem indisponível"}
      </div>
    );
  }
  const unlinked = summary.status === "unlinked";
  if (!summary.message && !unlinked)
    return <div className={styles.inline}>Sem mensagem de texto disponível</div>;
  return (
    <div className={styles.bubble}>
      <div className={styles.bubbleTop}>
        <span>
          <UiIcon name="conversations" scale="metadata" /> Última mensagem do{" "}
          {unlinked ? "contato" : "cliente"}
        </span>
        {summary.message && (
          <time dateTime={summary.message.at}>{formatScheduleDate(summary.message.at)}</time>
        )}
      </div>
      {summary.message?.text ?? "Sem mensagem de texto disponível"}
    </div>
  );
}

type CardCustomer = Pick<Customer, "CODIGO" | "COD_ERP" | "CPF_CNPJ">;

function ContactProfile({ summary, since }: { summary: StartChatCardSummary; since?: string }) {
  return (
    <div className={`${styles.profile} ${styles.contactProfile}`}>
      <Field label="Código do contato">{summary.contactId}</Field>
      <Field label="Contato desde">{since}</Field>
      <Field label="Setor">{summary.sector}</Field>
      <Field label="Carteira">{summary.wallet}</Field>
    </div>
  );
}

function Details({
  customer,
  summary,
  since,
}: {
  customer: CardCustomer | null;
  summary: StartChatCardSummary;
  since?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const { role, city, unit, note } = summary;
  return (
    <>
      <div className={styles.more}>
        <OperationalIconButton
          label={expanded ? "Ocultar detalhes" : "Ver detalhes"}
          aria-controls={id}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <UiIcon name="chevronDown" />
        </OperationalIconButton>
      </div>
      <div id={id} hidden={!expanded}>
        {summary.status === "unlinked" ? (
          <ContactProfile summary={summary} since={since} />
        ) : (
          <div className={styles.expanded}>
            <Meta label="Função">{role}</Meta>
            <Meta label="Cidade">{city}</Meta>
            <Meta label="Unidade">{unit}</Meta>
            <Meta label="Código do cliente">{customer?.CODIGO}</Meta>
            {note && <span className={styles.note}>{note}</span>}
            {!role && !city && !unit && !customer?.CODIGO && !note && (
              <span>Sem detalhes adicionais</span>
            )}
          </div>
        )}
      </div>
    </>
  );
}

type ContentProps = StatusProps & {
  model: StartChatCardModel;
  summary: StartChatCardSummary;
  customer: CardCustomer | null;
  contactCreatedAt?: Date;
};

export function StartChatCardContent({
  model,
  summary,
  customer,
  active,
  agent,
  contactCreatedAt,
}: ContentProps) {
  const { lastEvent, agenda, city, unit, role, sector, wallet } = summary;
  const next = agenda === "ok" ? summary.next : null;
  const unlinked = summary.status === "unlinked";
  const created = unlinked && contactCreatedAt ? new Date(contactCreatedAt).getTime() : NaN;
  const since = Number.isFinite(created) ? shortDate.format(created) : undefined;
  const contactLabel = since ? "Contato desde" : "Código do contato";
  const contactValue = since ?? summary.contactId;
  const label = unlinked ? contactLabel : "Responsável";
  const value = unlinked ? contactValue : summary.owner || "Não informado";
  const identityTag = (
    <span className={styles.meta}>
      <UiIcon name="operator" scale="metadata" />
      {label} <strong>{value}</strong>
    </span>
  );
  const status = <ChatStatus active={active} agent={agent} />;
  const current = agent || (active ? "Em atendimento" : "Disponível");
  const nextTag = <NextSchedule summary={summary} inline />;

  switch (model) {
    case "team":
      return (
        <div className={styles.columns}>
          <Field label={label} icon="operator">
            {value}
          </Field>
          <Field
            label={agent ? "Em atendimento com" : "Atendimento"}
            icon={<UiIcon icon={Headset} scale="metadata" />}
            tone={active ? styles.busy : styles.online}
          >
            {current}
          </Field>
          <NextSchedule summary={summary} />
        </div>
      );
    case "compact":
      return (
        <div className={styles.inline}>
          {status}
          {identityTag}
          {nextTag}
        </div>
      );
    case "agenda":
      return (
        <>
          <HighlightSchedule summary={summary} />
          <div className={styles.strip}>
            {identityTag}
            <Meta label="Unidade">{unit}</Meta>
          </div>
        </>
      );
    case "profile":
      return (
        <>
          {unlinked ? (
            <ContactProfile summary={summary} since={since} />
          ) : (
            <div className={styles.profile}>
              <Field label="Código ERP">{customer?.COD_ERP}</Field>
              <Field label="CPF/CNPJ">{formatCpfCnpj(customer?.CPF_CNPJ ?? null)}</Field>
              <Field label="Cidade">{city}</Field>
              <Field label="Unidade">{unit}</Field>
              <Field label="Responsável">{value}</Field>
              <Field label="Função do contato">{role}</Field>
            </div>
          )}
          <div className={styles.strip}>
            {status}
            {nextTag}
          </div>
        </>
      );
    case "timeline":
      return (
        <>
          <div className={styles.timeline}>
            <div className={styles.event}>
              {unlinked ? (
                <>
                  <span className={styles.muted}>{contactLabel}</span>
                  <b>{contactValue}</b>
                </>
              ) : (
                <>
                  <span className={styles.muted}>
                    {lastEvent ? formatScheduleDate(lastEvent.at) : "Última atividade"}
                  </span>
                  <b>{lastEvent?.label || "Sem registro disponível"}</b>
                  {lastEvent?.operator}
                </>
              )}
            </div>
            <div className={styles.event}>
              <span className={styles.muted}>Agora</span>
              <b>{active ? "Em atendimento" : "Disponível"}</b>
              {agent}
            </div>
            <div className={styles.event}>
              <span className={styles.muted}>
                {next ? <ScheduleTime schedule={next} /> : "Próximo contato"}
              </span>
              <b className={styles.accent}>
                {next ? channels[next.channel].label : unavailable(agenda)}
              </b>
              {next && recipient(next)}
            </div>
          </div>
          {!unlinked && (
            <div className={styles.strip}>
              {identityTag}
              {summary.commercial === "ok" && summary.purchases?.lastAt && (
                <Meta label="Última compra">{formatScheduleDate(summary.purchases.lastAt)}</Meta>
              )}
            </div>
          )}
        </>
      );
    case "channels":
      return (
        <>
          <ChannelSchedules summary={summary} />
          <div className={styles.strip}>
            {identityTag}
            <Meta label="Setor">{sector}</Meta>
          </div>
        </>
      );
    case "purchases":
    case "message":
      return (
        <>
          {model === "purchases" ? (
            <PurchaseSummary summary={summary} />
          ) : (
            <LastMessage summary={summary} />
          )}
          <div className={styles.strip}>
            {identityTag}
            {nextTag}
          </div>
        </>
      );
    case "portfolio":
      return (
        <div className={styles.portfolio}>
          <div className={styles.team}>
            <div className={styles.label}>
              <UiIcon icon={Store} scale="metadata" />
              <strong>Carteira · {wallet || "Não informada"}</strong>
            </div>
            <Meta label="Setor">{sector || "Não informado"}</Meta>
            <Meta label="Unidade">{unit}</Meta>
          </div>
          <div className={styles.owner}>
            <Field label={unlinked ? contactLabel : "Responsável pelo cliente"} icon="operator">
              {value}
            </Field>
            <NextSchedule summary={summary} />
          </div>
        </div>
      );
    case "details":
      return (
        <>
          <div className={styles.inline}>
            {identityTag}
            {nextTag}
          </div>
          <Details customer={customer} summary={summary} since={since} />
        </>
      );
  }
}
