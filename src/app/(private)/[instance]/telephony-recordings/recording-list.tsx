"use client";

import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, CircularProgress, Paper, Stack, Typography } from "@mui/material";
import { ChevronLeft, ChevronRight, Download, FileSpreadsheet } from "lucide-react";
import { downloadReportFile } from "@/lib/reports/filters";
import type { RecordingSession } from "@/lib/telephony/call-recording-api";
import { RecordingTrack } from "@/lib/telephony/call-recordings";
import {
  CentralRecordingError, getCentralRecordingAudio, getCentralRecordingExport, getCentralRecordingPage,
  type CentralRecording, type CentralRecordingFilters, type CentralRecordingPage,
} from "@/lib/telephony/central-recordings-api";
import {
  downloadRecordingWorkbook, isRecordingFileDate, recordingDateTime, recordingDirection, recordingFlag, recordingSource,
} from "@/lib/telephony/central-recordings-format";

type LoadResult = { cursor: string | null; page: CentralRecordingPage } | { cursor: string | null; error: string };
type ActionMessage = { type: "error" | "warning"; message: string };

export function RecordingList({ filters, session: { token, instance } }: {
  filters: CentralRecordingFilters;
  session: RecordingSession;
}) {
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const cursor = cursors[cursors.length - 1];
  const [result, setResult] = useState<LoadResult | null>(null);
  const [retry, setRetry] = useState(0);
  const [actionMessage, setActionMessage] = useState<ActionMessage | null>(null);
  const [exporting, setExporting] = useState(false);
  const exportTask = useRef<AbortController | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const page = result?.cursor === cursor && "page" in result ? result.page : null;
  const loadError = result?.cursor === cursor && "error" in result ? result.error : null;
  const endpointSession = { token, instance };

  useEffect(() => {
    const request = new AbortController();
    getCentralRecordingPage({ token, instance }, filters, cursor, request.signal).then((data) => {
      if (!request.signal.aborted) setResult({ cursor, page: data });
    }).catch((error: unknown) => {
      if (request.signal.aborted) return;
      const message = error instanceof CentralRecordingError && [401, 403].includes(error.status)
        ? "Esta sessão perdeu acesso à Central. Atualize a página."
        : error instanceof CentralRecordingError ? error.message : "Não foi possível consultar as gravações.";
      setResult({ cursor, error: message });
    });
    return () => request.abort();
  }, [token, instance, filters, cursor, retry]);

  useEffect(() => () => exportTask.current?.abort(), []);

  function navigate(next: (string | null)[]) {
    setResult(null);
    setCursors(next);
  }

  async function exportRecords() {
    if (exportTask.current) return;
    const request = new AbortController();
    exportTask.current = request;
    setActionMessage(null);
    setExporting(true);
    try {
      const exported = await getCentralRecordingExport(endpointSession, filters, request.signal);
      if (request.signal.aborted) return;
      await downloadRecordingWorkbook(exported.items, filters, request.signal);
      if (exported.archiveUnavailable && !request.signal.aborted) {
        setActionMessage({ type: "warning", message: "Acervo Delphi indisponível. O Excel contém apenas as gravações do CRM web." });
      }
    } catch (error) {
      if (!request.signal.aborted) {
        setActionMessage({ type: "error", message: error instanceof CentralRecordingError
          ? error.message : "Não foi possível exportar as gravações." });
      }
    } finally {
      exportTask.current = null;
      if (!request.signal.aborted) setExporting(false);
    }
  }

  return (
    <Stack spacing={1.5}>
      <Stack direction={{ xs: "column", sm: "row" }} alignItems={{ sm: "center" }} justifyContent="space-between" spacing={1}>
        <Typography component="h2" variant="h6">Resultados</Typography>
        <Button color="primary" variant="outlined" onClick={exportRecords} disabled={!page?.items.length || exporting}
          startIcon={exporting ? <CircularProgress size={16} /> : <FileSpreadsheet size={17} />}>
          {exporting ? "Preparando Excel" : "Exportar para Excel"}
        </Button>
      </Stack>
      {actionMessage && <Alert severity={actionMessage.type} onClose={() => setActionMessage(null)}>{actionMessage.message}</Alert>}
      {page?.archiveUnavailable && <Alert severity="warning">O acervo Delphi está indisponível. As gravações do CRM web continuam disponíveis.</Alert>}
      {loadError && <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => { setResult(null); setRetry((value) => value + 1); }}>Tentar novamente</Button>}>{loadError}</Alert>}
      {!page && !loadError && <CircularProgress size={22} aria-label="Consultando gravações" />}
      {page?.items.length === 0 && <Alert severity="info">Nenhuma gravação encontrada com os filtros aplicados.</Alert>}
      {!!page?.items.length && (
        <Paper variant="outlined">
          <Box component="ul" sx={{ p: 0, m: 0, listStyle: "none" }} aria-label="Gravações encontradas">
            {page.items.map((item) => <RecordingRow key={`${item.source}:${item.id}`}
              item={item} session={endpointSession} onPlay={(element) => {
                if (audio.current && audio.current !== element) audio.current.pause();
                audio.current = element;
              }} />)}
          </Box>
        </Paper>
      )}
      {!!page && (cursors.length > 1 || page.nextCursor) && (
        <Stack direction="row" spacing={1} alignItems="center" justifyContent="flex-end" component="nav" aria-label="Páginas de gravações">
          <Button size="small" startIcon={<ChevronLeft size={16} />} disabled={cursors.length === 1}
            onClick={() => navigate(cursors.slice(0, -1))}>Anterior</Button>
          <Typography variant="body2">Página {cursors.length}</Typography>
          <Button size="small" endIcon={<ChevronRight size={16} />} disabled={!page.nextCursor}
            onClick={() => navigate([...cursors, page.nextCursor])}>Próxima</Button>
        </Stack>
      )}
    </Stack>
  );
}

