import RecordLink from "@/lib/components/record-link";
import { Alert, Autocomplete, Button, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField } from "@mui/material";
import { useContext, useEffect, useState } from "react";
import type { Wallet, WalletChoices, WalletMember, WalletRule } from "@/lib/sdk-local/types/wallet.types";
import { WalletsContext } from "../context";
import { StyledDialog } from "./styles-modal";

const roleLabels: Record<string, string> = { ADMIN: "Administrador", SUPERVISOR: "Supervisor", ATIVO: "Ativo", RECEP: "Receptivo", AMBOS: "Ativo e receptivo" };

export function WalletForm({ wallet, onClose }: { wallet?: Wallet; onClose: () => void }) {
  const { walletsApi, saveWallet, loading } = useContext(WalletsContext);
  const [original, setOriginal] = useState(wallet);
  const [name, setName] = useState(wallet?.name ?? "");
  const [ids, setIds] = useState<number[]>(wallet?.userIds ?? []);
  const [rules, setRules] = useState<WalletRule[]>(wallet?.rules ?? []);
  const [choices, setChoices] = useState<WalletChoices>();
  const [members, setMembers] = useState<WalletMember[]>();
  const [error, setError] = useState("");
  const [previewError, setPreviewError] = useState(false);
  const [retry, setRetry] = useState(0);
  const incomplete = rules.some(rule => !rule.sectorId && !rule.role);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    Promise.all([walletsApi.current!.choices(controller.signal), wallet && walletsApi.current!.getWalletById(wallet.id)])
      .then(([options, current]) => {
        if (controller.signal.aborted) return;
        if (current) { setOriginal(current); setName(current.name); setIds(current.userIds); setRules(current.rules ?? []); }
        setChoices(options);
      }).catch(() => { if (!controller.signal.aborted) setError("Não foi possível carregar o cadastro."); });
    return () => controller.abort();
  }, [wallet, walletsApi, retry]);

  useEffect(() => {
    const controller = new AbortController();
    setMembers(undefined);
    setPreviewError(false);
    if (!choices || incomplete) return;
    const timer = setTimeout(() => {
      walletsApi.current!.preview({ userIds: ids, rules }, controller.signal)
        .then(rows => { if (!controller.signal.aborted) setMembers(rows); })
        .catch(() => { if (!controller.signal.aborted) setPreviewError(true); });
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [ids, rules, incomplete, choices, walletsApi]);

  function updateRule(index: number, change: Partial<WalletRule>) {
    setRules(prev => prev.map((rule, i) => i === index ? { ...rule, ...change } : rule));
  }
  const people = [...(choices?.users ?? []), ...ids.filter(id => !choices?.users.some(person => person.id === id))
    .map(id => ({ id, name: `Usuário #${id} (inativo)` }))];
  const submit = async () => {
    if (await saveWallet({ name: name.trim(), userIds: ids, rules }, original)) onClose();
  };
  return <StyledDialog open onClose={loading ? undefined : onClose} fullWidth maxWidth="sm">
    <DialogTitle>{wallet ? "Gerenciar carteira" : "Criar nova carteira"}</DialogTitle>
    <DialogContent dividers>
      <Stack spacing={2}>
        <TextField label="Nome" disabled={!!wallet && !choices} value={name} onChange={event => setName(event.target.value)} required inputProps={{ maxLength: 191 }} />
        {error && <Alert severity="error" action={<Button onClick={() => setRetry(n => n + 1)}>Tentar novamente</Button>}>{error}</Alert>}
        <Autocomplete multiple options={people} disabled={!choices} getOptionLabel={option => option.name}
          isOptionEqualToValue={(a, b) => a.id === b.id} value={people.filter(person => ids.includes(person.id))}
          onChange={(_, selected) => setIds(selected.map(person => person.id))}
          renderInput={params => <TextField {...params} label="Usuários específicos" />} />
        <strong>Regras dinâmicas</strong>
        {rules.map((rule, i) => <Stack key={i} direction={{ xs: "column", sm: "row" }} spacing={1}>
          <TextField select label={`Setor da regra ${i + 1}`} fullWidth value={rule.sectorId ?? ""} onChange={e => updateRule(i, { sectorId: Number(e.target.value) || null })}>
            <MenuItem value="">Qualquer setor</MenuItem>
            {choices?.sectors.map(row => <MenuItem key={row.id} value={row.id}>{row.name}</MenuItem>)}
          </TextField>
          <TextField select label={`Perfil da regra ${i + 1}`} fullWidth value={rule.role ?? ""} onChange={e => updateRule(i, { role: e.target.value || null })}>
            <MenuItem value="">Qualquer perfil</MenuItem>
            {choices?.roles.map(role => <MenuItem key={role} value={role}>{roleLabels[role] ?? role}</MenuItem>)}
          </TextField>
          <Button aria-label={`Remover regra ${i + 1}`} onClick={() => setRules(prev => prev.filter((_, index) => index !== i))}>Remover</Button>
        </Stack>)}
        <Button disabled={!choices || incomplete} onClick={() => setRules(prev => [...prev, { role: null, sectorId: null }])}>Adicionar regra</Button>
        {incomplete && <Alert severity="info">Selecione um setor ou perfil para completar a regra.</Alert>}
        <strong>Participantes{members && ` (${members.length})`}</strong>
        <div aria-live="polite">
          {previewError && <Alert severity="error">Não foi possível consultar os participantes.</Alert>}
          {members?.length === 0 && <Alert severity="warning">Carteira sem participantes ativos. As conversas aguardam até alguém entrar.</Alert>}
          {members?.map(person => <p key={person.id}><RecordLink reference={{ kind: "user", id: person.id }}>{person.name}</RecordLink> · {[...(person.manual ? ["seleção manual"] : []), ...person.matchedRules.map(i => `regra ${i}`)].join(", ")}</p>)}
        </div>
      </Stack>
    </DialogContent>
    <DialogActions><Button disabled={loading} onClick={onClose}>Cancelar</Button>
      <Button variant="contained" disabled={!name.trim() || !choices || incomplete || loading} onClick={submit}>Salvar</Button></DialogActions>
  </StyledDialog>;
}

export default function WalletManagementModal() {
  const { selectedWallet, setSelectedWallet } = useContext(WalletsContext);
  return selectedWallet ? <WalletForm key={selectedWallet.id} wallet={selectedWallet} onClose={() => setSelectedWallet(null)} /> : null;
}
