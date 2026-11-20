"use client";

import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { Alert, Button, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from "@mui/material";
import { useAuthContext } from "@/app/auth-context";
import SelectCustomerInput from "@/lib/components/select-customer-input";
import { CrmPage } from "@/lib/ui-system";
import { crmMutationConfig } from "@/lib/sdk-local/crm-request-context";

type Log = { CODIGOLOG: number; DETALHE_CURSOR: number; TABELA: string; OPERACAO: string; DATA_HORA: string; LOGIN: string };
type Detail = { CODIGO: number; CAMPO: string; OLD_VALOR: string | null; NEW_VALOR: string | null };
type Cursor = { id: number; detail: number };
const baseUrl = process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002";

function LogView({ instance, token }: { instance: string; token: string }) {
  const [mode, setMode] = useState<"customer" | "campaign">("customer");
  const [customer, setCustomer] = useState<number | null>(null);
  const [rows, setRows] = useState<Log[]>([]);
  const [next, setNext] = useState<Cursor | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [details, setDetails] = useState<Detail[]>([]);
  const [detailNext, setDetailNext] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const revision = useRef(0);
  useEffect(() => () => { revision.current += 1; }, []);
  function clear() {
    revision.current += 1;
    setRows([]); setNext(null); setSelected(null); setDetails([]); setDetailNext(null);
    setError(""); setSearched(false); setBusy(false);
  }
  async function list(cursor?: Cursor) {
    const current = ++revision.current;
    setBusy(true); setError("");
    try {
      const response = await axios.get(`${baseUrl}/api/operational-log`, {
        ...crmMutationConfig({ instance, token }),
        params: { mode, ...(mode === "customer" ? { customerId: customer } : {}), ...(cursor ? { afterId: cursor.id, afterDetail: cursor.detail } : {}) },
      });
      if (current !== revision.current) return;
      setRows(previous => cursor ? [...previous, ...response.data.data] : response.data.data);
      setNext(response.data.next); setSearched(true);
      if (!cursor) { setSelected(null); setDetails([]); setDetailNext(null); }
    } catch {
      if (current === revision.current) setError("Não foi possível consultar o log. Tente novamente.");
    } finally { if (current === revision.current) setBusy(false); }
  }
  async function inspect(id: number, after?: number) {
    const current = ++revision.current;
    setBusy(true); setError("");
    if (after === undefined) { setSelected(id); setDetails([]); setDetailNext(null); }
    try {
      const response = await axios.get(`${baseUrl}/api/operational-log/${id}/details`, {
        ...crmMutationConfig({ instance, token }), params: after === undefined ? {} : { after },
      });
      if (current !== revision.current) return;
      setDetails(previous => after === undefined ? response.data.data : [...previous, ...response.data.data]);
      setDetailNext(response.data.next);
    } catch {
      if (current === revision.current) setError("Não foi possível consultar os valores. Tente novamente.");
    } finally { if (current === revision.current) setBusy(false); }
  }
  return <Stack spacing={2}>
    <TextField select label="Filtrar" value={mode} onChange={event => { clear(); setMode(event.target.value as "customer" | "campaign"); setCustomer(null); }} size="small">
      <MenuItem value="customer">Clientes</MenuItem><MenuItem value="campaign">Campanhas</MenuItem>
    </TextField>
    {mode === "customer" && <SelectCustomerInput onChange={value => { clear(); setCustomer(value?.CODIGO ?? null); }} />}
    <div><Button variant="contained" disabled={busy || (mode === "customer" && !customer)} onClick={() => void list()}>Filtrar</Button></div>
    {error && <Alert severity="error">{error}</Alert>}
    {searched && rows.length === 0 && <Alert severity="info">Nenhum registro encontrado.</Alert>}
    {rows.length > 0 && <TableContainer component={Paper}><Table size="small" aria-label="Log de alterações"><TableHead><TableRow>{["Tabela", "Operação", "Data/Hora", "Operador", "Valores"].map(label => <TableCell key={label}>{label}</TableCell>)}</TableRow></TableHead><TableBody>
      {rows.map(row => <TableRow key={`${row.CODIGOLOG}-${row.DETALHE_CURSOR}`}><TableCell>{row.TABELA}</TableCell><TableCell>{row.OPERACAO}</TableCell><TableCell>{row.DATA_HORA}</TableCell><TableCell>{row.LOGIN}</TableCell><TableCell><Button disabled={busy} onClick={() => void inspect(row.CODIGOLOG)}>Ver valores</Button></TableCell></TableRow>)}
    </TableBody></Table></TableContainer>}
    {next && <div><Button disabled={busy} onClick={() => void list(next)}>Carregar mais registros</Button></div>}
    {selected !== null && <><Typography variant="h6">Valores do registro #{selected}</Typography>{details.length === 0 && !busy && <Typography>Nenhum valor encontrado.</Typography>}
      {details.length > 0 && <TableContainer component={Paper}><Table size="small" aria-label="Valores alterados"><TableHead><TableRow><TableCell>Campo</TableCell><TableCell>Valor anterior</TableCell><TableCell>Valor novo</TableCell></TableRow></TableHead><TableBody>{details.map(row => <TableRow key={row.CODIGO}><TableCell>{row.CAMPO}</TableCell><TableCell sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{row.OLD_VALOR}</TableCell><TableCell sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{row.NEW_VALOR}</TableCell></TableRow>)}</TableBody></Table></TableContainer>}
      {detailNext !== null && <div><Button disabled={busy} onClick={() => void inspect(selected, detailNext)}>Carregar mais valores</Button></div>}</>}
  </Stack>;
}

export default function OperationalLogPage() {
  const { user, instance, token, status } = useAuthContext();
  return <CrmPage title="Log de alterações">{status === "authenticated" && user?.NIVEL !== "ADMIN" ? <Alert severity="error">Acesso não autorizado.</Alert> : token && instance ? <LogView key={`${instance}:${user?.CODIGO}:${token}`} instance={instance} token={token} /> : null}</CrmPage>;
}
