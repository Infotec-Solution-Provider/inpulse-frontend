"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Alert,
  Button,
  Chip,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import { isAxiosError, type AxiosInstance } from "axios";
import { Plus, RotateCw } from "lucide-react";
import { CrmPage, OperationalIconButton } from "@/lib/ui-system";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import ChannelSectors from "./channel-sectors";

const path = "/api/whatsapp/meta/channel-settings";
type Official = {
  id: number;
  name: string;
  phone: string | null;
  WABAAccountId: string | null;
  WABAPhoneId: string | null;
  isActive: boolean;
};
type Props = { api: AxiosInstance; token: string };
function config(token: string, signal: AbortSignal) {
  return {
    headers: { Authorization: "Bearer " + token },
    signal,
    skipAuthInjection: true,
    skipAuthRefresh: true,
  };
}

export default function OfficialChannels({
  api,
  token,
  children,
}: Props & { children: ReactNode }) {
  const [rows, setRows] = useState<Official[]>();
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState<{ applied: boolean; active: boolean }>();
  const [editing, setEditing] = useState<Official | "new">();
  const [query, setQuery] = useState("");
  const refresh = () => setRevision((v) => v + 1);
  useEffect(() => {
    const request = new AbortController();
    setError(false);
    setRows(undefined);
    api
      .get<Official[]>(path, config(token, request.signal))
      .then(({ data }) => {
        if (!request.signal.aborted) setRows(data);
      })
      .catch(() => {
        if (!request.signal.aborted) setError(true);
      });
    return () => request.abort();
  }, [api, token, revision]);
  const term = query.trim().toLowerCase();
  const visible = rows?.filter((row) =>
    [row.name, row.phone, row.WABAAccountId, row.WABAPhoneId].some((value) =>
      value?.toLowerCase().includes(term),
    ),
  );
  return (
    <CrmPage
      title="Canais WhatsApp"
      description="Gerencie os números oficiais vinculados ao WhatsApp Business da Meta."
      breadcrumbs={[{ label: "Canais WhatsApp" }]}
      actions={
        <OperationalIconButton label="Atualizar canais" tone="info" onClick={refresh}>
          <RotateCw />
        </OperationalIconButton>
      }
    >
      {children}
      <Stack spacing={2}>
        <Stack direction={{ xs: "column", sm: "row" }} gap={1} justifyContent="space-between">
          <TextField
            size="small"
            label="Buscar por nome, telefone ou ID"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            sx={{ minWidth: { sm: 300 } }}
          />
          <Button
            variant="contained"
            startIcon={<Plus />}
            disabled={!rows}
            onClick={() => setEditing("new")}
          >
            Cadastrar canal oficial
          </Button>
        </Stack>
        {notice && (
          <Alert
            onClose={() => setNotice(undefined)}
            severity={notice.applied ? "success" : "warning"}
          >
            {!notice.applied
              ? "Canal salvo, mas a configuração não foi aplicada no serviço. Salve novamente para tentar reaplicar."
              : notice.active
                ? "Canal salvo. Confira os setores com acesso e a configuração do webhook na Meta."
                : "Canal salvo como inativo."}
          </Alert>
        )}
        {error ? (
          <Alert severity="error" action={<Button onClick={refresh}>Tentar novamente</Button>}>
            Não foi possível consultar os canais oficiais.
          </Alert>
        ) : !rows ? (
          <span role="status">Carregando canais oficiais…</span>
        ) : !rows.length ? (
          <Alert severity="info">
            Nenhum canal oficial cadastrado. Tenha em mãos o ID da conta WABA, o ID do telefone e o
            token de acesso.
          </Alert>
        ) : (
          !visible?.length && <Typography>Nenhum canal encontrado.</Typography>
        )}
        {visible?.map((row) => (
          <Paper key={row.id} variant="outlined" sx={{ p: 2 }}>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              alignItems={{ sm: "center" }}
              justifyContent="space-between"
              gap={1}
            >
              <Stack spacing={0.5} sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
                <Typography fontWeight={600}>
                  {row.name} · {row.phone || "Telefone pendente"}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Conta WABA {row.WABAAccountId || "pendente"} · ID do telefone{" "}
                  {row.WABAPhoneId || "pendente"}
                </Typography>
              </Stack>
              <Stack direction="row" gap={1} alignItems="center">
                <Chip
                  size="small"
                  color={row.isActive ? "success" : "default"}
                  label={row.isActive ? "Ativo no CRM" : "Inativo no CRM"}
                />
                {row.isActive && (
                  <ChannelSectors
                    path={path + "/sectors"}
                    clientId={row.id}
                    channelName={row.name}
                    onSaved={refresh}
                  />
                )}
                <Button onClick={() => setEditing(row)} aria-label={"Editar " + row.name}>
                  Editar
                </Button>
              </Stack>
            </Stack>
          </Paper>
        ))}
      </Stack>
      {editing && (
        <Editor
          api={api}
          token={token}
          row={editing === "new" ? undefined : editing}
          close={() => setEditing(undefined)}
          saved={(applied, active) => {
            setEditing(undefined);
            setQuery("");
            setNotice({ applied, active });
            refresh();
          }}
        />
      )}
    </CrmPage>
  );
}

