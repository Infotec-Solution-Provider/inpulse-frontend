import { CheckCheck, LayoutGrid, MessagesSquare, SendHorizontal, UsersRound } from "lucide-react";
import type { CSSProperties } from "react";
import type { AppearancePreferences } from "./theme-preference";
import { uiCssVariables, type UiMode } from "./tokens";

interface PreviewProps extends Omit<AppearancePreferences, "preference"> {
  mode: UiMode;
  description: string;
}

export function AppearancePreview({ mode, profile, style, density, description }: PreviewProps) {
  return (
    <figure className="ip-appearance-preview">
      <figcaption>Prévia do atendimento</figcaption>
      <div
        className="ip-appearance-sample"
        role="img"
        aria-label={`Prévia do atendimento · ${description}`}
        data-ui-theme={mode}
        data-ui-palette={profile}
        data-ui-style={style}
        data-ui-density={density}
        style={uiCssVariables(mode, profile, style, density) as CSSProperties}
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
              <strong>Lia Martins</strong>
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
          <div className="ip-sample-heading">Lia Martins</div>
          <div className="ip-sample-history">
            <div className="ip-sample-bubble">Qual o horário?</div>
            <div className="ip-sample-bubble ip-sample-bubble--out">
              Hoje, às 14h. <CheckCheck size={12} />
            </div>
          </div>
          <div className="ip-sample-composer">
            <span>Mensagem</span>
            <span className="ip-sample-send">
              <SendHorizontal size={12} /> Enviar
            </span>
          </div>
        </div>
      </div>
    </figure>
  );
}
