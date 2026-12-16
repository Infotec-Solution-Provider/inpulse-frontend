"use client";

import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, MenuItem,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField,
} from "@mui/material";
import { isAxiosError } from "axios";
import { useEffect, useRef, useState } from "react";
import type { PhoneDigitRule, PhoneDigitRuleMode, PhoneDigitRules } from "@/lib/sdk-local/types/crm-catalogs.types";
import customersService from "@/lib/services/customers.service";
import { CrmPage } from "@/lib/ui-system";
import { useCrmLeaveGuard } from "@/lib/ui-system/leave-guard";

const modeLabels: Record<PhoneDigitRuleMode, string> = {
  legacy: "Usar valor herdado do CRM",
  "apply-nine": "Acrescentar 9",
  disabled: "Não acrescentar dígito",
};

const legacyStatusLabels: Record<Exclude<PhoneDigitRule["legacyStatus"], "valid">, string> = {
  none: "Sem regra antiga",
  conflict: "Valores conflitantes no CRM",
  invalid: "Valor inválido no CRM",
  unavailable: "Regra antiga indisponível",
};

function inheritedDigit(rule: PhoneDigitRule): string {
  if (rule.legacyStatus === "valid" && rule.legacyDigit !== null) {
    return `Dígito herdado ${rule.legacyDigit}`;
  }
  return legacyStatusLabels[rule.legacyStatus === "valid" ? "invalid" : rule.legacyStatus];
}

type Editor = { ddd: string; mode: PhoneDigitRuleMode };

