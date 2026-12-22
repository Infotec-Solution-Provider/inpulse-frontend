"use client";

import { Alert, Box, Button, LinearProgress, Stack, TextField } from "@mui/material";
import { Headphones } from "lucide-react";
import { UserAdvanced } from "./crm-user-registration-fields";
import { operatorGrid, OperatorHeading } from "./crm-user-form-layout";
import { useEffect, useState } from "react";
import usersService, {
  type UpsertSipConfigPayload,
  type SipConfigDTO,
} from "@/lib/services/users.service";
import { useOperatorSettings, type OperatorSettingProps } from "./crm-user-settings-state";

const fields = {
  RAMAL_SIP: "Ramal SIP",
  IP_SERVIDOR_SIP: "Servidor SIP",
  LOGIN_SIP: "Login SIP",
  USRID_SIP: "Identificador SIP",
  CODECS_SIP: "Codecs SIP",
} as const;
type PublicField = keyof typeof fields;
const values = (data: SipConfigDTO | null) =>
  Object.fromEntries(
    (Object.keys(fields) as PublicField[]).map((field) => [field, data?.[field] ?? ""]),
  ) as Record<PublicField, string>;
const read = (id: number, context: OperatorSettingProps["context"], signal: AbortSignal) =>
  usersService.getUserSipConfig(id, context, signal);

export default function CrmUserSipPanel(props: OperatorSettingProps) {
  const [baseline, setBaseline] = useState<SipConfigDTO | null>(null);
  const [draft, setDraft] = useState(() => values(null));
  const [password, setPassword] = useState("");
  const [configuration, setConfiguration] = useState("");
  const [loaded, setLoaded] = useState(false);
  const accept = (data: SipConfigDTO | null) => {
    setBaseline(data);
    setDraft(values(data));
    setPassword("");
    setConfiguration("");
    setLoaded(true);
  };
  const state = useOperatorSettings(props, read, accept);
  const dirty =
    Object.entries(draft).some(
      ([key, value]) => value !== (baseline?.[key as PublicField] ?? ""),
    ) ||
    !!password ||
    !!configuration;
  useEffect(() => {
    props.onDirtyChange?.(dirty);
  }, [dirty, props.onDirtyChange]);
  const disabled = state.loading || state.saving || state.uncertain || !loaded;
  const save = () => {
    const changes: UpsertSipConfigPayload = {
      RAMAL_SIP: draft.RAMAL_SIP.trim() || null,
      IP_SERVIDOR_SIP: draft.IP_SERVIDOR_SIP.trim() || null,
      LOGIN_SIP: draft.LOGIN_SIP.trim() || null,
      USRID_SIP: draft.USRID_SIP.trim() || null,
      CODECS_SIP: draft.CODECS_SIP.trim() || null,
      ...(password ? { SENHA_SIP: password } : {}),
      ...(configuration ? { CFG_CONFIG_SIP: configuration } : {}),
    };
    void state.save(
      (context) => usersService.upsertUserSipConfig(props.userId, changes, context),
      accept,
      "Configuração SIP salva.",
    );
  };
  const field = (key: PublicField) => (
    <TextField
      size="small"
      label={fields[key]}
      value={draft[key]}
      disabled={disabled}
      autoComplete="off"
      onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
    />
  );
  return (
    <Stack gap={1.5}>
      <OperatorHeading icon={Headphones}>Conta SIP do operador</OperatorHeading>
      {state.loading && <LinearProgress aria-label="Carregando conta SIP" />}
      {state.error && (
        <Alert
          severity="error"
          action={<Button onClick={state.reload}>Conferir valores salvos</Button>}
        >
          {state.error}
        </Alert>
      )}
      {state.success && !dirty && <Alert severity="success">{state.success}</Alert>}
      {loaded && (
        <>
          <Box sx={operatorGrid}>
            {field("RAMAL_SIP")}
            {field("IP_SERVIDOR_SIP")}
            {field("LOGIN_SIP")}
            <TextField
              size="small"
              label={baseline?.hasPassword ? "Nova senha SIP" : "Senha SIP"}
              type="password"
              autoComplete="new-password"
              disabled={disabled}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              helperText={
                baseline?.hasPassword
                  ? "Senha configurada. Deixe em branco para manter."
                  : "Nenhuma senha configurada."
              }
            />
          </Box>
          <UserAdvanced title="Configuração avançada da conta SIP">
            <Box sx={operatorGrid}>
              {field("USRID_SIP")}
              {field("CODECS_SIP")}
              <TextField
                size="small"
                sx={{ gridColumn: "1 / -1" }}
                label="Nova configuração SIP"
                type="password"
                autoComplete="off"
                disabled={disabled}
                value={configuration}
                onChange={(event) => setConfiguration(event.target.value)}
                helperText={
                  baseline?.hasConfiguration
                    ? "Configuração presente. Deixe em branco para manter."
                    : undefined
                }
              />
            </Box>
          </UserAdvanced>
        </>
      )}
      {loaded && (
        <Button
          type="button"
          variant="outlined"
          sx={{ alignSelf: "flex-start" }}
          disabled={disabled || !dirty}
          onClick={save}
        >
          Salvar SIP
        </Button>
      )}
    </Stack>
  );
}
