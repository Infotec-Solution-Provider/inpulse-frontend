"use client";

import { Alert, Button, LinearProgress, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { useState } from "react";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { UserRole } from "@/lib/sdk-local";
import { metaManagementService, type MetaAccount } from "@/lib/services/meta-management.service";
import { CrmPage } from "@/lib/ui-system";
import { SettingsSections } from "@/lib/ui-system/settings-sections";
import { MetaNumbers } from "./meta-numbers";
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
    <CrmPage title="Meta" description="Gerencie os templates e os números do WhatsApp Business da sua empresa.">
      <MetaManagement key={`${instance}:${user.CODIGO}`} token={token} />
    </CrmPage>
  );
}

function MetaManagement({ token }: { token: string }) {
  const [accountId, setAccountId] = useState("");
  const { state, reload } = useMetaQuery(metaManagementService.listAccounts);
  if (state.phase === "loading") return <LinearProgress aria-label="Carregando contas da Meta" />;
  if (state.phase === "failed") {
    return (
      <Alert severity="error" action={<Button color="inherit" onClick={reload}>Tentar novamente</Button>}>
        {state.message}
      </Alert>
    );
  }
  if (!state.data.length) {
    return <Alert severity="info">Nenhuma conta oficial do WhatsApp Business está habilitada para gerenciamento nesta instância.</Alert>;
  }

  const account = state.data.find(({ id }) => accountId === id) ?? state.data[0];
  return (
    <Stack spacing={2}>
      {state.data.length === 1 ? (
        <Typography variant="subtitle1">Conta WhatsApp Business: {account.name}</Typography>
      ) : (
        <TextField
          select
          label="Conta WhatsApp Business"
          size="small"
          value={account.id}
          onChange={(event) => setAccountId(event.target.value)}
          sx={{ width: { xs: "100%", sm: "min(100%, 408px)" } }}
        >
          {state.data.map((item) => (
            <MenuItem key={item.id} value={item.id}>{item.name} · {item.id}</MenuItem>
          ))}
        </TextField>
      )}
      <MetaAccountSections key={account.id} account={account} token={token} />
    </Stack>
  );
}

function MetaAccountSections({ account, token }: { account: MetaAccount; token: string }) {
  const [active, setActive] = useState("templates");
  const [openedNumbers, setOpenedNumbers] = useState(false);
  function changeSection(next: string) {
    setActive(next);
    if (next === "numbers") setOpenedNumbers(true);
  }
  return (
    <SettingsSections
      label="Gerenciamento Meta"
      value={active}
      onChange={changeSection}
      sections={[
        {
          id: "templates",
          label: "Templates",
          content: <MetaTemplates accountId={account.id} accountName={account.name} token={token} />,
        },
        {
          id: "numbers",
          label: "Números e perfil",
          content: openedNumbers && <MetaNumbers accountId={account.id} token={token} />,
        },
      ]}
    />
  );
}
