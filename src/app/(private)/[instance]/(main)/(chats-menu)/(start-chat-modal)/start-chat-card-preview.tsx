import { UiIcon } from "@/lib/ui-system/icons";
import { ActionIcon } from "@/lib/ui-system/action-icons";
import {
  CalendarClock,
  Columns2,
  Contact,
  History,
  List,
  MessageCircle,
  Monitor,
  PanelTopOpen,
  ShoppingBag,
  Smartphone,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useRef, useState } from "react";
import { ChatStatus, StartChatCardContent } from "./start-chat-card-content";
import {
  START_CHAT_MODELS,
  type StartChatCardModel,
  type StartChatCardSummary,
} from "./start-chat-card.types";
import card from "./start-chat-card.module.css";
import styles from "./start-chat-card-settings.module.css";

const descriptions: Record<StartChatCardModel, [LucideIcon, string]> = {
  team: [Users, "Responsável, atendimento atual e próximo retorno"],
  compact: [List, "Mais contatos visíveis na lista"],
  agenda: [CalendarClock, "Dia, horário e destinatário em destaque"],
  profile: [Contact, "Dados do cadastro, unidade e função do contato"],
  timeline: [History, "Da última atividade ao próximo contato"],
  channels: [Columns2, "Próximos retornos por WhatsApp e telefonia"],
  purchases: [ShoppingBag, "Última compra, pedidos e ticket médio"],
  message: [MessageCircle, "Trecho da última mensagem do cliente"],
  portfolio: [Wallet, "Carteira, setor e responsável pelo cliente"],
  details: [PanelTopOpen, "Expanda o card para ver mais informações"],
};
const models = Object.keys(START_CHAT_MODELS) as StartChatCardModel[];
const customer = { CODIGO: 4821, COD_ERP: "772", CPF_CNPJ: "11222333000181" };
const agent = "Amanda Coelho";

// Uma única amostra por abertura. Nenhuma referência ao cliente ou à conversa da sessão.
function example(): StartChatCardSummary {
  const today = new Date();
  function at(days: number, hour: number) {
    return new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + days, hour, 30),
    ).toISOString();
  }
  const telephony = { channel: "TELEFONIA", at: at(1, 14), operator: "Ana Ribeiro" } as const;
  return {
    contactId: 1,
    customerId: customer.CODIGO,
    status: "ok",
    agenda: "ok",
    owner: "Carlos Vieira",
    next: telephony,
    telephony,
    whatsapp: { channel: "WHATSAPP", at: at(3, 12), operator: "Bruno Alves" },
    sector: "Vendas",
    unit: "Serra Gaúcha",
    role: "Compradora",
    city: "Caxias do Sul",
    wallet: "Indústria",
    note: "Prefere receber orçamentos pela manhã.",
    lastEvent: { at: at(-1, 18), label: "Orçamento enviado", operator: "Carlos Vieira" },
    commercial: "ok",
    purchases: { lastAt: at(-7, 16), lastAmount: 1860, count: 8, average: 1420 },
    messageAccess: "ok",
    message: { at: at(-1, 19), text: "Consegue manter a entrega para sexta-feira?" },
  };
}

function SampleCard({ model }: { model: StartChatCardModel }) {
  const [summary] = useState(example);
  return (
    <div role="region" aria-label="Prévia do card" data-model={model} className={card.card}>
      <div className={card.header}>
        {model !== "compact" && (
          <span className={styles.avatar} aria-hidden="true">
            CD
          </span>
        )}
        <div className={card.identity}>
          <div className={card.name}>
            Camila Duarte
            {!["team", "compact", "profile", "timeline"].includes(model) && (
              <ChatStatus active agent={agent} />
            )}
          </div>
          <div className={card.company}>
            <span>Oficina Verde Ltda</span>
            <span>(54) 9••••-0000</span>
            {model !== "profile" && <span>Código ERP {customer.COD_ERP}</span>}
          </div>
        </div>
        <div className={card.actions} aria-hidden="true">
          <span className={styles.sampleActions}>
            <ActionIcon name="note-pencil" />
            <ActionIcon name="info" />
            <ActionIcon name="arrows-left-right" />
          </span>
        </div>
      </div>
      <StartChatCardContent
        model={model}
        active
        agent={agent}
        summary={summary}
        customer={customer}
      />
    </div>
  );
}

interface PreviewProps {
  current: StartChatCardModel;
  model: StartChatCardModel;
  disabled: boolean;
  onSelect: (model: StartChatCardModel) => void;
}

export default function StartChatCardPreview({ current, model, disabled, onSelect }: PreviewProps) {
  const [mobile, setMobile] = useState(false);
  const preview = useRef<HTMLDivElement>(null);
  return (
    <div className={styles.layout}>
      <div className={styles.models} role="group" aria-label="Modelos disponíveis">
        {models.map((key) => (
          <button
            key={key}
            type="button"
            disabled={disabled}
            aria-pressed={model === key}
            onClick={(event) => {
              onSelect(key);
              if (event.detail && window.matchMedia("(max-width: 740px)").matches) {
                preview.current?.scrollIntoView({ block: "start" });
              }
            }}
          >
            <UiIcon icon={descriptions[key][0]} scale="metadata" />
            {START_CHAT_MODELS[key]}
            {current === key && <UiIcon name="finish" className={styles.activeMark} />}
          </button>
        ))}
      </div>
      <div className={styles.preview} ref={preview}>
        <div className={styles.tools}>
          <span>Prévia com dados fictícios</span>
          <div role="group" aria-label="Tamanho da prévia" className={styles.devices}>
            <button
              type="button"
              aria-label="Prévia no computador"
              aria-pressed={!mobile}
              onClick={() => setMobile(false)}
            >
              <UiIcon icon={Monitor} />
            </button>
            <button
              type="button"
              aria-label="Prévia no celular"
              aria-pressed={mobile}
              onClick={() => setMobile(true)}
            >
              <UiIcon icon={Smartphone} />
            </button>
          </div>
        </div>
        <div className={styles.example} data-mobile={mobile}>
          <div className={styles.caption} aria-live="polite">
            <strong>{START_CHAT_MODELS[model]}</strong>
            {descriptions[model][1]}
          </div>
          <SampleCard model={model} />
        </div>
      </div>
    </div>
  );
}
