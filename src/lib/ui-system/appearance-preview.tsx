import { CheckCheck, LayoutGrid, MessagesSquare, SendHorizontal, UsersRound } from "lucide-react";
import type { CSSProperties } from "react";
import { ChatPriorityMark, chatPriorityHighlight } from "@/lib/components/chat-priority";
import { WppChatPriority } from "@/lib/sdk-local/types/whatsapp.types";
import { customWallpaperCss, type AppearancePreferences } from "./theme-preference";
import { uiCssVariables, type UiMode } from "./tokens";

interface PreviewProps extends Omit<AppearancePreferences, "preference"> {
  mode: UiMode;
  description: string;
}

export function AppearancePreview({
  mode, profile, style, density, wallpaper, customPalette, customWallpaper, font, textColor, description,
}: PreviewProps) {
  const priority = WppChatPriority.URGENCY;
  const priorityColor = chatPriorityHighlight(priority);
  const previewStyle = {
    ...uiCssVariables(mode, profile, style, density, customPalette, { font, textColor }),
    colorScheme: mode,
  } as CSSProperties;

  return (
    <figure className="ip-appearance-preview">
      <figcaption>Prévia do atendimento</figcaption>
      <div
        className="ip-appearance-sample"
        role="img"
        aria-label={`Prévia do atendimento · Nível urgente com bandeira no cabeçalho · Aviso de transferência na cor terciária · ${description}`}
        data-ui-theme={mode}
        data-ui-palette={profile}
        data-ui-wallpaper={wallpaper}
        data-ui-style={style}
        data-ui-density={density}
        style={{
          ...previewStyle,
          ...customWallpaperCss(wallpaper, customWallpaper),
        } as CSSProperties}
      >
        <div className="ip-sample-rail" aria-hidden="true">
          <span>
            <LayoutGrid />
          </span>
          <span className="ip-sample-active">
            <MessagesSquare />
          </span>
          <span>
            <UsersRound />
          </span>
        </div>
        <div className="ip-sample-queue" aria-hidden="true">
          <div className="ip-sample-heading">Atendimentos</div>
          <div className="ip-sample-contact ip-sample-contact--selected">
            <span className="ip-sample-avatar">LM</span>
            <div>
              <strong style={{ color: priorityColor }}>Lia Martins</strong>
              <small>Qual o horário?</small>
            </div>
          </div>
          <div className="ip-sample-contact">
            <span className="ip-sample-avatar">AC</span>
            <div>
              <strong>Alex Costa</strong>
              <small>Obrigado!</small>
            </div>
          </div>
        </div>
        <div className="ip-sample-chat" aria-hidden="true">
          <div className="ip-sample-heading">
            <div className="ip-sample-chat-title">
              <span style={{ color: priorityColor }}>Lia Martins</span>
              <ChatPriorityMark value={priority} variant="flag" />
            </div>
            <div className="ip-sample-contact-meta">
              <span>(11) 90000-0101</span>
            </div>
          </div>
          <div className="ip-sample-history">
            <div className="ip-sample-bubble">Qual o horário?</div>
            <div className="ip-sample-bubble ip-sample-bubble--out">
              Hoje, às 14h. <CheckCheck size={12} />
            </div>
            <div className="ip-sample-bubble ip-sample-bubble--system">Atendimento transferido</div>
          </div>
          <div className="ip-sample-composer">
            <span>Mensagem</span>
            <span className="ip-sample-send">
              <SendHorizontal size={12} /> Enviar
            </span>
          </div>
        </div>
      </div>
      <div
        className="ip-preview-monitor"
        style={previewStyle}
        role="img"
        aria-label="Prévia da Monitoria · Nível urgente com bandeira"
      >
        <div className="ip-preview-monitor-title" aria-hidden="true">Prévia da Monitoria</div>
        <div
          className="ip-preview-monitor-row"
          aria-hidden="true"
        >
          <span style={{ color: priorityColor }}>Lia Martins</span>
          <ChatPriorityMark value={priority} variant="badge" />
        </div>
      </div>
    </figure>
  );
}
