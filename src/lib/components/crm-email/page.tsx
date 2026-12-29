"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  LinearProgress,
  MenuItem,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { useAuthContext } from "@/app/auth-context";
import { EmailClient, emailError, states } from "./client";
import type { Importer, ImporterRow, Job, Settings } from "./types";
import { Composer } from "./composer";
import { Catalog } from "./catalog";

const smtpUnavailable = "O envio aguarda a habilitação do SMTP.";

export default function EmailPage() {
  const { token, instance, user } = useAuthContext();
  if (!token || !instance || !user)
    return <Alert severity="info">Autentique-se para acessar emails.</Alert>;
  if (user.NIVEL === "EXTERNO")
    return <Alert severity="warning">Seu perfil não permite envio de emails do CRM.</Alert>;
  return (
    <EmailWorkspace
      key={`${instance}:${token}`}
      token={token}
      instance={instance}
      isAdmin={user.NIVEL === "ADMIN"}
    />
  );
}
export function EmailWorkspace({
  token,
  instance,
  isAdmin,
}: {
  token: string;
  instance: string;
  isAdmin: boolean;
}) {
  const client = useMemo(() => new EmailClient(token, instance), [token, instance]);
  const router = useRouter(),
    pathname = usePathname(),
    searchParams = useSearchParams();
  const requestedTab = searchParams?.get("tab");
  const [catalogDirty, setCatalogDirty] = useState(false);
  const tab =
    requestedTab === "tracking"
      ? 1
      : requestedTab === "accounts"
        ? 2
        : requestedTab === "importer" && isAdmin
          ? 3
          : requestedTab === "templates"
            ? 4
            : 0;
  function changeTab(next: number) {
    if (
      tab === 4 &&
      next !== 4 &&
      catalogDirty &&
      !window.confirm("Sair sem salvar as alterações do modelo?")
    )
      return;
    const query = new URLSearchParams(searchParams?.toString());
    if (next === 0) query.delete("tab");
    else query.set("tab", ["send", "tracking", "accounts", "importer", "templates"][next]);
    router.push(`${pathname}${query.size ? `?${query}` : ""}`, { scroll: false });
  }
  const [settings, setSettings] = useState<Settings | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    client
      .settings()
      .then((value) => {
        if (mounted.current) setSettings(value);
      })
      .catch((e) => {
        if (mounted.current) setError(emailError(e));
      });
    return () => {
      mounted.current = false;
    };
  }, [client]);
  async function run(work: () => Promise<void>, keepNotice = false) {
    if (busy) return;
    setBusy(true);
    setError("");
    if (!keepNotice) setNotice("");
    try {
      await work();
    } catch (e) {
      if (mounted.current) setError(emailError(e));
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  const sender = settings?.accounts.find((a) => a.scope === settings.mode && a.active);
  const allowsCampaigns = settings !== null && settings.individualOnly !== true;
  const smtpEnabled = settings?.smtpEnabled !== false;
  const senderSmtpIssue = !smtpEnabled
    ? smtpUnavailable
    : settings?.senderSmtpEnabled === false
      ? sender
        ? "O servidor SMTP do remetente precisa estar autorizado."
        : "Configure uma conta remetente ativa para enviar mensagens."
      : null;
  return (
    <Box
      sx={{
        p: { xs: 1.5, md: 3 },
        maxWidth: tab === 4 || tab === 0 ? 1320 : 1100,
        width: "100%",
        mx: "auto",
        minWidth: 0,
      }}
    >
      <Typography variant="h5" fontWeight={600}>
        E-mail
      </Typography>
      <Typography color="text.secondary">
        Remetente:{" "}
        {sender
          ? `${sender.fromName} <${sender.fromEmail}>`
          : "Nenhuma conta ativa para o modo configurado"}
      </Typography>
      {busy && <LinearProgress />}
      {error && (
        <Alert severity="error" sx={{ my: 1 }}>
          {error}
        </Alert>
      )}
      {notice && (
        <Alert severity="success" sx={{ my: 1 }}>
          {notice}
        </Alert>
      )}
      <Tabs
        value={tab}
        onChange={(_, v) => {
          setNotice("");
          changeTab(v);
        }}
        variant="scrollable"
        scrollButtons="auto"
        sx={{ mb: 2 }}
      >
        <Tab label="Enviar" />
        <Tab label="Acompanhar" />
        <Tab label="Modelos" value={4} />
        <Tab label="Contas" value={2} />
        {isAdmin && <Tab label="Importador" value={3} />}
      </Tabs>
      {tab === 0 && allowsCampaigns && isAdmin && senderSmtpIssue && (!smtpEnabled || sender) && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {senderSmtpIssue}
        </Alert>
      )}
      {tab === 0 && (
        <Composer
          client={client}
          allowsCampaigns={isAdmin && allowsCampaigns}
          senderSmtpIssue={senderSmtpIssue}
          busy={busy}
          run={run}
          onCreated={(job) => {
            setNotice(
              `${job.kind === "CAMPAIGN" ? "Campanha salva para revisão" : "Envio colocado na fila"}. Remetente: ${job.fromEmail}.`,
            );
            changeTab(1);
          }}
        />
      )}
      {tab === 1 && (
        <History
          client={client}
          busy={busy}
          run={run}
          isAdmin={isAdmin}
          allowsCampaigns={allowsCampaigns}
          smtpEnabled={smtpEnabled}
        />
      )}
      {tab === 2 && settings && (
        <Accounts
          settings={settings}
          isAdmin={isAdmin}
          busy={busy}
          run={run}
          client={client}
          onSaved={(value) => {
            setSettings(value);
            setNotice("Configuração salva.");
          }}
        />
      )}
      {tab === 3 && isAdmin && <ImporterPanel client={client} run={run} busy={busy} />}
      {tab === 4 && <Catalog client={client} onDirty={setCatalogDirty} />}
    </Box>
  );
}
type Run = (work: () => Promise<void>, keepNotice?: boolean) => Promise<void>;
function Accounts({
  settings,
  isAdmin,
  busy,
  run,
  client,
  onSaved,
}: {
  settings: Settings;
  isAdmin: boolean;
  busy: boolean;
  run: Run;
  client: EmailClient;
  onSaved: (s: Settings) => void;
}) {
  const [mode, setMode] = useState(settings.mode || ""),
    [scope, setScope] = useState<"GENERAL" | "INDIVIDUAL">("INDIVIDUAL");
  const account = settings.accounts.find((a) => a.scope === scope);
  const [draft, setDraft] = useState({
    fromEmail: "",
    fromName: "",
    host: "",
    port: 587,
    username: "",
    password: "",
    active: true,
  });
  useEffect(() => {
    setDraft({
      fromEmail: account?.fromEmail || "",
      fromName: account?.fromName || "",
      host: account?.host || "",
      port: account?.port || 587,
      username: account?.username || "",
      password: "",
      active: account?.active ?? true,
    });
  }, [account]);
  function field(key: "fromEmail" | "fromName" | "host" | "username" | "password", label: string) {
    return (
      <TextField
        label={label}
        type={key === "password" ? "password" : "text"}
        autoComplete={key === "password" ? "new-password" : "off"}
        value={draft[key]}
        onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
      />
    );
  }
  return (
    <Stack spacing={2}>
      {isAdmin ? (
        <>
          <Typography>Como a empresa enviará emails?</Typography>
          <TextField
            select
            label="Modo de contas"
            value={mode}
            onChange={(e) => setMode(e.target.value as typeof mode)}
          >
            <MenuItem value="">Escolha um modo</MenuItem>
            <MenuItem value="GENERAL">Uma conta geral compartilhada</MenuItem>
            <MenuItem value="INDIVIDUAL">Uma conta individual por usuário</MenuItem>
          </TextField>
          <Button
            disabled={busy || !mode}
            onClick={() =>
              void run(async () => onSaved(await client.configure(mode, settings.version)))
            }
          >
            Salvar modo
          </Button>
        </>
      ) : (
        <Typography>
          Modo da empresa:{" "}
          {settings.mode === "GENERAL"
            ? "Conta geral"
            : settings.mode === "INDIVIDUAL"
              ? "Contas individuais"
              : "Aguardando escolha do administrador"}
        </Typography>
      )}
      <Alert severity="info">
        O envio usa exclusivamente a conta do modo escolhido. Contas individuais pertencem ao
        usuário autenticado. Use senha de aplicativo compatível com o provedor.
      </Alert>
      {isAdmin && (
        <TextField
          select
          label="Conta a configurar"
          value={scope}
          onChange={(e) => setScope(e.target.value as typeof scope)}
        >
          <MenuItem value="GENERAL">Conta geral da empresa</MenuItem>
          <MenuItem value="INDIVIDUAL">Minha conta individual</MenuItem>
        </TextField>
      )}
      {field("fromEmail", "Email remetente")}
      {field("fromName", "Nome do remetente")}
      {field("host", "Servidor SMTP")}
      <TextField
        select
        label="Segurança SMTP"
        value={draft.port}
        onChange={(e) => setDraft({ ...draft, port: Number(e.target.value) })}
      >
        <MenuItem value={587}>STARTTLS obrigatório — porta 587</MenuItem>
        <MenuItem value={465}>TLS — porta 465</MenuItem>
      </TextField>
      {field("username", "Usuário SMTP")}
      {field("password", account ? "Nova senha (vazio preserva a atual)" : "Senha de aplicativo")}
      <FormControlLabel
        control={
          <Checkbox
            checked={draft.active}
            onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
          />
        }
        label="Conta ativa"
      />
      <Button
        disabled={busy}
        variant="contained"
        onClick={() =>
          void run(async () => {
            const { password, ...rest } = draft;
            onSaved(
              await client.account({
                ...rest,
                ...(password ? { password } : {}),
                scope,
                expectedVersion: account?.version ?? 0,
              }),
            );
          })
        }
      >
        Salvar conta
      </Button>
    </Stack>
  );
}
function History({
  client,
  busy,
  run,
  isAdmin,
  allowsCampaigns,
  smtpEnabled,
}: {
  client: EmailClient;
  busy: boolean;
  run: Run;
  isAdmin: boolean;
  allowsCampaigns: boolean;
  smtpEnabled: boolean;
}) {
  const [jobs, setJobs] = useState<Job[]>([]),
    [selected, setSelected] = useState<Job | null>(null);
  async function refresh() {
    setJobs(await client.jobs());
    if (selected) setSelected(await client.detail(selected.id));
  }
  useEffect(() => {
    void run(refresh, true);
  }, [client]); // explicit refresh avoids background sends
  return (
    <Stack spacing={2}>
      <Alert severity="info">
        “Aceito” significa aceitação pelo SMTP. Acompanhe até 100 envios recentes. Resultados
        incertos nunca são reenviados automaticamente; confirme com o provedor antes de criar outro
        envio.
      </Alert>
      {!smtpEnabled && <Alert severity="warning">{smtpUnavailable}</Alert>}
      <Button disabled={busy} onClick={() => void run(refresh)}>
        Atualizar acompanhamento
      </Button>
      {jobs.map((job) => (
        <Box
          key={job.id}
          sx={{ border: "1px solid", borderColor: "divider", p: 2, overflowWrap: "anywhere" }}
        >
          <Typography>
            {job.name} — {states[job.state] || job.state}
          </Typography>
          <Typography>Remetente: {job.fromEmail}</Typography>
          <Button
            disabled={busy}
            onClick={() => void run(async () => setSelected(await client.detail(job.id)))}
          >
            Ver destinatários e ações
          </Button>
        </Box>
      ))}
      {!busy && !jobs.length && <Typography>Nenhum envio registrado.</Typography>}
      {selected && (
        <Box sx={{ border: "1px solid", borderColor: "divider", p: 2 }}>
          <Typography variant="h6">{selected.name}</Typography>
          <Stack direction="row" flexWrap="wrap" gap={1}>
            {(selected.state === "DRAFT"
              ? [["START", "Iniciar campanha"]]
              : selected.state === "RUNNING"
                ? [["PAUSE", "Pausar"]]
                : selected.state === "PAUSED"
                  ? [
                      ["RESUME", "Retomar pendentes"],
                      ["RETRY_REJECTED", "Tentar rejeitados novamente"],
                    ]
                  : selected.state === "ATTENTION"
                    ? [["RETRY_REJECTED", "Tentar rejeitados novamente"]]
                    : []
            )
              .filter(
                ([action]) =>
                  selected.kind === "INDIVIDUAL" ||
                  (isAdmin && (action === "PAUSE" || allowsCampaigns)),
              )
              .map(([action, label]) => (
                <Button
                  key={action}
                  disabled={busy || (action !== "PAUSE" && !smtpEnabled)}
                  onClick={() =>
                    void run(async () => {
                      setSelected(await client.action(selected, action));
                      setJobs(await client.jobs());
                    })
                  }
                >
                  {label}
                </Button>
              ))}
          </Stack>
          <Typography variant="caption">
            Ao pausar, um envio que já iniciou pode terminar.
          </Typography>
          {selected.deliveries?.map((d) => (
            <Box key={d.id} sx={{ py: 1, overflowWrap: "anywhere" }}>
              <Typography>
                {d.recipient} — {states[d.state] || d.state} ({d.attempt} tentativa(s))
              </Typography>
              {d.errorCode && <Typography variant="caption">{d.errorCode}</Typography>}
            </Box>
          ))}
        </Box>
      )}
    </Stack>
  );
}
function ImporterPanel({ client, busy, run }: { client: EmailClient; busy: boolean; run: Run }) {
  const [data, setData] = useState<Importer | null>(null),
    [page, setPage] = useState(1),
    [email, setEmail] = useState(""),
    [active, setActive] = useState(true),
    [original, setOriginal] = useState<ImporterRow | null>(null);
  useEffect(() => {
    void run(async () => setData(await client.importer(page)));
  }, [client, page]);
  return (
    <Stack spacing={2}>
      <Alert severity="info">
        Cadastro de endereços do importador. Este recurso não lê caixas de entrada. Os endereços são
        independentes das contas remetentes; nenhum vínculo é criado automaticamente.
      </Alert>
      {data?.reason && <Alert severity="warning">{data.reason}</Alert>}
      {data?.supported && (
        <>
          <TextField
            label="Email do importador"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            inputProps={{ maxLength: data.maxLength }}
          />
          <FormControlLabel
            control={<Checkbox checked={active} onChange={(e) => setActive(e.target.checked)} />}
            label="Ativo"
          />
          <Stack direction="row">
            <Button
              disabled={busy || !data.writable}
              onClick={() =>
                void run(async () => {
                  await client.saveImporter({
                    email,
                    active: active ? "S" : "N",
                    ...(original
                      ? {
                          id: original.CODIGO,
                          expected: { EMAIL: original.EMAIL, ATIVO: original.ATIVO },
                        }
                      : {}),
                  });
                  setOriginal(null);
                  setEmail("");
                  setData(await client.importer(page));
                })
              }
            >
              {original ? "Salvar alteração" : "Cadastrar endereço"}
            </Button>
            <Button
              onClick={() => {
                setOriginal(null);
                setEmail("");
                setActive(true);
              }}
            >
              Novo
            </Button>
          </Stack>
          {data.data.map((row) => (
            <Stack
              key={row.CODIGO}
              direction={{ xs: "column", sm: "row" }}
              alignItems="start"
              gap={1}
            >
              <Typography sx={{ overflowWrap: "anywhere" }}>
                {row.EMAIL} — {row.ATIVO === "S" ? "Ativo" : "Inativo"}
              </Typography>
              <Button
                disabled={busy || !data.writable}
                onClick={() => {
                  setOriginal(row);
                  setEmail(row.EMAIL);
                  setActive(row.ATIVO === "S");
                }}
              >
                Editar
              </Button>
            </Stack>
          ))}
          <Stack direction="row">
            <Button disabled={busy || page <= 1} onClick={() => setPage(page - 1)}>
              Anterior
            </Button>
            <Typography>Página {page}</Typography>
            <Button disabled={busy || !data.hasNext} onClick={() => setPage(page + 1)}>
              Próxima
            </Button>
            <Button
              disabled={busy}
              onClick={() => void run(async () => setData(await client.importer(page)))}
            >
              Atualizar
            </Button>
          </Stack>
        </>
      )}
    </Stack>
  );
}
