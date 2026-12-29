"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ContactRound,
  LockKeyhole,
  MailCheck,
  Send,
} from "lucide-react";
import { EmailCustomerLookup } from "../email-recipient-picker";
import { validRecipientEmail } from "@/lib/email-recipients";
import { EmailClient, addresses, emailError } from "./client";
import { Attachments, EmailPreview, panel, RichEditor } from "./editor";
import {
  campaignRows,
  fieldLabel,
  missing,
  normalizeEmail,
  personalize,
  pickVariables,
  variableIssue,
  variableKeys,
  type RecipientChanges,
} from "./model";
import { CampaignTable } from "./campaign";
import type {
  Attachment,
  Content,
  EmailLocation,
  EmailRecipient,
  EmailType,
  Job,
  Preview,
  Variables,
} from "./types";

export type Attendance = {
  location: "CALL" | "WHATSAPP";
  recipient: EmailRecipient | null;
  recipientPicker: ReactNode;
  observation?: string;
};
type Props = {
  client: EmailClient;
  allowsCampaigns?: boolean;
  senderSmtpIssue: string | null;
  busy: boolean;
  run: (work: () => Promise<void>) => Promise<void>;
  onCreated: (job: Job) => void;
  attendance?: Attendance;
};
type Reviewed = { view: Preview; content: Content; key: string };

