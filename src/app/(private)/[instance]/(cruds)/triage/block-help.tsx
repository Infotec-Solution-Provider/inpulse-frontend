import Tooltip from "@mui/material/Tooltip";
import { Info } from "lucide-react";
import type { BlockType } from "@/lib/services/triage.service";
import { blockNames } from "./graph";
import s from "./triage.module.css";

const descriptions: Record<BlockType, string> = {
  message: "Envia o texto ao cliente e segue imediatamente para a próxima etapa.",
  question: "Faz a pergunta e aguarda a resposta do cliente. A resposta pode ser usada nas próximas etapas e aparece no resumo do atendimento.",
  menu: "Mostra as opções e aguarda a escolha do cliente. Cada opção leva à etapa definida para ela.",
  condition: "Compara uma resposta anterior com o valor configurado. Se forem iguais, segue pelo caminho Sim. Caso contrário, segue pelo Não.",
  hours: "Verifica o dia e a hora no fuso do bot e segue pelo caminho de dentro ou de fora do expediente.",
  handoff: "Encerra a participação do bot e encaminha a conversa ao setor escolhido, com o resumo das respostas.",
  ai_agent: "Encerra o bot e passa a conversa ao agente escolhido. Se ele não puder assumir, a conversa segue para a equipe de contingência.",
};

export function BlockHelp({ type }: { type: BlockType }) {
  return (
    <Tooltip title={descriptions[type]} describeChild arrow>
      <button type="button" className={s.blockHelp} aria-label={`Sobre a etapa: ${blockNames[type]}`}>
        <Info size={15} aria-hidden="true" />
      </button>
    </Tooltip>
  );
}
