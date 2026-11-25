"use client";
import { useMemo, useState } from "react";
import { Alert, LinearProgress } from "@mui/material";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import useInternalChatContext from "@/app/(private)/[instance]/internal-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { resolveSectorNamespace } from "@/lib/sector-namespace";
import { UserRole } from "@/lib/sdk-local";
import {
  flowStudioApi,
  type NamedItem,
  type Operator,
} from "@/lib/services/message-flow-studio.service";
import { CrmPage } from "@/lib/ui-system";
import { Field } from "./step-form";
import StudioLibrary from "./flow-library";
import "./studio.css";

export default function MessageFlowsPage() {
  const { instance, token, user } = useAuthContext();
  const { parameters, loaded, sectors, tenantPolicy } = useWhatsappContext();
  const { users = [] } = useInternalChatContext() || {};
  if (user?.NIVEL !== UserRole.ADMIN)
    return <Alert severity="warning">Perfil sem acesso a esta funcionalidade.</Alert>;
  if (!loaded) return <LinearProgress aria-label="Carregando permissões" />;
  if (!isFeatureEnabled(parameters, FEATURE_FLAGS.messageFlowEditor))
    return <Alert severity="warning">Funcionalidade indisponível para esta instância.</Alert>;
  if (!token) return null;
  const namespace = resolveSectorNamespace(instance, user.SETOR, tenantPolicy);
  const operators = users
    .filter((u) => u.ATIVO === "SIM")
    .map((u) => ({
      id: u.CODIGO,
      name: u.NOME_EXIBICAO || u.NOME,
      admin: u.NIVEL === UserRole.ADMIN,
      sector: u.SETOR,
    }));
  return (
    <CrmPage
      title="Fluxos de mensagens"
      description="Configure o caminho das mensagens recebidas em cada setor do WhatsApp."
    >
      <Workspace
        key={instance + ":" + user.CODIGO}
        token={token}
        botsEnabled={isFeatureEnabled(parameters, FEATURE_FLAGS.triage)}
        sectors={sectors || []}
        operators={operators}
        crmByWhatsapp={namespace.crmByWhatsapp}
      />
    </CrmPage>
  );
}

function Workspace({
  token,
  botsEnabled,
  sectors,
  operators,
  crmByWhatsapp,
}: {
  token: string;
  botsEnabled: boolean;
  sectors: NamedItem[];
  operators: (Operator & { sector: number })[];
  crmByWhatsapp: ReadonlyMap<number, number>;
}) {
  const [selected, select] = useState<number | null>(null),
    [dirty, setDirty] = useState(false);
  const sector =
    sectors.find((s) => s.id === selected) || (sectors.length === 1 ? sectors[0] : null);
  const api = useMemo(() => flowStudioApi(token, sector?.id ?? 0), [token, sector?.id]);
  return (
    <div className="fs-studio">
      <div className="fs-sector">
        <Field label="Setor">
          <select
            value={sector?.id || ""}
            onChange={(e) => {
              if (dirty && !window.confirm("Descartar as alterações para trocar de setor?")) return;
              select(Number(e.target.value) || null);
            }}
          >
            <option value="">Selecione um setor</option>
            {sectors.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {sector ? (
        <StudioLibrary
          key={sector.id}
          api={api}
          botsEnabled={botsEnabled}
          sector={sector}
          users={operators.filter((u) => u.sector === (crmByWhatsapp.get(sector.id) ?? sector.id))}
          onDirty={setDirty}
        />
      ) : (
        <Alert severity="info">
          {sectors.length
            ? "Selecione o setor para ver o fluxo em uso e os rascunhos."
            : "Nenhum setor de WhatsApp disponível para esta instância."}
        </Alert>
      )}
    </div>
  );
}