function Editor({
  api,
  token,
  row,
  close,
  saved,
}: Props & {
  row?: Official;
  close: () => void;
  saved: (applied: boolean, active: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const needsToken = !row?.WABAAccountId || !row?.WABAPhoneId;
  return (
    <CrmDialog
      open
      fullWidth
      maxWidth="sm"
      onClose={() => {
        if (!busy) close();
      }}
      aria-labelledby="official-title"
    >
      <form
        autoComplete="off"
        onSubmit={async (event) => {
          event.preventDefault();
          if (pending.current) return;
          const form = new FormData(event.currentTarget);
          const active = form.has("active");
          const body = {
            name: form.get("name"),
            accountId: form.get("accountId"),
            phoneId: form.get("phoneId"),
            isActive: active,
            token: form.get("credential") || undefined,
          };
          const request = new AbortController();
          pending.current = request;
          setBusy(true);
          setMessage("");
          try {
            const options = config(token, request.signal);
            const { data } = row
              ? await api.put(path + "/" + row.id, body, options)
              : await api.post(path, body, options);
            if (!request.signal.aborted) saved(data.applied === true, active);
          } catch (reason) {
            const detail = isAxiosError(reason) && reason.response?.data?.message;
            if (!request.signal.aborted)
              setMessage(
                typeof detail === "string"
                  ? detail
                  : "Não foi possível confirmar a gravação. Atualize a lista antes de tentar novamente.",
              );
          } finally {
            pending.current = null;
            if (!request.signal.aborted) setBusy(false);
          }
        }}
      >
        <DialogTitle id="official-title">
          {row ? "Editar canal oficial" : "Cadastrar canal oficial"}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} pt={1}>
            {message && <Alert severity="error">{message}</Alert>}
            <TextField
              required
              disabled={busy}
              label="Nome do canal"
              name="name"
              defaultValue={row?.name}
              slotProps={{ htmlInput: { maxLength: 191 } }}
            />
            <TextField
              required
              disabled={busy}
              label="ID da conta WhatsApp Business (WABA)"
              name="accountId"
              defaultValue={row?.WABAAccountId}
              slotProps={{
                htmlInput: {
                  readOnly: !!row?.WABAAccountId,
                  pattern: "[1-9][0-9]{0,31}",
                  inputMode: "numeric",
                },
              }}
            />
            <TextField
              required
              disabled={busy}
              label="ID do telefone"
              name="phoneId"
              defaultValue={row?.WABAPhoneId}
              slotProps={{
                htmlInput: {
                  readOnly: !!row?.WABAPhoneId,
                  pattern: "[1-9][0-9]{0,31}",
                  inputMode: "numeric",
                },
              }}
              helperText={
                needsToken
                  ? "O CRM consulta o número na Meta pelo ID do telefone."
                  : "Para trocar a conta ou o telefone, cadastre outro canal."
              }
            />
            <TextField
              required={needsToken}
              disabled={busy}
              label="Token de acesso da Meta"
              type="password"
              name="credential"
              autoComplete="new-password"
              helperText={
                needsToken
                  ? "Use o token com acesso à conta informada."
                  : "Deixe em branco para manter o token atual."
              }
            />
            <FormControlLabel
              control={
                <Switch disabled={busy} name="active" defaultChecked={row?.isActive ?? false} />
              }
              label="Ativo no CRM"
            />
            <Typography variant="body2">
              A ativação exige um número conectado na Meta. Configure o webhook na Meta para receber
              mensagens.
            </Typography>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={close}>
            Cancelar
          </Button>
          <Button disabled={busy} variant="contained" type="submit">
            {busy ? "Salvando…" : "Salvar canal"}
          </Button>
        </DialogActions>
      </form>
    </CrmDialog>
  );
}
