"use client";

import { Alert, Button, LinearProgress, MenuItem, Stack, TextField } from "@mui/material";
import { useState } from "react";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { UserRole } from "@/lib/sdk-local";
import { metaManagementService, type MetaChannel } from "@/lib/services/meta-management.service";
import { CrmPage } from "@/lib/ui-system";
import { SettingsSections } from "@/lib/ui-system/settings-sections";
import { MetaCostsPanel } from "./meta-costs";
import { formatMetaChannel } from "./meta-display";
import { MetaNumberPanel } from "./meta-numbers";
import { useMetaQuery } from "./meta-query";
import { MetaTemplates } from "./meta-templates";

export default function MetaPage() {
  const { instance, token, user } = useAuthContext();
  const { loaded, parameters } = useWhatsappContext();
  if (user?.NIVEL !== UserRole.ADMIN) {
    return <Alert severity="warning">Perfil sem acesso a esta funcionalidade.</Alert>;
  }
  if (!loaded) return <LinearProgress aria-label="Carregando permissões" />;
  if (!isFeatureEnabled(parameters, FEATURE_FLAGS.metaManagement)) {
    return <Alert severity="warning">Funcionalidade indisponível para esta instância.</Alert>;
  }
  if (!token) return null;

  return (
    <CrmPage title="Meta" description="Gerencie templates, números e custos do WhatsApp Business da sua empresa.">
      <MetaManagement key={`${instance}:${user.CODIGO}`} token={token} />
    </CrmPage>
  );
}

function MetaManagement({ token }: { token: string }) {
  const [selected, setSelected] = useState<number | null>(null);
  const [activeSection, setActiveSection] = useState("templates");
  const { state, reload } = useMetaQuery(metaManagementService.listChannels);
  if (state.phase === "loading") return <LinearProgress aria-label="Carregando canais oficiais" />;
  if (state.phase === "failed") {
    return (
      <Alert severity="error" action={<Button color="inherit" onClick={reload}>Tentar novamente</Button>}>
        {state.message}
      </Alert>
    );
  }
  const channels = state.data;
  const channel = channels.length === 1 ? channels[0] : channels.find(({ clientId }) => selected === clientId);
  const labelCounts = new Map<string, number>();
  for (const item of channels) {
    const label = formatMetaChannel(item);
    labelCounts.set(label, (labelCounts.get(label) ?? 0) + 1);
  }
  const channelLabel = (item: MetaChannel) => {
    const label = formatMetaChannel(item);
    return (labelCounts.get(label) ?? 0) > 1 ? `${label} · Canal #${item.clientId}` : label;
  };
  return (
    <Stack spacing={2}>
      {channels.length > 0 && (
        <TextField
          select
          label="Canal oficial"
          size="small"
          value={channel?.clientId ?? ""}
          onChange={(event) => setSelected(Number(event.target.value))}
          sx={{ width: { xs: "100%", sm: "min(100%, 408px)" } }}
        >
          {channels.map((item) => (
            <MenuItem key={item.clientId} value={item.clientId}>
              {channelLabel(item)}
            </MenuItem>
          ))}
        </TextField>
      )}
      {channel?.managementMode === "pricing-only" ? (
        <>
          <Alert severity="info">Canal habilitado para consulta de custos.</Alert>
          <MetaCostsPanel clientId={channel.clientId} token={token} />
        </>
      ) : (
        <MetaChannelSections
          channel={channel ? { clientId: channel.clientId, label: channelLabel(channel) } : null}
          missingChannelMessage={channels.length
            ? "Selecione um canal oficial para gerenciar seus templates, número e perfil comercial."
            : "Nenhum canal oficial do WhatsApp está disponível para gerenciamento nesta instância."}
          token={token}
          active={activeSection}
          onChange={setActiveSection}
        />
      )}
    </Stack>
  );
}

function MetaChannelSections({ channel, missingChannelMessage, token, active, onChange }: {
  channel: { clientId: number; label: string } | null;
  missingChannelMessage: string;
  token: string;
  active: string;
  onChange: (section: string) => void;
}) {
  const [opened, setOpened] = useState(() => new Set([active]));
  function changeSection(next: string) {
    if (!opened.has(next)) setOpened(new Set([...opened, next]));
    onChange(next);
  }
  const missingChannel = <Alert severity="info">{missingChannelMessage}</Alert>;
  return (
    <SettingsSections
      label="Gerenciamento Meta"
      value={active}
      onChange={changeSection}
      sections={[
        {
          id: "templates",
          label: "Templates",
          content: opened.has("templates") && (channel
            ? <MetaTemplates key={channel.clientId} clientId={channel.clientId} channelLabel={channel.label} token={token} />
            : missingChannel),
        },
        {
          id: "number",
          label: "Número e perfil",
          content: opened.has("number") && (channel
            ? <MetaNumberPanel key={channel.clientId} clientId={channel.clientId} token={token} />
            : missingChannel),
        },
        {
          id: "costs",
          label: "Custos e orçamentos",
          content: opened.has("costs") && <MetaCostsPanel clientId={channel?.clientId} token={token} />,
        },
      ]}
    />
  );
}