function Review({
  review,
  onClose,
  onConfirm,
  refresh,
  error,
  busy,
  issue,
}: {
  review: Reviewed;
  onClose: () => void;
  onConfirm: () => void;
  refresh: () => void;
  error: string;
  busy: boolean;
  issue: string | null;
}) {
  const { view, content } = review;
  const [index, setIndex] = useState(0);
  const list = view.recipients ?? [];
  const row = list[index];
  const template = view.template ?? content;
  const html =
    row && (view.template || index > 0) ? personalize(template.html, row.variables) : view.html;
  const subject =
    row && (view.template || index > 0)
      ? personalize(template.subject, row.variables, false)
      : view.subject;
  const campaign = view.kind === "CAMPAIGN";
  return (
    <Dialog open onClose={() => !busy && onClose()} fullWidth maxWidth="md">
      <DialogTitle>{campaign ? "Revisar campanha" : "Prévia do e-mail"}</DialogTitle>
      <DialogContent>
        <Stack gap={1} sx={{ overflowWrap: "anywhere", pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <Typography>
            Remetente: {view.sender.name} &lt;{view.sender.email}&gt;
          </Typography>
          {row ? (
            <Stack direction="row" alignItems="center" gap={1}>
              <TextField
                size="small"
                select
                fullWidth
                label={"Destinatário " + (index + 1) + " de " + list.length}
                value={index}
                onChange={(e) => setIndex(Number(e.target.value))}
              >
                {list.map((item, i) => (
                  <MenuItem key={item.email} value={i}>
                    {item.email}
                  </MenuItem>
                ))}
              </TextField>
              <Button
                size="small"
                aria-label="Destinatário anterior"
                sx={{ minWidth: 36 }}
                disabled={!index}
                onClick={() => setIndex(index - 1)}
              >
                <ChevronLeft size={18} />
              </Button>
              <Button
                size="small"
                aria-label="Próximo destinatário"
                sx={{ minWidth: 36 }}
                disabled={index >= list.length - 1}
                onClick={() => setIndex(index + 1)}
              >
                <ChevronRight size={18} />
              </Button>
            </Stack>
          ) : (
            <Typography>Para: {view.to.join(", ")}</Typography>
          )}
          {!!view.cc.length && <Typography>CC: {view.cc.join(", ")}</Typography>}
          {!!view.bcc.length && <Typography>CCO: {view.bcc.join(", ")}</Typography>}
          {view.kind === "INDIVIDUAL" && view.to.length > 1 && (
            <Alert severity="warning">
              Todos os destinatários em Para verão os demais endereços e receberão o mesmo conteúdo.
            </Alert>
          )}
          <Typography fontWeight={600}>Assunto: {subject}</Typography>
          <EmailPreview html={html} />
          {view.attachments.map((a, i) => (
            <Typography key={i}>
              Anexo: {a.name} ({a.bytes} bytes)
            </Typography>
          ))}
          {campaign ? (
            <Alert severity="info">
              {view.total} destinatário(s) · {view.excluded.length} exclusão(ões). Cada endereço
              receberá uma mensagem separada, sem CC ou CCO. A campanha ficará em revisão até você
              iniciá-la em Acompanhar.
            </Alert>
          ) : issue ? (
            <Alert severity="warning">{issue}</Alert>
          ) : (
            <Alert severity="info">
              {view.kind === "TEST"
                ? "O teste vai apenas para o endereço acima. A campanha permanecerá aberta."
                : "A confirmação coloca a mensagem na fila de envio."}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      {busy && <LinearProgress />}
      <DialogActions>
        <Button disabled={busy} onClick={onClose}>
          Voltar
        </Button>
        {error && (
          <Button disabled={busy} onClick={refresh}>
            Atualizar prévia
          </Button>
        )}
        <Button
          variant="contained"
          startIcon={campaign ? <MailCheck size={16} /> : <Send size={16} />}
          onClick={onConfirm}
          disabled={busy || (!campaign && !!issue)}
        >
          {campaign ? "Salvar campanha revisada" : "Confirmar envio"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function FreeBody({ html, setHtml }: { html: string; setHtml: (next: string) => void }) {
  const input = useRef<HTMLTextAreaElement>(null);
  function format(tag: string) {
    if (!input.current) return;
    const { selectionStart: start, selectionEnd: end } = input.current;
    setHtml(
      html.slice(0, start) +
        "<" +
        tag +
        ">" +
        (html.slice(start, end) || "texto") +
        "</" +
        tag +
        ">" +
        html.slice(end),
    );
  }
  return (
    <Stack gap={1}>
      <Stack direction="row" gap={1} flexWrap="wrap">
        <Button onClick={() => format("strong")}>Negrito</Button>
        <Button onClick={() => format("em")}>Itálico</Button>
        <Button onClick={() => format("p")}>Parágrafo</Button>
      </Stack>
      <TextField
        label="Texto formatado (HTML)"
        multiline
        minRows={6}
        inputRef={input}
        value={html}
        onChange={(e) => setHtml(e.target.value)}
        helperText="Selecione um trecho para formatar. A prévia remove scripts, imagens e conteúdo não permitido."
      />
    </Stack>
  );
}

export function Composer(props: Props) {
  const [kind, setKind] = useState<EmailLocation>("INDIVIDUAL");
  const [dirty, setDirty] = useState(false);
  const location = props.attendance?.location ?? (props.allowsCampaigns ? kind : "INDIVIDUAL");
  return (
    <Stack gap={2} minWidth={0}>
      {props.allowsCampaigns && !props.attendance && (
        <TextField
          select
          label="Tipo de envio"
          value={location}
          size="small"
          disabled={props.busy}
          onChange={(e) => {
            if (
              e.target.value !== location &&
              (!dirty || window.confirm("Descartar o rascunho e trocar o tipo de envio?"))
            ) {
              setKind(e.target.value as EmailLocation);
              setDirty(false);
            }
          }}
        >
          <MenuItem value="INDIVIDUAL">Individual</MenuItem>
          <MenuItem value="CAMPAIGN">Campanha</MenuItem>
        </TextField>
      )}
      <Message {...props} key={location} location={location} dirty={() => setDirty(true)} />
    </Stack>
  );
}

function Message({
  location,
  client,
  attendance,
  busy,
  run,
  onCreated,
  senderSmtpIssue,
  dirty,
}: Props & { location: EmailLocation; dirty: () => void }) {
  const campaign = location === "CAMPAIGN";
  const [types, setTypes] = useState<EmailType[]>([]);
  const [defaults, setDefaults] = useState<Variables>({});
  const [loading, setLoading] = useState(true),
    [failed, setFailed] = useState(false),
    [retry, setRetry] = useState(0);
  const [type, setType] = useState<EmailType>();
  const [chosen, setChosen] = useState<number | null>(null);
  const [to, setTo] = useState(""),
    [cc, setCc] = useState(""),
    [bcc, setBcc] = useState("");
  const [subject, setSubject] = useState(""),
    [html, setHtml] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]),
    [reading, setReading] = useState(false);
  const [name, setName] = useState(""),
    [test, setTest] = useState(""),
    [excluded, setExcluded] = useState("");
  const [lookup, setLookup] = useState(false),
    [sources, setSources] = useState<EmailRecipient[]>([]);
  const [overrides, setOverrides] = useState<Record<string, RecipientChanges>>({});
  const [selected, setSelected] = useState("");
  const [manual, setManual] = useState<{ key: string; values: Variables }>({ key: "", values: {} });
  const [message, setMessage] = useState(""),
    [review, setReview] = useState<Reviewed | null>(null);
  const [reviewError, setReviewError] = useState("");
  const [testNotice, setTestNotice] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    setFailed(false);
    client
      .types(location, abort.signal)
      .then((result) => {
        if (abort.signal.aborted) return;
        setTypes(result.types);
        setChosen((current) =>
          current && !result.types.some((t) => t.id === current) ? null : current,
        );
        setDefaults(
          Object.fromEntries(
            Object.entries(result.defaults || {}).filter(([, value]) => value?.trim()),
          ),
        );
      })
      .catch(() => {
        if (!abort.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [client, location, retry]);

  const recipient = attendance ? attendance.recipient : sources[0];
  const destination = attendance ? attendance.recipient?.email || "" : to;
  const toList = [...new Set(addresses(destination).map(normalizeEmail))];
  const recipientKey = recipient?.key || normalizeEmail(destination);
  const keys = type ? variableKeys(html, subject) : [];
  const prepared = {
    ...recipient?.variables,
    ...defaults,
    ...(attendance?.observation?.trim() ? { OBS_DIGITADA: attendance.observation } : {}),
  };
  const automatic = pickVariables(keys, prepared);
  const individual = pickVariables(keys, {
    ...(manual.key === recipientKey ? manual.values : {}),
    ...automatic,
  });
  const optionalKeys = missing(keys, automatic).filter(
    (key) =>
      !(
        attendance &&
        key === "CONTATO_MAIL" &&
        (!recipient || recipient.key?.startsWith("manual:"))
      ),
  );
  const omit = addresses(excluded).map(normalizeEmail);
  const rows =
    campaign && type ? campaignRows(toList, omit, sources, overrides, keys, defaults) : [];
  const included = rows.filter((r) => !r.excluded);
  const active = rows.find((r) => r.email === selected) ?? included[0] ?? rows[0];
  const locked = type && !type.editable;
  const selection = types.find((t) => t.id === chosen);
  const stale =
    !!type && !types.some((item) => item.id === type.id && item.expected === type.expected);
  const occupied = !!(type || html || subject || cc || bcc || attachments.length);
  const disabled = busy || reading;

  function apply() {
    void run(async () => {
      const files = selection?.hasAttachments
        ? await client.attachments(selection.id, location)
        : [];
      setType(selection);
      setChosen(null);
      setMessage("");
      setTestNotice("");
      setSubject(selection?.subject || "");
      setHtml(selection?.html || "");
      setAttachments(files);
      setCc(selection?.cc.join(", ") || "");
      setBcc(selection?.bcc.join(", ") || "");
      setManual({ key: "", values: {} });
      setOverrides({});
      dirty();
    });
  }
  function addSource(person: EmailRecipient) {
    const email = normalizeEmail(person.email);
    if (campaign) {
      setSources((prev) =>
        prev.some((item) => item.key === person.key) ? prev : [...prev, person],
      );
      setTo([...new Set([...toList, email])].join(", "));
      setSelected(email);
      setOverrides((old) => ({ ...old, [email]: {} }));
    } else {
      setSources([person]);
      setTo(email);
      setLookup(false);
      setManual({ key: "", values: {} });
    }
    setMessage("");
    dirty();
  }
  function valid(testing: boolean) {
    if (stale)
      return "O modelo mudou ou não está mais disponível. Confira a lista e aplique sua escolha.";
    if (testing && !validRecipientEmail(test))
      return "Informe um único e-mail válido para o teste.";
    if (
      !testing &&
      campaign &&
      omit.some(
        (email) => !validRecipientEmail(email) && !rows.some((r) => r.invalid && r.email === email),
      )
    )
      return "Revise os endereços a excluir da campanha.";
    if (!testing && (!toList.length || toList.length > 500))
      return "Informe de 1 a 500 destinatários.";
    if (attendance && (!recipient || !validRecipientEmail(destination)))
      return "Escolha um destinatário ou informe um e-mail válido.";
    if (
      !testing &&
      !campaign &&
      [...toList, ...addresses(cc), ...addresses(bcc)].some((email) => !validRecipientEmail(email))
    )
      return "Confira os endereços em Para, CC e CCO.";
    if (!subject.trim() || !html.trim()) return "Preencha o assunto e a mensagem.";
    if (type) {
      const problem = variableIssue(html, subject);
      if (problem) return problem;
      if (campaign) {
        if (testing && (!active || active.excluded || active.pending))
          return "Escolha uma linha completa e incluída na campanha para o teste.";
        if (!testing && (!included.length || included.some((r) => r.pending)))
          return "Complete os dados ou retire os endereços pendentes da campanha.";
      } else if (missing(keys, individual).length)
        return (
          "Preencha os dados que faltam para revisar a mensagem. " +
          missing(keys, individual).map(fieldLabel).join(", ") +
          "."
        );
    }
    return "";
  }
  function showPreview(testing = false) {
    const warning = valid(testing);
    setMessage(warning);
    if (warning) return;
    const content: Content = {
      kind: testing ? "TEST" : campaign ? "CAMPAIGN" : "INDIVIDUAL",
      name: (name.trim() || subject.trim()).slice(0, 120),
      to: testing ? addresses(test) : campaign && type ? included.map((row) => row.email) : toList,
      excluded: campaign && !testing ? omit.filter(validRecipientEmail) : [],
      cc: campaign ? [] : addresses(cc),
      bcc: campaign ? [] : addresses(bcc),
      subject,
      html,
      attachments,
      ...(type && {
        typeId: type.id,
        expected: type.expected,
        location,
        ...(campaign && !testing
          ? { recipients: included.map((r) => ({ email: r.email, variables: r.variables })) }
          : { variables: testing ? active?.variables : individual }),
      }),
    };
    void run(async () => {
      try {
        const view = await client.preview(content);
        setReviewError("");
        setReview({ content, view, key: crypto.randomUUID() });
      } catch (error) {
        setMessage(emailError(error));
      }
    });
  }
  function confirm() {
    if (!review) return;
    void run(async () => {
      try {
        const job = await client.create(review.content, review.view.token, review.key);
        setReview(null);
        setReviewError("");
        if (review.content.kind === "TEST")
          setTestNotice("Teste colocado na fila para " + review.content.to.join(", ") + ".");
        else onCreated(job);
      } catch (err) {
        setReviewError(emailError(err));
      }
    });
  }

  return (
    <Stack gap={2} minWidth={0} onChange={dirty}>
      {campaign && (
        <>
          <TextField
            size="small"
            label="Nome da campanha"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Alert severity="info">Cada endereço recebe uma mensagem separada, sem CC ou CCO.</Alert>
        </>
      )}
      {attendance?.recipientPicker}
      {loading && <LinearProgress aria-label="Carregando modelos" />}
      {failed && (
        <Alert
          severity="warning"
          action={<Button onClick={() => setRetry(retry + 1)}>Recarregar</Button>}
        >
          Não foi possível carregar os modelos.
        </Alert>
      )}
      {!loading && !failed && !types.length && (
        <Typography variant="body2" color="text.secondary">
          Nenhum modelo disponível para este envio.
        </Typography>
      )}
      {(!!types.length || !!type) && (
        <Stack gap={1.5} sx={{ ...panel, p: 1.5 }}>
          <Stack direction="row" gap={1} alignItems="center">
            <BookOpen size={18} />
            <TextField
              select
              size="small"
              fullWidth
              label="Modelo de e-mail"
              value={chosen ?? (stale ? -1 : (type?.id ?? 0))}
              disabled={disabled || loading}
              onChange={(e) => setChosen(Number(e.target.value))}
            >
              {stale && (
                <MenuItem disabled value={-1}>
                  {type?.description} · Desatualizado
                </MenuItem>
              )}
              <MenuItem value={0}>Sem modelo</MenuItem>
              {types.map((t) => (
                <MenuItem key={t.id} value={t.id}>
                  {t.description}
                </MenuItem>
              ))}
            </TextField>
            <Button size="small" onClick={() => setRetry(retry + 1)} disabled={disabled || loading}>
              Atualizar
            </Button>
          </Stack>
          {stale && (
            <Alert severity="warning">
              O modelo mudou ou não está mais disponível. Selecione novamente antes de revisar.
            </Alert>
          )}
          {chosen !== null && (
            <>
              {selection && (
                <>
                  <Typography fontWeight={600} variant="body2">
                    {selection.subject}
                  </Typography>
                  <EmailPreview
                    responsive={false}
                    height={150}
                    html={personalize(selection.html, prepared)}
                  />
                  {selection.hasAttachments && (
                    <Typography variant="caption">Inclui anexos predefinidos.</Typography>
                  )}
                  {!campaign && selection.invalidCopies && (
                    <Alert severity="warning">
                      O administrador precisa revisar CC e CCO no cadastro deste modelo antes do
                      envio individual.
                    </Alert>
                  )}
                </>
              )}
              {occupied && (
                <Alert severity="warning">
                  Aplicar a escolha substitui assunto, corpo, cópias, anexos e dados digitados nas
                  variáveis deste rascunho.
                </Alert>
              )}
              <Stack direction="row" justifyContent="flex-end" gap={1}>
                <Button disabled={disabled} onClick={() => setChosen(null)}>
                  Voltar ao rascunho
                </Button>
                <Button
                  variant="contained"
                  disabled={disabled || loading || (!campaign && !!selection?.invalidCopies)}
                  onClick={apply}
                  endIcon={<ArrowRight size={16} />}
                >
                  {selection ? "Aplicar modelo" : "Iniciar sem modelo"}
                </Button>
              </Stack>
            </>
          )}
        </Stack>
      )}
      {!attendance && (
        <>
          <Stack
            direction="row"
            justifyContent="space-between"
            flexWrap="wrap"
            alignItems="center"
            gap={1}
          >
            <Typography variant="subtitle2">
              {campaign ? "Destinatários" : "Destinatário"}
            </Typography>
            <Button
              startIcon={<ContactRound size={16} />}
              size="small"
              onClick={() => setLookup(!lookup)}
            >
              {lookup ? "Fechar busca" : "Buscar cliente no CRM"}
            </Button>
          </Stack>
          {lookup && <EmailCustomerLookup disabled={disabled} onSelect={addSource} />}
          {!campaign && recipient && (
            <Typography variant="body2" color="text.secondary">
              {recipient.label}
            </Typography>
          )}
          <TextField
            size="small"
            label="Para (separe por vírgula, ponto e vírgula ou linha)"
            multiline
            minRows={campaign ? 2 : 1}
            maxRows={5}
            value={to}
            onChange={(e) => {
              const text = e.target.value;
              setTo(text);
              const emails = new Set(addresses(text).map(normalizeEmail));
              setSources((old) => old.filter((source) => emails.has(normalizeEmail(source.email))));
              if (campaign)
                setOverrides((old) =>
                  Object.fromEntries(Object.entries(old).filter(([k]) => emails.has(k))),
                );
            }}
          />
        </>
      )}
      {!campaign && type && toList.length > 1 && (
        <Alert severity="warning">
          O envio individual usa os mesmos dados personalizados para todos em Para. Os endereços
          ficarão visíveis entre si.
        </Alert>
      )}
      {campaign ? (
        <TextField
          size="small"
          label="Excluir endereços da campanha"
          multiline
          value={excluded}
          maxRows={3}
          onChange={(e) => setExcluded(e.target.value)}
        />
      ) : (
        <Stack direction={{ xs: "column", sm: "row" }} gap={1.5}>
          <TextField
            fullWidth
            size="small"
            label="CC"
            value={cc}
            onChange={(e) => setCc(e.target.value)}
          />
          <TextField
            fullWidth
            size="small"
            label="CCO"
            value={bcc}
            onChange={(e) => setBcc(e.target.value)}
            slotProps={{ input: { readOnly: !!type } }}
            helperText={type ? "Fixo no modelo" : undefined}
          />
        </Stack>
      )}
      {!campaign && !!optionalKeys.length && (
        <Stack gap={1.5} sx={{ ...panel, p: 2 }}>
          <Typography variant="subtitle2">Complete os dados para este envio</Typography>
          {optionalKeys.map((key) => (
            <TextField
              size="small"
              key={key}
              label={fieldLabel(key)}
              required
              value={individual[key] || ""}
              multiline={key === "ASSINATURA" || key === "OBS_DIGITADA"}
              maxRows={5}
              onChange={(e) =>
                setManual({ key: recipientKey, values: { ...individual, [key]: e.target.value } })
              }
            />
          ))}
        </Stack>
      )}
      {locked ? (
        <Stack gap={1}>
          <Stack direction="row" gap={1} alignItems="center">
            <LockKeyhole size={16} />
            <Typography variant="caption">Assunto e corpo bloqueados pelo modelo</Typography>
          </Stack>
          <Typography fontWeight={600}>
            {personalize(subject, campaign ? (active?.variables ?? defaults) : individual, false)}
          </Typography>
          {!campaign && (
            <EmailPreview html={personalize(html, individual)} height={190} responsive={false} />
          )}
        </Stack>
      ) : (
        <>
          <TextField
            size="small"
            label="Assunto"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            slotProps={{ htmlInput: { maxLength: 200 } }}
          />
          {type ? (
            <RichEditor
              html={html}
              onChange={(next) => {
                dirty();
                setHtml(next);
              }}
            />
          ) : (
            <FreeBody html={html} setHtml={setHtml} />
          )}
        </>
      )}
      <Attachments
        items={attachments}
        onChange={(items) => {
          setAttachments(items);
          dirty();
        }}
        disabled={busy}
        onBusy={setReading}
      />
      {campaign && type && (
        <CampaignTable
          rows={rows}
          defaults={defaults}
          keys={keys}
          selected={active}
          select={setSelected}
          change={(email, changes) => setOverrides((old) => ({ ...old, [email]: changes }))}
          toggleExcluded={(email) =>
            setExcluded(
              (omit.includes(email)
                ? omit.filter((address) => address !== email)
                : [...omit, email]
              ).join(", "),
            )
          }
          html={html}
          subject={subject}
        />
      )}
      {campaign && (
        <Stack gap={1.5}>
          <Stack direction={{ xs: "column", sm: "row" }} gap={1.5}>
            <TextField
              size="small"
              label="Endereço para envio de teste"
              value={test}
              onChange={(e) => setTest(e.target.value)}
              fullWidth
            />
            <Button
              variant="outlined"
              disabled={disabled || !test.trim() || chosen !== null}
              sx={{ flexShrink: 0 }}
              onClick={() => showPreview(true)}
            >
              Revisar envio de teste
            </Button>
          </Stack>
          {type && active && (
            <Typography variant="caption" color="text.secondary">
              O teste usará os dados da linha selecionada ({active.email}).
            </Typography>
          )}
          {testNotice && <Alert severity="success">{testNotice}</Alert>}
        </Stack>
      )}
      {message && (
        <Alert severity="warning" onClose={() => setMessage("")}>
          {message}
        </Alert>
      )}
      <Button
        variant="contained"
        startIcon={<MailCheck size={17} />}
        disabled={disabled || chosen !== null}
        sx={{ alignSelf: "flex-end" }}
        onClick={() => showPreview()}
      >
        Revisar prévia
      </Button>
      {review && (
        <Review
          review={review}
          busy={busy}
          error={reviewError}
          issue={senderSmtpIssue}
          onClose={() => setReview(null)}
          onConfirm={confirm}
          refresh={() =>
            void run(async () => {
              try {
                setReview({ ...review, view: await client.preview(review.content) });
                setReviewError("");
              } catch (error) {
                setReviewError(emailError(error));
              }
            })
          }
        />
      )}
    </Stack>
  );
}