export function PhoneDigitRulesSettings({ instance, token }: { instance: string; token: string }) {
  const [data, setData] = useState<PhoneDigitRules | null>(null);
  const [ddd, setDdd] = useState("");
  const [uf, setUf] = useState("");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ message: string; severity: "success" | "error" } | null>(null);
  const [needsReview, setNeedsReview] = useState(false);
  const [reload, setReload] = useState(0);
  const mounted = useRef(false);
  const tokenRef = useRef(token);
  tokenRef.current = token;

  const rule = data?.rules.find((item) => item.ddd === editor?.ddd);
  useCrmLeaveGuard(Boolean(editor && rule && editor.mode !== rule.mode), saving);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    let disposed = false;
    setLoading(true);
    setLoadError(false);
    void customersService.listPhoneDigitRules({ instance, token: tokenRef.current })
      .then((next) => {
        if (disposed) return;
        setData(next);
        setNeedsReview(false);
        setNotice(null);
      })
      .catch(() => {
        if (!disposed) setLoadError(true);
      })
      .finally(() => {
        if (!disposed) setLoading(false);
      });
    return () => { disposed = true; };
  }, [instance, reload]);

  function refresh() {
    setLoading(true);
    setReload((version) => version + 1);
  }

  async function save() {
    if (!editor || !rule || saving || loading || loadError || needsReview || editor.mode === rule.mode) return;
    setSaving(true);
    setNotice(null);
    try {
      const result = await customersService.updatePhoneDigitRule(
        rule.ddd,
        { mode: editor.mode, expectedRevision: rule.revision },
        { instance, token },
      );
      if (!mounted.current) return;
      setData((previous) => previous && ({
        ...previous,
        rules: previous.rules.map((item) => item.ddd === result.ddd ? { ...item, ...result } : item),
      }));
      setEditor(null);
      setNotice({ message: `Regra do DDD ${rule.ddd} salva.`, severity: "success" });
    } catch (failure) {
      if (!mounted.current) return;
      const cause = failure instanceof Error && failure.cause ? failure.cause : failure;
      const response = isAxiosError<{ code?: string; outcome?: string }>(cause) ? cause.response : undefined;
      const code = response?.data?.code;
      const unavailable = code === "CATALOG_SCHEMA_UNAVAILABLE";
      const unknown = !response || response.data?.outcome === "UNKNOWN" || (response.status >= 500 && !unavailable);
      const conflict = code === "CATALOG_CHANGED";
      setNeedsReview(unknown || conflict);
      let message = "Não foi possível salvar a regra. Confira os dados e a sua sessão.";
      if (unavailable) message = "O cadastro está indisponível para esta empresa.";
      if (code === "CATALOG_CONTEXT_CHANGED") message = "Sua empresa mudou. Reabra a página para continuar.";
      if (code === "CATALOG_REVISION_LIMIT") message = "A regra atingiu o limite de revisões.";
      if (conflict) message = "A configuração mudou. Atualize a regra e revise o valor antes de salvar.";
      if (unknown) message = "Não foi possível confirmar a gravação. Atualize a regra antes de tentar novamente.";
      setNotice({ message, severity: "error" });
    } finally {
      if (mounted.current) setSaving(false);
    }
  }

  const states = Array.from(new Set(data?.rules.flatMap((item) => item.ufs))).sort();
  const rows = data?.rules.filter((item) => item.ddd.includes(ddd) && (!uf || item.ufs.includes(uf)));
  const parentHref = `/${encodeURIComponent(instance)}/sip-config`;

  return (
    <CrmPage
      title="Regras de novo dígito"
      description="Escolha por DDD como a Telefonia web prepara ligações de saída para celulares de oito dígitos."
      breadcrumbs={[{ label: "Configurações" }, { label: "Configuração SIP", href: parentHref }, { label: "Regras de novo dígito" }]}
    >
      {loading && <LinearProgress aria-label="Carregando regras de novo dígito" />}
      {loadError && <Alert severity="error">Não foi possível consultar as regras de novo dígito.</Alert>}
      {data && (
        <Alert severity={data.active ? "success" : "info"}>
          {data.active
            ? "A política de discagem da empresa aplica estas regras."
            : "Para aplicar as regras, habilite a Telefonia web, as regras de discagem do Delphi e o acréscimo do nono dígito."}
        </Alert>
      )}
      {!editor && notice && <Alert severity={notice.severity}>{notice.message}</Alert>}
      <div className="flex flex-wrap items-center gap-3 py-2">
        <TextField
          label="Filtrar por DDD"
          size="small"
          value={ddd}
          slotProps={{ htmlInput: { inputMode: "numeric", maxLength: 2 } }}
          onChange={(event) => setDdd(event.target.value.replace(/\D/g, ""))}
        />
        <TextField
          select label="Filtrar por UF" size="small" value={uf} sx={{ minWidth: 145 }}
          onChange={(event) => setUf(event.target.value)}
        >
          <MenuItem value="">Todas</MenuItem>
          {states.map((state) => <MenuItem key={state} value={state}>{state}</MenuItem>)}
        </TextField>
        <Button onClick={refresh} disabled={loading || saving}>Atualizar regras</Button>
      </div>
      {rows && (
        <TableContainer sx={{ maxWidth: "100%" }}>
          <Table size="small" aria-label="Regras de novo dígito por DDD">
            <TableHead>
              <TableRow>
                <TableCell>DDD</TableCell>
                <TableCell>UFs</TableCell>
                <TableCell>Regra de discagem</TableCell>
                <TableCell>Valor herdado</TableCell>
                <TableCell align="right">Ações</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((item) => (
                <TableRow key={item.ddd}>
                  <TableCell component="th" scope="row">{item.ddd}</TableCell>
                  <TableCell>{item.ufs.join(", ")}</TableCell>
                  <TableCell>{modeLabels[item.mode]}</TableCell>
                  <TableCell>{inheritedDigit(item)}</TableCell>
                  <TableCell align="right">
                    <Button
                      aria-label={`Editar regra do DDD ${item.ddd}`}
                      disabled={loading || loadError || needsReview}
                      onClick={() => { setNotice(null); setEditor({ ddd: item.ddd, mode: item.mode }); }}
                    >
                      Editar
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {rows.length === 0 && <TableRow><TableCell colSpan={5}>Nenhum DDD encontrado.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {editor && (
        <Dialog
          open fullWidth maxWidth="xs"
          onClose={() => { if (!saving) setEditor(null); }}
          aria-labelledby="phone-digit-rule-title"
        >
          <DialogTitle id="phone-digit-rule-title">Regra do DDD {editor.ddd}</DialogTitle>
          <DialogContent className="grid gap-3">
            {notice && <Alert severity={notice.severity}>{notice.message}</Alert>}
            {loadError && <Alert severity="error">Não foi possível atualizar esta regra.</Alert>}
            {rule && <>
              <div className="text-sm">
                <p className="m-0">{rule.ufs.join(", ")} · {inheritedDigit(rule)}</p>
                <p className="m-0">Regra atual: {modeLabels[rule.mode]}</p>
              </div>
              <TextField
                select fullWidth size="small" label="Regra de discagem"
                value={editor.mode} disabled={saving || loading}
                onChange={(event) => setEditor({ ...editor, mode: event.target.value as PhoneDigitRuleMode })}
              >
                {(Object.entries(modeLabels) as [PhoneDigitRuleMode, string][]).map(([mode, label]) =>
                  <MenuItem key={mode} value={mode}>{label}</MenuItem>,
                )}
              </TextField>
            </>}
            {!rule && <Alert severity="warning">Este DDD está indisponível para edição.</Alert>}
          </DialogContent>
          <DialogActions>
            <Button disabled={saving} onClick={() => setEditor(null)}>Fechar</Button>
            {needsReview || loadError ? (
              <Button disabled={loading} onClick={refresh}>Atualizar regra</Button>
            ) : (
              <Button
                variant="contained" disabled={!rule || loading || saving || editor.mode === rule.mode}
                onClick={() => void save()}
              >
                Salvar regra
              </Button>
            )}
          </DialogActions>
        </Dialog>
      )}
    </CrmPage>
  );
}