function RecordingRow({ item, session, onPlay }: {
  item: CentralRecording;
  session: RecordingSession;
  onPlay: (element: HTMLAudioElement) => void;
}) {
  const downloader = useRef<AbortController | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  useEffect(() => () => downloader.current?.abort(), []);
  const date = recordingDateTime(item.recordedAt);
  const fileDate = isRecordingFileDate(item);
  const call = [recordingDirection(item.direction), recordingSource(item.source)].filter(Boolean).join(" · ");
  const operator = item.operatorName || (item.operatorId ? `Operador #${item.operatorId}` : null);
  const customer = item.customerName || (item.customerId ? `Cliente #${item.customerId}` : null);
  const result = item.resultName || (item.resultId ? `Resultado #${item.resultId}` : null);
  const flags = ([["Contato", item.contact], ["Sucesso", item.success], ["Venda", item.sale]] as const)
    .flatMap(([name, value]) => value == null ? [] : [`${name} ${recordingFlag(value).toLocaleLowerCase("pt-BR")}`])
    .join(" · ");

  async function downloadAudio() {
    if (downloader.current) return;
    const request = new AbortController();
    downloader.current = request;
    setDownloading(true);
    setDownloadError(false);
    try {
      const blob = await getCentralRecordingAudio(session, item, request.signal, true);
      if (request.signal.aborted) return;
      const extension = /^(wav|mp3|webm|ogg|m4a|mp4)$/i.test(item.format) ? `.${item.format}` : "";
      const id = item.id.replace(/[^a-z0-9_-]/gi, "_");
      downloadReportFile(`gravacao-${item.source}-${id}${extension}`, blob);
    } catch {
      if (!request.signal.aborted) setDownloadError(true);
    } finally {
      downloader.current = null;
      if (!request.signal.aborted) setDownloading(false);
    }
  }

  return (
    <Box component="li" sx={{
      p: { xs: 1.5, sm: 2 },
      display: "grid",
      gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(10rem, 0.85fr) minmax(10rem, 1fr) minmax(10rem, 1fr) minmax(14rem, 1.3fr)" },
      gap: { xs: 1, md: 2 },
      "&:not(:last-child)": { borderBottom: 1, borderColor: "divider" },
    }}>
      <Box>
        <Typography variant="body2" fontWeight={650}>
          {date || "Data indisponível"}
          {date && fileDate && <Typography component="span" variant="body2" color="text.secondary"> · Data do arquivo</Typography>}
        </Typography>
        <Typography variant="body2" color="text.secondary">{call}</Typography>
      </Box>
      <Box sx={{ overflowWrap: "anywhere" }}>
        <Typography variant="body2" fontWeight={650}>{customer || "Cliente não identificado"}</Typography>
        {(operator || item.number) && <Typography variant="body2" color="text.secondary">{[operator, item.number].filter(Boolean).join(" · ")}</Typography>}
      </Box>
      <Box sx={{ overflowWrap: "anywhere" }}>
        {result && <Typography variant="body2">{result}</Typography>}
        {flags && <Typography variant="body2" color="text.secondary">{flags}</Typography>}
        <Typography variant="body2" color="text.secondary">
          {item.historyId ? `Histórico #${item.historyId}` : "Sem vínculo com o Histórico"}
        </Typography>
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <RecordingTrack label={date && !fileDate ? `ligação de ${date}` : "gravação"}
          load={(signal) => getCentralRecordingAudio(session, item, signal)} onPlaybackStarted={onPlay} />
        <Button size="small" onClick={downloadAudio} disabled={downloading}
          startIcon={downloading ? <CircularProgress size={15} /> : <Download size={16} />}>
          {downloading ? "Baixando áudio" : "Baixar áudio"}
        </Button>
        {downloadError && <Typography role="status" variant="body2" color="error">Não foi possível baixar o áudio.</Typography>}
      </Box>
    </Box>
  );
}
