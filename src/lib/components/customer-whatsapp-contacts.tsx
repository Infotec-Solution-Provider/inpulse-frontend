"use client";

import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { useAuthContext } from "@/app/auth-context";
import { canOpenRecord } from "@/lib/components/record-link";
import type { Customer, WppContact } from "@/lib/sdk-local";
import { sanitizeErrorMessage } from "@in.pulse-crm/utils";
import { Add, DeleteOutline, EditOutlined, WhatsApp } from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { toast } from "react-toastify";

type ContactForm =
  | { mode: "add"; name: string; phone: string }
  | { mode: "edit"; name: string; contact: WppContact };

type ContactsState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; contacts: WppContact[]; canManage: boolean };

export default function CustomerWhatsappContacts({
  customerId,
  allowEdit,
  customer,
  monitorScope = false,
  suggestedContact,
  onAdded,
}: {
  customerId: number;
  allowEdit: boolean;
  customer?: Customer;
  monitorScope?: boolean;
  suggestedContact?: { name: string; phone?: string | null };
  onAdded?: (contact: WppContact) => void;
}) {
  const { user } = useAuthContext();
  const { parameters, wppApi, updateChatContact } = useWhatsappContext();
  const sectionTitle = useId();
  const removeTitle = useId();
  const removeDescription = useId();
  const [result, setResult] = useState<ContactsState>({ status: "loading" });
  const [retry, setRetry] = useState(0);
  const [form, setForm] = useState<ContactForm | null>(null);
  const [removeTarget, setRemoveTarget] = useState<WppContact | null>(null);
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState("");
  const lifetime = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setResult({ status: "loading" });
      try {
        const { data, canManage } = await wppApi.current.getCustomerProfileContacts(
          customerId,
          controller.signal,
          monitorScope,
        );
        if (!controller.signal.aborted) {
          setResult({ status: "ready", contacts: monitorScope ? [] : data, canManage });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({ status: "error", message: sanitizeErrorMessage(error) ?? "" });
        }
      }
    };
    void load();
    return () => controller.abort();
  }, [customerId, monitorScope, retry, wppApi]);

  const canManage = allowEdit &&
    result.status === "ready" &&
    result.canManage &&
    canOpenRecord("whatsapp-contact", user?.NIVEL, parameters);
  const phone = form?.mode === "add" ? form.phone.trim() : "";
  const phoneDigits = phone.replace(/\D/g, "");
  const name = form?.name.trim() ?? "";
  const validForm = name.length > 0 && name.length <= 191 && (
    form?.mode === "edit" ||
    (/^\+?[\d ().-]+$/.test(phone) && /^[1-9]\d{9,14}$/.test(phoneDigits))
  );
  const actionsDisabled = pending || Boolean(form) || Boolean(removeTarget);

  const mutate = async (action: (signal: AbortSignal) => Promise<void>) => {
    const signal = lifetime.current?.signal;
    if (!canManage || pending || !signal || signal.aborted) return;
    setPending(true);
    setActionError("");
    try {
      await action(signal);
    } catch (error) {
      if (!signal.aborted) {
        setActionError(sanitizeErrorMessage(error) ?? "Não foi possível concluir a alteração.");
      }
    } finally {
      if (!signal.aborted) setPending(false);
    }
  };

  const saveContact = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form || !validForm) return;
    const normalizedPhone = phone.startsWith("+") ? `+${phoneDigits}` : phoneDigits;

    void mutate(async (signal) => {
      const contact = form.mode === "add"
        ? await wppApi.current.createCustomerContact(customerId, name, normalizedPhone, signal, monitorScope)
        : await wppApi.current.updateCustomerContact(customerId, form.contact.id, name, signal);
      if (signal.aborted) return;
      setResult((current) => {
        if (current.status !== "ready") return current;
        const exists = current.contacts.some((item) => item.id === contact.id);
        return {
          ...current,
          contacts: exists
            ? current.contacts.map((item) => item.id === contact.id ? contact : item)
            : [...current.contacts, contact],
        };
      });
      updateChatContact(contact.id, contact.name, form.mode === "add" ? customer : undefined);
      setForm(null);
      toast.success(form.mode === "add" ? "Contato vinculado ao cliente." : "Contato do WhatsApp atualizado.");
      if (form.mode === "add") onAdded?.(contact);
    });
  };

  const removeContact = () => {
    if (!removeTarget) return;
    void mutate(async (signal) => {
      await wppApi.current.removeCustomerContact(customerId, removeTarget.id, signal);
      if (signal.aborted) return;
      setResult((current) => current.status === "ready"
        ? { ...current, contacts: current.contacts.filter((item) => item.id !== removeTarget.id) }
        : current);
      updateChatContact(removeTarget.id, removeTarget.name, null);
      setRemoveTarget(null);
      toast.success("Vínculo com o contato do WhatsApp removido.");
    });
  };

  const cancel = () => {
    if (pending) return;
    setActionError("");
    setForm(null);
    setRemoveTarget(null);
  };

  return (
    <Box
      component="section"
      aria-labelledby={sectionTitle}
      sx={{ border: "1px solid var(--ip-border, #d7dee8)", borderRadius: 2, p: { xs: 1.5, sm: 2 } }}
    >
      <Stack direction={{ xs: "column", sm: "row" }} alignItems={{ sm: "center" }} justifyContent="space-between" gap={1}>
        <Stack direction="row" alignItems="center" gap={1}>
          <WhatsApp fontSize="small" color="success" />
          <Typography component="h3" id={sectionTitle} fontWeight={700}>WhatsApp</Typography>
        </Stack>
        {canManage && (
          <Button
            size="small"
            variant="outlined"
            startIcon={<Add />}
            disabled={actionsDisabled}
            onClick={() => setForm({
              mode: "add",
              name: suggestedContact?.name ?? "",
              phone: suggestedContact?.phone ?? "",
            })}
          >
            Adicionar contato do WhatsApp
          </Button>
        )}
      </Stack>

      {form && canManage && (
        <Stack component="form" onSubmit={saveContact} gap={1.5} sx={{ mt: 2 }}>
          <Stack direction={{ xs: "column", sm: "row" }} gap={1.5}>
            <TextField
              label="Nome"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              autoFocus
              required
              disabled={pending}
              fullWidth
              size="small"
              slotProps={{ htmlInput: { maxLength: 191 } }}
            />
            {form.mode === "add" ? (
              <TextField
                label="Número do WhatsApp"
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
                helperText="Informe o DDD. Para números de outro país, inclua + e o código do país."
                slotProps={{ htmlInput: { inputMode: "tel" } }}
                required
                disabled={pending}
                fullWidth
                size="small"
              />
            ) : (
              <Box sx={{ width: "100%" }}>
                <Typography variant="caption" color="text.secondary">Número do WhatsApp</Typography>
                <Typography variant="body2">{form.contact.phone || "Número indisponível"}</Typography>
              </Box>
            )}
          </Stack>
          {actionError && <Alert severity="error">{actionError}</Alert>}
          <Stack direction="row" justifyContent="flex-end" gap={1}>
            <Button size="small" onClick={cancel} disabled={pending}>Cancelar</Button>
            <Button size="small" type="submit" variant="contained" disabled={!validForm || pending}>
              {pending ? "Salvando…" : "Salvar"}
            </Button>
          </Stack>
        </Stack>
      )}

      {result.status === "loading" && (
        <Stack alignItems="center" sx={{ py: 2 }}>
          <CircularProgress size={22} aria-label="Carregando contatos do WhatsApp" />
        </Stack>
      )}
      {result.status === "error" && (
        <Alert
          severity="error"
          sx={{ mt: 1.5 }}
          action={<Button color="inherit" size="small" onClick={() => setRetry((value) => value + 1)}>Tentar novamente</Button>}
        >
          Falha ao carregar os contatos do WhatsApp. {result.message}
        </Alert>
      )}
      {result.status === "ready" && monitorScope && !canManage && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Não há contatos disponíveis para iniciar. Seu perfil não pode vincular um número por aqui.
        </Typography>
      )}
      {result.status === "ready" && !monitorScope && (result.contacts.length ? (
        <Stack component="ul" spacing={0} sx={{ listStyle: "none", p: 0, m: 0, mt: 1 }}>
          {result.contacts.map((contact) => (
            <Box
              component="li"
              key={contact.id}
              sx={{
                display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1,
                py: 1, borderTop: "1px solid var(--ip-border, #d7dee8)",
              }}
            >
              <Box sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
                <Typography variant="body2" fontWeight={600}>{contact.name}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {contact.phone || "Número indisponível"}
                </Typography>
              </Box>
              {canManage && (!contact.isOnlyAdmin || user?.NIVEL === "ADMIN") && (
                <Stack direction="row">
                  <Tooltip title="Editar nome">
                    <span>
                      <IconButton
                        size="small"
                        aria-label={`Editar ${contact.name}`}
                        disabled={actionsDisabled}
                        onClick={() => setForm({ mode: "edit", name: contact.name, contact })}
                      >
                        <EditOutlined fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>
                  <Tooltip title="Remover vínculo">
                    <span>
                      <IconButton
                        size="small"
                        color="error"
                        aria-label={`Remover ${contact.name}`}
                        disabled={actionsDisabled}
                        onClick={() => setRemoveTarget(contact)}
                      >
                        <DeleteOutline fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>
                </Stack>
              )}
            </Box>
          ))}
        </Stack>
      ) : (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
          Nenhum contato do WhatsApp vinculado.
        </Typography>
      ))}

      {removeTarget && canManage && (
        <Dialog open onClose={cancel} aria-labelledby={removeTitle} aria-describedby={removeDescription}>
          <DialogTitle id={removeTitle}>Remover vínculo do WhatsApp?</DialogTitle>
          <DialogContent>
            <DialogContentText id={removeDescription}>
              O contato {removeTarget.name} será desvinculado deste cliente. O contato e o histórico
              de conversas continuarão disponíveis no WhatsApp.
            </DialogContentText>
            {actionError && <Alert severity="error" sx={{ mt: 1.5 }}>{actionError}</Alert>}
          </DialogContent>
          <DialogActions>
            <Button onClick={cancel} disabled={pending} autoFocus>Cancelar</Button>
            <Button onClick={removeContact} variant="contained" color="error" disabled={pending}>
              {pending ? "Removendo…" : "Remover vínculo"}
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </Box>
  );
}
