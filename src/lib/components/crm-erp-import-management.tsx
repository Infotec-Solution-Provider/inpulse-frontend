"use client";

import { useAuthContext } from "@/app/auth-context";
import type { LocalityCorrection } from "@/lib/sdk-local/types/crm-imports.types";
import ImportLocalityReview from "./import-locality-review";
import CrmErpImportsClient, {
  type ErpImportJob,
  type ErpImportKind,
} from "@/lib/sdk-local/crm-erp-imports.client";
import { CrmPage } from "@/lib/ui-system";
import { isAxiosError } from "axios";
import {
  Alert,
  Button,
  Checkbox,
  Chip,
  FormControlLabel,
  LinearProgress,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { useEffect, useMemo, useRef, useState } from "react";

const number = new Intl.NumberFormat("pt-BR");
const message = (error: unknown) =>
  error instanceof Error ? error.message : "Não foi possível concluir a operação.";

const presentations = {
  customers: {
    title: "Clientes do ERP",
    description: "Importe cadastros usando o código do cliente no ERP.",
  },
  purchases: {
    title: "Compras do ERP",
    description: "Importe compras e seus itens usando os códigos do ERP.",
  },
};

function ImportWorkspace({
  instance,
  token,
  kind,
}: {
  instance: string;
  token: string;
  kind: ErpImportKind;
}) {
  const api = useMemo(
    () =>
      new CrmErpImportsClient(
        process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002",
        { instance, token },
        kind,
      ),
    [instance, token, kind],
  );
  const mounted = useRef(true);
  const upload = useRef<AbortController | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [job, setJob] = useState<ErpImportJob | null>(null);
  const [checkingActive, setCheckingActive] = useState(true);
  const [orphanUploadId, setOrphanUploadId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [now, setNow] = useState(Date.now);
  const expired = !!job && job.status !== "running" && Date.parse(job.expiresAt) <= now;
  const runningId = job?.status === "running" ? job.id : null;
  const jobId = job?.id;
  const presentation = presentations[kind];
  const missingValidation = kind === "customers" && !job?.locality;
  const blocked = missingValidation || !!job?.locality?.invalid;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      upload.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!jobId) return;
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, [jobId]);

  useEffect(() => {
    let active = true;
    api
      .active()
      .then((result) => {
        if (!active) return;
        setJob(result.job);
        setOrphanUploadId(result.upload?.id ?? null);
        setNow(Date.now());
      })
      .catch((error) => {
        if (active) setFailure(message(error));
      })
      .finally(() => {
        if (active) setCheckingActive(false);
      });
    return () => {
      active = false;
    };
  }, [api]);

  useEffect(() => {
    if (!runningId || needsRefresh) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll(id: string) {
      try {
        const result = await api.result(id);
        if (!active) return;
        setJob(result);
        setNow(Date.now());
        if (result.status === "running") timer = setTimeout(() => void poll(id), 1500);
      } catch (error) {
        if (!active) return;
        setNeedsRefresh(true);
        setFailure(`${message(error)} Consulte o resultado para acompanhar a importação.`);
      }
    }
    timer = setTimeout(() => void poll(runningId), 1500);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [api, runningId, needsRefresh]);

  function chooseFile(next: File | undefined) {
    if (!next) return;
    if (!/\.txt$/i.test(next.name) || !next.size) {
      setFile(null);
      setFailure("Selecione um arquivo TXT do ERP com conteúdo.");
      return;
    }
    setFile(next);
    setFailure("");
  }

  async function preview() {
    if (!file || busy) return;
    const controller = new AbortController();
    upload.current = controller;
    setBusy(true);
    setFailure("");
    setUploadProgress(0);
    try {
      const result = await api.preview(
        file,
        (value) => {
          if (mounted.current) setUploadProgress(value);
        },
        controller.signal,
      );
      if (!mounted.current) return;
      setJob(result);
      setNow(Date.now());
    } catch (error) {
      const cause = error instanceof Error ? error.cause : null;
      if (mounted.current && isAxiosError(cause) && !cause.response) {
        const active = await api.active().catch(() => null);
        if (mounted.current && active?.job?.status === "preview") {
          setFile(null);
          setJob(active.job);
          setNow(Date.now());
          return;
        }
        if (mounted.current && active?.upload) setOrphanUploadId(active.upload.id);
      }
      if (mounted.current) setFailure(message(error));
    } finally {
      if (upload.current === controller) upload.current = null;
      if (mounted.current) {
        setBusy(false);
        setUploadProgress(null);
      }
    }
  }

  async function correctLocality(correction: LocalityCorrection) {
    if (!job || busy || expired || needsRefresh || job.status !== "preview" || kind !== "customers")
      return;
    setBusy(true);
    setFailure("");
    setConfirmed(false);
    try {
      const result = await api.correctLocality(job.id, correction);
      if (!mounted.current) return;
      setJob(result);
      setNow(Date.now());
    } catch (error) {
      if (mounted.current) {
        setFailure(`${message(error)} Consulte o resultado para conferir a revisão da prévia.`);
        setNeedsRefresh(true);
      }
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function execute() {
    if (
      !job ||
      busy ||
      !confirmed ||
      expired ||
      needsRefresh ||
      job.status !== "preview" ||
      blocked
    )
      return;
    setBusy(true);
    setConfirmed(false);
    setFailure("");
    try {
      const result = await api.execute(job.id, job.locality?.revision);
      if (mounted.current) setJob(result);
    } catch (error) {
      if (mounted.current) {
        setNeedsRefresh(true);
        setFailure(`${message(error)} Consulte o resultado antes de continuar.`);
      }
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function refresh() {
    if (!job || busy) return;
    setBusy(true);
    setFailure("");
    try {
      const result = await api.result(job.id);
      if (mounted.current) {
        setJob(result);
        setNow(Date.now());
        setNeedsRefresh(false);
        setConfirmed(false);
      }
    } catch (error) {
      if (mounted.current) setFailure(message(error));
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function download() {
    if (!job || busy) return;
    setBusy(true);
    setFailure("");
    try {
      const blob = await api.report(job.id);
      if (!mounted.current) return;
      const href = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = "ocorrencias-importacao-erp.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch (error) {
      if (mounted.current) setFailure(message(error));
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function discard(replace = false) {
    if (!job || busy || runningId) return;
    setBusy(true);
    setFailure("");
    try {
      if (!expired) await api.discard(job.id);
      if (mounted.current) {
        setJob(null);
        setConfirmed(false);
        setNeedsRefresh(false);
        if (replace || job.status !== "preview") setFile(null);
      }
    } catch (error) {
      if (mounted.current) setFailure(message(error));
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function discardUpload() {
    if (!orphanUploadId || busy) return;
    setBusy(true);
    setFailure("");
    try {
      await api.discardUpload(orphanUploadId);
      if (mounted.current) setOrphanUploadId(null);
    } catch (error) {
      if (mounted.current) setFailure(message(error));
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  const counts = job?.counts;
  const stats: [string, number][] = counts
    ? [
        ["Linhas lidas", counts.lines],
        ...(kind === "customers"
          ? ([["Registros de clientes", counts.customers]] as [string, number][])
          : ([
              ["Registros de compras", counts.purchases],
              ["Registros de itens", counts.items],
            ] as [string, number][])),
        ["Prontos", counts.ready],
        ["Inválidos", counts.invalid],
        ["Incluídos", counts.inserted],
        ["Atualizados", counts.updated],
        ["Sem alteração", counts.unchanged],
        ["Falhas", counts.failed],
        ["Para conferência", counts.unknown],
      ]
    : [];

  return (
    <CrmPage {...presentation}>
      <Stack spacing={2} sx={{ minWidth: 0 }}>
        {failure && <Alert severity="error">{failure}</Alert>}
        {checkingActive ? (
          <LinearProgress aria-label="Consultando importação ativa" />
        ) : !job ? (
          <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
            <Stack spacing={2} alignItems="flex-start">
              <Typography variant="h6">Arquivo do ERP</Typography>
              <Typography>
                Use o TXT exportado pelo ERP, separado por barra vertical (|) e sem cabeçalho. São
                aceitos Windows-1252 e UTF-8.
              </Typography>
              {kind === "customers" && (
                <Alert severity="info">
                  Preencha cidade e UF juntas ou deixe as duas em branco. Uma localidade inválida
                  bloqueia a importação do arquivo inteiro.
                </Alert>
              )}
              {orphanUploadId && (
                <Alert
                  severity="warning"
                  action={
                    <Button color="inherit" disabled={busy} onClick={() => void discardUpload()}>
                      Descartar envio
                    </Button>
                  }
                >
                  Existe um envio pendente. Conclua o envio na aba original ou descarte para começar
                  novamente.
                </Alert>
              )}
              <Button component="label" variant="outlined" disabled={busy || !!orphanUploadId}>
                Selecionar arquivo TXT
                <input
                  hidden
                  type="file"
                  accept=".txt,text/plain"
                  aria-label="Arquivo TXT do ERP"
                  onChange={(event) => {
                    chooseFile(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
              </Button>
              {file && <Typography sx={{ overflowWrap: "anywhere" }}>{file.name}</Typography>}
              <Button
                variant="contained"
                disabled={!file || busy || !!orphanUploadId}
                onClick={() => void preview()}
              >
                Validar e gerar prévia
              </Button>
              {uploadProgress !== null && (
                <Stack spacing={1} sx={{ width: "100%" }} aria-live="polite">
                  <Typography variant="body2">
                    {uploadProgress === 100
                      ? "Validando o arquivo"
                      : `Enviando arquivo (${uploadProgress}%)`}
                  </Typography>
                  <LinearProgress
                    aria-label="Envio do arquivo"
                    variant={uploadProgress === 100 ? "indeterminate" : "determinate"}
                    value={uploadProgress}
                  />
                </Stack>
              )}
            </Stack>
          </Paper>
        ) : (
          <>
            <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
              <Stack spacing={2}>
                <Typography variant="h6">
                  {job.status === "preview" ? "Prévia da importação" : "Resultado da importação"}
                </Typography>
                {file && <Typography sx={{ overflowWrap: "anywhere" }}>{file.name}</Typography>}
                <Stack
                  direction="row"
                  gap={1}
                  flexWrap="wrap"
                  role="status"
                  aria-label="Resumo da importação"
                >
                  {stats.map(([label, value]) => (
                    <Chip key={label} label={`${label} · ${number.format(value)}`} />
                  ))}
                </Stack>
                {expired && (
                  <Alert severity="warning">A importação expirou. Gere uma nova prévia.</Alert>
                )}
                {job.status === "preview" &&
                  !expired &&
                  job.warnings.map((warning) => (
                    <Alert key={warning} severity="info">
                      {warning}
                    </Alert>
                  ))}
                {job.status === "running" && !needsRefresh && (
                  <LinearProgress aria-label="Importando registros" />
                )}
                {job.status === "paused" && (
                  <Alert severity="warning">
                    A importação foi interrompida. Confira o resultado antes de gerar uma nova
                    prévia.
                  </Alert>
                )}
                {job.status === "complete" && (
                  <Alert severity="success">Processamento concluído.</Alert>
                )}
                {job.status === "preview" && missingValidation && (
                  <Alert severity="error">
                    A prévia não confirmou a validação de cidades e UFs. Gere outra prévia antes de
                    importar.
                  </Alert>
                )}
                {job.status === "preview" && job.locality && (
                  <ImportLocalityReview
                    locality={job.locality}
                    disabled={busy || expired || needsRefresh}
                    onCorrect={correctLocality}
                    onDownload={download}
                    onReplace={() => void discard(true)}
                  />
                )}
                {job.status === "preview" && job.counts.ready > 0 && (
                  <FormControlLabel
                    label={`Conferi a prévia e confirmo o processamento dos ${number.format(job.counts.ready)} registros prontos.`}
                    control={
                      <Checkbox
                        checked={confirmed}
                        disabled={blocked || busy || expired || needsRefresh}
                        onChange={(event) => setConfirmed(event.target.checked)}
                      />
                    }
                  />
                )}
                <Stack direction={{ xs: "column", sm: "row" }} gap={1} flexWrap="wrap">
                  {job.status === "preview" && job.counts.ready > 0 && (
                    <Button
                      variant="contained"
                      disabled={blocked || busy || expired || needsRefresh || !confirmed}
                      onClick={() => void execute()}
                    >
                      Processar importação
                    </Button>
                  )}
                  <Button
                    variant="outlined"
                    disabled={busy || expired || (!!runningId && !needsRefresh)}
                    onClick={() => void refresh()}
                  >
                    Consultar resultado
                  </Button>
                  <Button
                    variant="outlined"
                    disabled={busy || expired || (!job.issues.length && !job.locality?.invalid)}
                    onClick={() => void download()}
                  >
                    Exportar ocorrências CSV
                  </Button>
                  <Button
                    disabled={busy || !!runningId || (needsRefresh && !expired)}
                    onClick={() => void discard()}
                  >
                    {job.status === "preview" ? "Fechar prévia" : "Importar outro arquivo"}
                  </Button>
                </Stack>
              </Stack>
            </Paper>
            {job.issues.length > 0 && (
              <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
                <Typography variant="h6">Ocorrências</Typography>
                <Typography variant="body2">Consulte o CSV para ver a lista completa.</Typography>
                <TableContainer>
                  <Table size="small" aria-label="Ocorrências da importação">
                    <TableHead>
                      <TableRow>
                        <TableCell>Linha</TableCell>
                        <TableCell>Ocorrência</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {job.issues.map((issue, index) => (
                        <TableRow key={`${issue.line}-${index}`}>
                          <TableCell>{issue.line}</TableCell>
                          <TableCell sx={{ overflowWrap: "anywhere" }}>{issue.message}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Paper>
            )}
          </>
        )}
      </Stack>
    </CrmPage>
  );
}

export default function CrmErpImportManagement({ kind }: { kind: ErpImportKind }) {
  const { instance, token, user } = useAuthContext();
  if (!instance || !token || !user)
    return <Alert severity="info">Recarregue sua sessão para abrir a importação.</Alert>;
  if (user.NIVEL !== "ADMIN")
    return <Alert severity="warning">Acesso restrito a administradores.</Alert>;
  return (
    <ImportWorkspace
      key={`${instance}:${user.CODIGO}:${token}:${kind}`}
      {...{ instance, token, kind }}
    />
  );
}
