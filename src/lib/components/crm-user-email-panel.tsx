"use client";

import {
  Alert,
  Box,
  Button,
  Divider,
  LinearProgress,
  MenuItem,
  Autocomplete,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { Send, Signature } from "lucide-react";
import { operatorGrid, OperatorHeading, OperatorSwitch } from "./crm-user-form-layout";
import { useEffect, useState } from "react";
import crmUserSettings, {
  type OperatorEmailAccount,
  type OperatorEmailSnapshot,
} from "@/lib/services/crm-user-settings.service";
import { useOperatorSettings, type OperatorSettingProps } from "./crm-user-settings-state";

const accountDraft = (account: OperatorEmailAccount | null) => ({
  fromEmail: account?.fromEmail ?? "",
  fromName: account?.fromName ?? "",
  host: account?.host ?? "",
  port: String(account?.port ?? 587),
  username: account?.username ?? "",
  active: account?.active ?? true,
});

export default function CrmUserEmailPanel(
  props: OperatorSettingProps & { contactEmail?: string; contactName?: string },
) {
  const [snapshot, setSnapshot] = useState<OperatorEmailSnapshot | null>(null);
  const [account, setAccount] = useState(() => accountDraft(null));
  const [attempted, setAttempted] = useState(false);
  const [password, setPassword] = useState("");
  const [signature, setSignature] = useState("");
  const [typeIds, setTypeIds] = useState<number[]>([]);
  const resetAccount = (data: OperatorEmailAccount | null) => {
    setAccount(accountDraft(data));
    setAttempted(false);
    setPassword("");
  };
  const accept = (data: OperatorEmailSnapshot) => {
    setSnapshot(data);
    resetAccount(data.account);
    setSignature(data.signature ?? "");
    setTypeIds(data.typeIds);
  };
  const state = useOperatorSettings(props, crmUserSettings.getEmail, accept);
  const original = accountDraft(snapshot?.account ?? null);
  const accountDirty = JSON.stringify(account) !== JSON.stringify(original) || !!password;
  const signatureDirty = !!snapshot?.signatureSupported && signature !== (snapshot.signature ?? "");
  const typesDirty =
    !!snapshot?.typesSupported &&
    (snapshot.typeIds.length !== typeIds.length ||
      snapshot.typeIds.some((id) => !typeIds.includes(id)));
  const profileDirty = signatureDirty || typesDirty;
  useEffect(() => {
    props.onDirtyChange?.(accountDirty || profileDirty);
  }, [accountDirty, profileDirty, props.onDirtyChange]);

  const disabled = state.loading || state.saving || state.uncertain;
  const port = Number(account.port);
  const needsPassword = !snapshot?.account || (account.active && !snapshot.account.hasPassword);
  const validEmail = (address: string) =>
    address.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address);
  const contact = props.contactEmail?.trim() || "";
  const errors = {
    fromEmail:
      !validEmail(account.fromEmail.trim()) && "Informe o e-mail usado para enviar as mensagens.",
    fromName: !account.fromName.trim() && "Informe o nome que o destinatário verá.",
    host:
      !/^[a-zA-Z0-9.-]{1,253}$/.test(account.host.trim()) &&
      "Informe apenas o servidor, sem protocolo ou porta.",
    username: !account.username.trim() && "Informe o usuário fornecido pelo provedor.",
    password: needsPassword && !password && "Informe a senha de aplicativo do provedor.",
    port: ![465, 587].includes(port) && "Selecione a conexão indicada pelo provedor.",
  };
  const validation = (key: keyof typeof errors) => ({
    error: attempted && !!errors[key],
    helperText: (attempted && errors[key]) || undefined,
  });
  const saveAccount = () => {
    if (!snapshot || !accountDirty) return;
    setAttempted(true);
    if (Object.values(errors).some(Boolean)) return;
    void state.save(
      (context) =>
        crmUserSettings.saveEmailAccount(
          props.userId,
          {
            expectedVersion: snapshot.account?.version ?? 0,
            fromEmail: account.fromEmail.trim(),
            fromName: account.fromName.trim(),
            host: account.host.trim(),
            port,
            username: account.username.trim(),
            active: account.active,
            ...(password ? { password } : {}),
          },
          context,
        ),
      (saved) => {
        setSnapshot((current) => current && { ...current, ...saved });
        resetAccount(saved.account);
      },
      "Conta individual salva.",
    );
  };
  const saveProfile = () => {
    if (!snapshot || !profileDirty || [...signature].length > 255) return;
    void state.save(
      (context) =>
        crmUserSettings.saveEmailProfile(
          props.userId,
          {
            ...(signatureDirty ? { signature: signature || null } : {}),
            ...(typesDirty ? { typeIds } : {}),
          },
          {
            ...(signatureDirty ? { signature: snapshot.signature } : {}),
            ...(typesDirty ? { typeIds: snapshot.typeIds } : {}),
          },
          context,
        ),
      (saved) => {
        setSnapshot((current) => current && { ...current, ...saved });
        setSignature(saved.signature ?? "");
        setTypeIds(saved.typeIds);
      },
      "Assinatura e tipos de e-mail salvos.",
    );
  };

  return (
    <Stack gap={1.5}>
      {state.loading && <LinearProgress aria-label="Carregando conta de e-mail" />}
      {state.error && (
        <Alert
          severity="error"
          action={<Button onClick={state.reload}>Conferir valores salvos</Button>}
        >
          {state.error}
        </Alert>
      )}
      {state.success && !(profileDirty || accountDirty) && (
        <Alert severity="success">{state.success}</Alert>
      )}
      {snapshot && (
        <>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
            gap={1}
            flexWrap="wrap"
          >
            <OperatorHeading icon={Send}>Conta individual de envio</OperatorHeading>
            {validEmail(contact) && account.fromEmail !== contact && (
              <Button
                disabled={disabled}
                onClick={() =>
                  setAccount({
                    ...account,
                    fromEmail: contact,
                    fromName: account.fromName || props.contactName?.trim().slice(0, 120) || "",
                    username: account.username || contact,
                  })
                }
              >
                Usar e-mail de contato
              </Button>
            )}
          </Stack>
          {snapshot.mode !== "INDIVIDUAL" && (
            <Alert severity="info">
              {snapshot.mode === "GENERAL"
                ? "A empresa usa o remetente geral. A conta individual será usada quando o modo individual for selecionado."
                : "O modo de envio ainda não foi configurado no módulo de e-mail."}
            </Alert>
          )}
          <Box sx={operatorGrid}>
            <TextField
              required
              size="small"
              label="E-mail do remetente"
              type="email"
              value={account.fromEmail}
              disabled={disabled}
              {...validation("fromEmail")}
              slotProps={{ htmlInput: { maxLength: 254 } }}
              onChange={(e) => setAccount({ ...account, fromEmail: e.target.value })}
            />
            <TextField
              required
              size="small"
              label="Nome do remetente"
              value={account.fromName}
              disabled={disabled}
              {...validation("fromName")}
              slotProps={{ htmlInput: { maxLength: 120 } }}
              onChange={(e) => setAccount({ ...account, fromName: e.target.value })}
            />
            <TextField
              required
              size="small"
              label="Servidor SMTP"
              placeholder="smtp.empresa.com.br"
              value={account.host}
              disabled={disabled}
              {...validation("host")}
              slotProps={{ htmlInput: { maxLength: 253 } }}
              onChange={(e) => setAccount({ ...account, host: e.target.value })}
            />
            <TextField
              select
              size="small"
              label="Conexão SMTP"
              value={account.port}
              disabled={disabled}
              {...validation("port")}
              onChange={(e) => setAccount({ ...account, port: e.target.value })}
            >
              {errors.port && (
                <MenuItem disabled value={account.port}>
                  Porta anterior ({account.port})
                </MenuItem>
              )}
              <MenuItem value="587">STARTTLS · porta 587</MenuItem>
              <MenuItem value="465">TLS · porta 465</MenuItem>
            </TextField>
            <TextField
              required
              size="small"
              label="Usuário SMTP"
              value={account.username}
              disabled={disabled}
              autoComplete="off"
              {...validation("username")}
              slotProps={{ htmlInput: { maxLength: 254 } }}
              onChange={(e) => setAccount({ ...account, username: e.target.value })}
            />
            <TextField
              size="small"
              required={needsPassword}
              label={snapshot.account?.hasPassword ? "Nova senha SMTP" : "Senha de aplicativo"}
              type="password"
              autoComplete="new-password"
              value={password}
              disabled={disabled}
              slotProps={{ htmlInput: { maxLength: 4096 } }}
              onChange={(e) => setPassword(e.target.value)}
              error={validation("password").error}
              helperText={
                validation("password").helperText ||
                (snapshot.account?.hasPassword
                  ? "Deixe em branco para manter a senha atual."
                  : "Use a senha de aplicativo do provedor de e-mail.")
              }
            />
          </Box>
          <OperatorSwitch
            label="Conta individual ativa"
            checked={account.active}
            disabled={disabled}
            onChange={(active) => setAccount({ ...account, active })}
          />
          <Button
            type="button"
            variant="outlined"
            sx={{ alignSelf: "flex-start" }}
            disabled={disabled || !accountDirty}
            onClick={saveAccount}
          >
            Salvar conta de envio
          </Button>
          {(snapshot.signatureSupported || snapshot.typesSupported) && (
            <>
              <Divider />
              <OperatorHeading icon={Signature}>Assinatura e tipos de e-mail</OperatorHeading>
              {snapshot.signatureSupported && (
                <TextField
                  label="Assinatura de e-mail"
                  value={signature}
                  multiline
                  minRows={3}
                  disabled={disabled}
                  error={[...signature].length > 255}
                  helperText={`${[...signature].length} de 255 caracteres`}
                  onChange={(e) => setSignature(e.target.value)}
                />
              )}
              {snapshot.typesSupported && (
                <Box role="group" aria-label="Tipos de e-mail">
                  {snapshot.types.length ? (
                    <Autocomplete
                      multiple
                      disableCloseOnSelect
                      filterSelectedOptions
                      size="small"
                      disabled={disabled}
                      options={snapshot.types.map((t) => t.id)}
                      value={typeIds}
                      getOptionLabel={(id) =>
                        snapshot.types.find((t) => t.id === id)?.description ??
                        `Tipo #${id} (anterior)`
                      }
                      getOptionKey={(id) => id}
                      onChange={(_, ids) => setTypeIds(ids)}
                      clearText="Limpar seleção"
                      openText="Ver tipos"
                      closeText="Fechar"
                      noOptionsText="Nenhum tipo encontrado"
                      renderInput={(params) => (
                        <TextField
                          {...params}
                          label="Tipos de e-mail disponíveis"
                          placeholder="Buscar tipo"
                          helperText="Estes vínculos diretos também valem no Delphi. Confira a herança por setor ou perfil, os bloqueios e os locais de uso em E-mail → Modelos → Acessos."
                        />
                      )}
                    />
                  ) : (
                    <Typography color="text.secondary">
                      Nenhum tipo de e-mail disponível.
                    </Typography>
                  )}
                </Box>
              )}
              <Button
                type="button"
                variant="outlined"
                sx={{ alignSelf: "flex-start" }}
                disabled={disabled || !profileDirty || [...signature].length > 255}
                onClick={saveProfile}
              >
                Salvar assinatura e tipos
              </Button>
            </>
          )}
        </>
      )}
    </Stack>
  );
}
