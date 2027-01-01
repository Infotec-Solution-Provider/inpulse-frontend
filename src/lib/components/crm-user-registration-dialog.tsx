"use client";
import { CrmDialog as Dialog } from "@/lib/ui-system/crm-dialog";
import { useCrmLeaveGuard } from "@/lib/ui-system/leave-guard";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import {
  assertCrmSectorSelection,
  resolveSectorNamespace,
  SECTOR_MAPPING_ERROR,
} from "@/lib/sector-namespace";
import { getCustomerSegmentsError } from "@/lib/customer-segments-error";
import {
  userRegistrationDraft,
  validateUserRegistration,
  type RegistrationDraft,
} from "@/lib/crm-user-registration-form";
import type {
  CrmUserRegistrationDetail,
  CrmUserRegistrationField,
  CrmUserRegistrationSchema,
} from "@/lib/sdk-local/types/crm-users.types";
import { FileDirType } from "@/lib/sdk-local";
import crmUsersService from "@/lib/services/crm-users.service";
import filesService from "@/lib/services/files.service";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { ParameterSettingsPanel } from "@/lib/parameters/parameter-settings-panel";
import CrmUserEmailPanel from "./crm-user-email-panel";
import CrmUserAccessPanel from "./crm-user-access-panel";
import CrmUserFiltersPanel from "./crm-user-filters-panel";
import CrmUserSipPanel from "./crm-user-sip-panel";
import RegistrationFields from "./crm-user-registration-fields";
import { operatorFormSx } from "./crm-user-form-layout";
import { X } from "lucide-react";
import AvatarInput from "./avatar-input";
import CrmUserDeactivationDialog from "./crm-user-deactivation-dialog";
import CrmUserShiftSelector from "./crm-user-shift-selector";
import {
  Alert,
  Box,
  Button,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  LinearProgress,
  Badge,
  Stack,
  Tab,
  Tabs,
  Typography,
} from "@mui/material";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";

const registrationTabs = [
  { id: "personal", label: "Dados pessoais" },
  { id: "access", label: "Acesso" },
  { id: "organization", label: "Organização" },
  { id: "telephony", label: "Telefonia" },
  { id: "scheduling", label: "Agendamento" },
  { id: "email", label: "E-mail" },
  { id: "whatsapp", label: "WhatsApp" },
] as const;

type RegistrationTab = (typeof registrationTabs)[number]["id"];
type SettingsPanel = "access" | "shift" | "sip" | "filters" | "email" | "whatsapp";

function tabFor(field: CrmUserRegistrationField): RegistrationTab {
  switch (field.name) {
    case "WHATSAPP":
    case "DESATIVAR_EXIBICAO_WHATS":
      return "whatsapp";
    case "LIMITE_DIARIO_AGENDAMENTO":
      return "scheduling";
    case "ASSINATURA_EMAIL":
      return "email";
    case "AGENDA_LIG":
    case "LIGA_REPRESENTANTE":
    case "LIGA_REPRESENTANTE_DIAS":
    case "FILTRA_DDD":
    case "FILTRA_ESTADO":
      return "telephony";
    case "OMNI":
      return "organization";
  }
  if (field.group === "Organização") return "organization";
  if (field.group === "Telefonia" || field.group === "Filtros") return "telephony";
  if (field.group === "Acesso" || field.group === "Permissões CRM") return "access";
  return "personal";
}

export default function CrmUserRegistrationDialog({
  userId,
  sectors,
  onClose,
  onSaved,
}: {
  userId?: number;
  sectors: { id: number; name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { instance, user, token, impersonating } = useAuthContext();
  const { tenantPolicy, loaded: sectorReady, parameters } = useWhatsappContext();
  const emailEnabled = !impersonating && isFeatureEnabled(parameters, FEATURE_FLAGS.crmEmail);
  const sipEnabled = !impersonating && isFeatureEnabled(parameters, FEATURE_FLAGS.sipConfig);
  const whatsappSettingsEnabled =
    !impersonating && isFeatureEnabled(parameters, FEATURE_FLAGS.parameterSettings);
  const formId = useId();
  const [selected, setSelected] = useState<RegistrationTab>("personal");
  const [visited, setVisited] = useState<RegistrationTab[]>(["personal"]);
  const content = useRef<HTMLDivElement>(null);
  const [limitMode, setLimitMode] = useState<boolean>();
  const [invalidField, setInvalidField] = useState("");
  const [triedSubmit, setTriedSubmit] = useState(false);
  const showTab = (tab: RegistrationTab) => {
    content.current?.scrollTo({ top: 0 });
    setSelected(tab);
    setSuccess("");
    setVisited((current) => (current.includes(tab) ? current : [...current, tab]));
  };
  useEffect(() => {
    if (!invalidField) return;
    const element = document.getElementById(`${formId}-field-${invalidField}`);
    const advanced = element?.closest("details");
    if (advanced) advanced.open = true;
    element?.focus();
    element?.scrollIntoView({ block: "nearest" });
    setInvalidField("");
  }, [invalidField, selected, formId]);
  const sectorNamespace = resolveSectorNamespace(instance, user?.SETOR, tenantPolicy);
  const admin = user?.NIVEL === "ADMIN";
  const [managedUserId, setManagedUserId] = useState(userId);
  const [{ fields, validityAvailable }, setSchema] = useState<CrmUserRegistrationSchema>({
    fields: [],
  });
  const [detail, setDetail] = useState<CrmUserRegistrationDetail>();
  const [draft, setDraft] = useState<RegistrationDraft>({});
  const [avatar, setAvatar] = useState<File | null>(null);
  const [avatarEpoch, setAvatarEpoch] = useState(0);
  const uploadedAvatar = useRef<{ file: File; id: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [panelsBusy, setPanelsBusy] = useState<Partial<Record<SettingsPanel, boolean>>>({});
  const [panelsDirty, setPanelsDirty] = useState<Partial<Record<SettingsPanel, boolean>>>({});
  const associationBusy = Object.values(panelsBusy).some(Boolean);
  const associationDirty = Object.values(panelsDirty).some(Boolean);
  const reportFor = (panel: SettingsPanel) => ({
    onSavingChange: (value: boolean) =>
      setPanelsBusy((current) =>
        Boolean(current[panel]) === value ? current : { ...current, [panel]: value },
      ),
    onDirtyChange: (value: boolean) =>
      setPanelsDirty((current) =>
        Boolean(current[panel]) === value ? current : { ...current, [panel]: value },
      ),
  });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [discard, setDiscard] = useState<"close" | "reload" | null>(null);
  const [deactivation, setDeactivation] = useState<"preview" | "review" | null>(null);
  const alive = useRef(true);
  const context = useRef({ instance, token, userId: user?.CODIGO });
  context.current = { instance, token, userId: user?.CODIGO };
  const loaded = useRef(false);
  const writing = useRef(false);
  const sequence = useRef(0);
  const registrationRequest = useRef<AbortController | null>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      registrationRequest.current?.abort();
    };
  }, []);
  const load = useCallback(async () => {
    if (!token || !admin) return;
    const request = ++sequence.current;
    registrationRequest.current?.abort();
    const auth = token;
    setLoading(true);
    crmUsersService.setAuth(auth);
    try {
      if (managedUserId) {
        const controller = new AbortController();
        registrationRequest.current = controller;
        const response = await crmUsersService.getRegistration(managedUserId, {
          token: auth,
          instance,
        }, controller.signal);
        if (
          !alive.current ||
          request !== sequence.current ||
          context.current.instance !== instance ||
          context.current.token !== auth
        )
          return;
        if (response.data.record.CODIGO !== managedUserId)
          throw new Error("Invalid user registration");
        setDetail(response.data);
        setSchema(response.data);
        setDraft(userRegistrationDraft(response.data.fields, response.data));
      } else {
        const response = await crmUsersService.registrationSchema({ token: auth, instance });
        if (
          !alive.current ||
          request !== sequence.current ||
          context.current.instance !== instance ||
          context.current.token !== auth
        )
          return;
        setSchema(response.data);
        setDraft(userRegistrationDraft(response.data.fields));
      }
      loaded.current = true;
      setBlocked(false);
      setError("");
      setAvatar(null);
      uploadedAvatar.current = null;
      setTriedSubmit(false);
      setLimitMode(undefined);
      setAvatarEpoch((value) => value + 1);
    } catch {
      if (alive.current && request === sequence.current)
        setError("Não foi possível carregar o cadastro do usuário. Tente novamente.");
    } finally {
      if (alive.current && request === sequence.current) setLoading(false);
    }
  }, [instance, token, managedUserId, admin]);
  useEffect(() => {
    if (writing.current) {
      setBlocked(true);
      setError("Sua sessão mudou durante a gravação. Recarregue o cadastro antes de continuar.");
    }
    if (!loaded.current) void load();
  }, [load]);
  const validation = validateUserRegistration(fields, draft, detail);
  const limitKey = "LIMITE_DIARIO_AGENDAMENTO";
  const limitEnabled = limitMode ?? Number(draft[limitKey]) > 0;
  if (limitEnabled && (!Number(draft[limitKey]) || validation.errors[limitKey])) {
    validation.errors[limitKey] = "Informe um número inteiro maior que zero para o limite diário.";
    validation.valid = false;
  }
  const initialDraft = userRegistrationDraft(fields, detail);
  const pending = (field: CrmUserRegistrationField) =>
    draft[field.name] !== initialDraft[field.name] ||
    (field.name === limitKey && limitMode === true && !!validation.errors[limitKey]);
  const mayDeactivate = !!detail && String(detail.record.ATIVO).toUpperCase() !== "NAO";
  const formDirty = Boolean(avatar) || fields.some(pending);
  const dirty = associationDirty || formDirty;
  useCrmLeaveGuard(dirty, saving || associationBusy, blocked);
  const close = () => {
    if (saving || associationBusy) return;
    if (dirty || blocked) setDiscard("close");
    else onClose();
  };
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const change = (field: string, value: string) => {
    if (field === "ATIVO" && value === "NAO" && mayDeactivate) {
      if (dirty) {
        setError("Salve as demais alterações antes de desativar o usuário.");
        return;
      }
      setDeactivation("preview");
      return;
    }
    setDraft((current) => ({ ...current, [field]: value }));
    setSuccess("");
  };
  const nextIsAccess =
    !managedUserId &&
    selected === "personal" &&
    fields.some(
      (field) => tabFor(field) === "access" && field.requiredOnCreate && !draft[field.name]?.trim(),
    );
  const changingIdentity =
    detail &&
    fields.some((field) => (field.name === "LOGIN" || field.name === "NIVEL") && pending(field));
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (
      !token ||
      saving ||
      associationBusy ||
      loading ||
      blocked ||
      (!validation.hasChanges && !avatar && validation.valid)
    )
      return;
    if (
      nextIsAccess &&
      !fields.some((field) => tabFor(field) === "personal" && validation.errors[field.name])
    ) {
      showTab("access");
      setInvalidField("LOGIN");
      return;
    }
    if (!validation.valid) {
      setTriedSubmit(true);
      const invalid = registrationTabs
        .map((tab) =>
          fields.find((field) => tabFor(field) === tab.id && validation.errors[field.name]),
        )
        .find(Boolean);
      if (invalid) {
        showTab(tabFor(invalid));
        setInvalidField(invalid.name);
      }
      return;
    }
    if (changingIdentity && panelsDirty.access) {
      showTab("access");
      setError("Salve ou desfaça a alteração da validade antes de trocar o login ou o perfil.");
      return;
    }
    const auth = token;
    try {
      if (sectorNamespace.mode !== "legacy" && !sectorReady) throw new Error(SECTOR_MAPPING_ERROR);
      if (fields.some((field) => field.name === "SETOR"))
        assertCrmSectorSelection(sectorNamespace, Number(draft["SETOR"]));
    } catch {
      showTab("organization");
      setInvalidField("SETOR");
      setError(SECTOR_MAPPING_ERROR);
      return;
    }
    writing.current = true;
    setSaving(true);
    setError("");
    setSuccess("");
    crmUsersService.setAuth(auth);
    try {
      const changes = { ...validation.changes };
      if (avatar) {
        if (uploadedAvatar.current?.file !== avatar) {
          const result = await filesService.uploadBrowserFile({
            instance,
            dirType: FileDirType.PUBLIC,
            file: avatar,
          });
          uploadedAvatar.current = { file: avatar, id: result.id };
        }
        changes.AVATAR_ID = uploadedAvatar.current.id;
      }
      if (!alive.current || context.current.instance !== instance || context.current.token !== auth)
        return;
      const response =
        managedUserId && detail
          ? await crmUsersService.updateRegistration(managedUserId, changes, detail.version, {
              token: auth,
              instance,
            })
          : await crmUsersService.createRegistration(changes, { token: auth, instance });
      if (!alive.current || context.current.instance !== instance || context.current.token !== auth)
        return;
      if (
        !Number.isInteger(response.data.record.CODIGO) ||
        response.data.record.CODIGO <= 0 ||
        (managedUserId && response.data.record.CODIGO !== managedUserId) ||
        !response.data.version
      )
        throw new Error("Invalid user registration confirmation");
      setDetail(response.data);
      setSchema(response.data);
      setDraft(userRegistrationDraft(response.data.fields, response.data));
      setAvatar(null);
      uploadedAvatar.current = null;
      setTriedSubmit(false);
      setLimitMode(undefined);
      setAvatarEpoch((value) => value + 1);
      setManagedUserId(response.data.record.CODIGO);
      content.current?.scrollTo({ top: 0 });
      setSuccess(
        managedUserId
          ? "Usuário atualizado."
          : "Usuário cadastrado. Você pode concluir as configurações na mesma ficha.",
      );
      onSaved();
    } catch (failure) {
      if (!alive.current || context.current.instance !== instance || context.current.token !== auth)
        return;
      content.current?.scrollTo({ top: 0 });
      const { status, outcome, code } = getCustomerSegmentsError(failure);
      const unknown = outcome === "UNKNOWN" || status === undefined || status >= 500;
      setBlocked(status === 401 || status === 409 || status === 404 || unknown);
      setError(
        status === 409 && code === "CRM_USER_PENDING_AGENDA"
          ? "Antes de desativar o operador, transfira os clientes com agenda CRM pendente para outro operador. Seu rascunho foi preservado."
          : status === 401
            ? "Sua sessão expirou ou mudou. Recarregue os dados antes de continuar."
            : unknown
              ? "Não foi possível confirmar a gravação. Ela pode ter sido concluída. Confira o cadastro antes de tentar novamente."
              : status === 409
                ? "O cadastro foi alterado ou o login já está em uso. Seu rascunho foi preservado. Recarregue os dados antes de continuar."
                : status === 403
                  ? "Você não tem permissão para alterar este cadastro."
                  : "Não foi possível salvar. Revise os campos informados.",
      );
    } finally {
      writing.current = false;
      if (alive.current) setSaving(false);
    }
  };
  if (user?.NIVEL !== "ADMIN")
    return (
      <Dialog open onClose={onClose}>
        <DialogContent>
          <Alert severity="warning">Acesso restrito a administradores.</Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Fechar</Button>
        </DialogActions>
      </Dialog>
    );
  const tabs = registrationTabs.filter((tab) => {
    if (tab.id === "email") return emailEnabled;
    if (tab.id === "scheduling") return fields.some((field) => tabFor(field) === tab.id);
    if (tab.id === "whatsapp")
      return whatsappSettingsEnabled || fields.some((field) => tabFor(field) === tab.id);
    return true;
  });
  const active = tabs.some((tab) => tab.id === selected) ? selected : "personal";
  const settingsContext = token ? { instance, token } : null;
  const associationTabs: Record<SettingsPanel, RegistrationTab> = {
    access: "access",
    shift: "organization",
    sip: "telephony",
    filters: "telephony",
    email: "email",
    whatsapp: "whatsapp",
  };
  const panelDirty = (tab: RegistrationTab) =>
    (Object.keys(panelsDirty) as SettingsPanel[]).some(
      (key) => panelsDirty[key] && associationTabs[key] === tab,
    );
  const pendingSections = {
    access: "validade do acesso",
    shift: "expediente",
    sip: "conta SIP",
    filters: "regiões",
    email: "e-mail",
    whatsapp: "parâmetros do WhatsApp",
  };
  const pendingLabels = (Object.keys(panelsDirty) as SettingsPanel[])
    .filter((key) => panelsDirty[key])
    .map((key) => pendingSections[key]);
  const unlockMessages: Partial<Record<RegistrationTab, string>> = {
    access: validityAvailable
      ? "Após criar o usuário, você poderá definir a validade do acesso nesta aba."
      : undefined,
    organization:
      "Depois de criar o usuário, você poderá definir o expediente e gerenciar os grupos.",
    telephony: sipEnabled
      ? "Crie o usuário para escolher as regiões de atendimento e configurar a conta SIP."
      : "Crie o usuário para escolher as regiões de atendimento.",
    email: "Crie o usuário para configurar a conta de envio, a assinatura e os tipos de e-mail.",
    whatsapp: whatsappSettingsEnabled
      ? "Crie o usuário para personalizar as configurações herdadas do WhatsApp."
      : undefined,
  };
  const busy = saving || associationBusy;
  return (
    <Dialog
      open
      onClose={close}
      fullWidth
      maxWidth="md"
      sx={{
        "& .MuiDialog-container": {
          alignItems: "flex-start",
          pt: { xs: 0, sm: "4dvh" },
          boxSizing: "border-box",
        },
      }}
      slotProps={{ paper: { className: "ip-crud-editor" } }}
      aria-labelledby="user-registration-title"
    >
      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
          maxHeight: { xs: "calc(100dvh - 26px)", sm: "calc(96dvh - 66px)" },
        }}
      >
        <Stack
          direction="row"
          alignItems="center"
          gap={1}
          sx={{ px: { xs: 2, sm: 2.5 }, pt: 1, pb: 0.25, minWidth: 0 }}
        >
          <DialogTitle
            id="user-registration-title"
            sx={{ p: 0, flexShrink: 0, fontSize: { xs: 16, sm: 18 } }}
          >
            {managedUserId ? `Editar usuário #${managedUserId}` : "Novo usuário"}
          </DialogTitle>
          {detail && (
            <Typography color="text.secondary" noWrap variant="body2">
              {String(detail.record.NOME ?? "")}
            </Typography>
          )}
          <IconButton
            aria-label="Fechar ficha"
            onClick={close}
            disabled={busy}
            sx={{ ml: "auto", mr: -1 }}
          >
            <X aria-hidden size={18} />
          </IconButton>
        </Stack>
        {fields.length > 0 && (
          <Tabs
            sx={{
              px: { xs: 0.5, sm: 1 },
              borderBottom: 1,
              borderColor: "divider",
              flexShrink: 0,
              "& .MuiTabs-list": {
                flexWrap: "wrap",
                justifyContent: { xs: "center", md: "flex-start" },
              },
              "& .MuiTabs-indicator": { display: "none" },
              "& .MuiTab-root": {
                minWidth: 0,
                px: { xs: 1, md: 1.5 },
                fontSize: { xs: 12, sm: 13 },
                borderBottom: "2px solid transparent",
                "&.Mui-selected": { borderColor: "primary.main" },
                "@media (pointer: coarse)": { minHeight: 44 },
              },
            }}
            value={active}
            onChange={(_, tab: RegistrationTab) => showTab(tab)}
            aria-label="Seções do cadastro de usuário"
          >
            {tabs.map((tab) => {
              const members = fields.filter((field) => tabFor(field) === tab.id);
              const hasErrors =
                triedSubmit && members.some((field) => validation.errors[field.name]);
              const changed =
                members.some(pending) || panelDirty(tab.id) || (tab.id === "personal" && !!avatar);
              return (
                <Tab
                  key={tab.id}
                  value={tab.id}
                  id={`${formId}-tab-${tab.id}`}
                  aria-controls={`${formId}-panel-${tab.id}`}
                  aria-invalid={hasErrors || undefined}
                  title={
                    hasErrors
                      ? "Revise os campos desta aba"
                      : changed
                        ? "Alterações pendentes"
                        : undefined
                  }
                  label={
                    <Badge
                      color={hasErrors ? "error" : "primary"}
                      variant="dot"
                      invisible={!changed && !hasErrors}
                      sx={{ "& .MuiBadge-badge": { right: -5 } }}
                    >
                      {tab.label}
                    </Badge>
                  }
                />
              );
            })}
          </Tabs>
        )}
        <DialogContent ref={content} sx={{ ...operatorFormSx, px: { xs: 2, sm: 2.5 }, py: 2 }}>
          <Stack gap={2}>
            {loading && <LinearProgress aria-label="Carregando cadastro de usuário" />}
            {error && <Alert severity={blocked ? "warning" : "error"}>{error}</Alert>}
            {detail && detail.record.SETOR === null && !draft["SETOR"] && (
              <Alert
                severity="warning"
                action={
                  active !== "organization" ? (
                    <Button type="button" onClick={() => showTab("organization")}>
                      Definir setor
                    </Button>
                  ) : undefined
                }
              >
                Selecione e salve o setor de atendimento em Organização para que o usuário consiga
                entrar no CRM.
              </Alert>
            )}
            {success && (
              <Alert severity="success" onClose={() => setSuccess("")}>
                {success}
              </Alert>
            )}
            {fields.length > 0 &&
              tabs.map((tab) => {
                if (tab.id !== active && !visited.includes(tab.id)) return null;
                const tabFields = fields.filter(
                  (field) =>
                    tabFor(field) === tab.id &&
                    field.name !== "EXPIRA_EM" &&
                    !(field.name === "SENHA" && managedUserId && managedUserId === user.CODIGO) &&
                    field.name !== "AVATAR_ID" &&
                    field.name !== "ASSINATURA_EMAIL",
                );
                return (
                  <Stack
                    key={tab.id}
                    gap={2}
                    role="tabpanel"
                    id={`${formId}-panel-${tab.id}`}
                    aria-labelledby={`${formId}-tab-${tab.id}`}
                    hidden={tab.id !== active}
                    sx={{ display: tab.id === active ? "flex" : "none" }}
                  >
                    <Box
                      sx={
                        !tabFields.length && tab.id !== "personal" ? { display: "none" } : undefined
                      }
                      component="form"
                      id={`${formId}-form-${tab.id}`}
                      noValidate
                      onSubmit={save}
                    >
                      <RegistrationFields
                        fields={tabFields}
                        draft={draft}
                        sectors={sectors}
                        errors={validation.errors}
                        triedSubmit={triedSubmit}
                        formId={formId}
                        editing={!!managedUserId}
                        active={tab.id === active}
                        disabled={busy || loading}
                        change={change}
                        emailEnabled={emailEnabled}
                        limitEnabled={limitEnabled}
                        onLimitToggle={(enabled) => {
                          setLimitMode(enabled);
                          const initial = initialDraft[limitKey] ?? "";
                          change(
                            limitKey,
                            enabled
                              ? Number(initial) > 0
                                ? initial
                                : ""
                              : Number(initial) > 0
                                ? "0"
                                : initial,
                          );
                        }}
                        photo={
                          tab.id === "personal" &&
                          fields.some((field) => field.name === "AVATAR_ID") ? (
                            <Stack alignItems="center" spacing={0.75}>
                              <AvatarInput
                                key={avatarEpoch}
                                compact
                                disabled={busy || loading}
                                initialImage={
                                  typeof detail?.record.AVATAR_ID === "number" &&
                                  detail.record.AVATAR_ID > 0
                                    ? filesService.getFileDownloadUrl(detail.record.AVATAR_ID)
                                    : null
                                }
                                onChange={setAvatar}
                              />
                              <Typography variant="caption" color="text.secondary">
                                Foto de perfil
                              </Typography>
                            </Stack>
                          ) : undefined
                        }
                      />
                    </Box>
                    {tab.id === "access" && !validityAvailable && !impersonating && (
                      <Alert severity="info">
                        A validade do acesso, a troca da própria senha e a permissão para excluir
                        contatos ainda não estão habilitadas nesta empresa.
                      </Alert>
                    )}
                    {tab.id === "access" &&
                      validityAvailable &&
                      managedUserId &&
                      detail &&
                      settingsContext &&
                      !impersonating && (
                        <>
                          <Divider />
                          <CrmUserAccessPanel
                            key={JSON.stringify([
                              instance,
                              managedUserId,
                              detail.record.LOGIN,
                              detail.record.NIVEL,
                            ])}
                            userId={managedUserId}
                            context={settingsContext}
                            disabled={busy || loading || blocked}
                            {...reportFor("access")}
                          />
                        </>
                      )}
                    {tab.id === "access" && managedUserId && detail && (
                      <Stack
                        direction="row"
                        flexWrap="wrap"
                        gap={1}
                        sx={{ borderTop: 1, borderColor: "divider", pt: 1 }}
                      >
                        {mayDeactivate && (
                          <Button
                            type="button"
                            color="error"
                            disabled={busy || dirty || blocked}
                            onClick={() => setDeactivation("preview")}
                          >
                            Desativar usuário
                          </Button>
                        )}
                        <Button
                          type="button"
                          disabled={busy || dirty || blocked}
                          onClick={() => setDeactivation("review")}
                        >
                          Revisar desativação
                        </Button>
                      </Stack>
                    )}
                    {!managedUserId && unlockMessages[tab.id] && (
                      <Alert severity="info">{unlockMessages[tab.id]}</Alert>
                    )}
                    {settingsContext && managedUserId && tab.id === "organization" && (
                      <>
                        <Divider />

                        <CrmUserShiftSelector
                          key={`${instance}:${managedUserId}`}
                          userId={managedUserId}
                          token={settingsContext.token}
                          instance={instance}
                          onSaved={onSaved}
                          onBusyChange={reportFor("shift").onSavingChange}
                          onDirtyChange={reportFor("shift").onDirtyChange}
                        />
                        <Button
                          component={Link}
                          href={`/${instance}/user-catalogs/user-groups`}
                          sx={{ alignSelf: "flex-start" }}
                        >
                          Gerenciar grupos e membros
                        </Button>
                      </>
                    )}
                    {settingsContext && managedUserId && tab.id === "telephony" && (
                      <>
                        <Divider />
                        <CrmUserFiltersPanel
                          userId={managedUserId}
                          context={settingsContext}
                          {...reportFor("filters")}
                        />
                        {sipEnabled && (
                          <>
                            <Divider />
                            <CrmUserSipPanel
                              userId={managedUserId}
                              context={settingsContext}
                              {...reportFor("sip")}
                            />
                          </>
                        )}
                      </>
                    )}
                    {settingsContext && managedUserId && tab.id === "email" && (
                      <CrmUserEmailPanel
                        contactEmail={draft.EMAIL}
                        contactName={draft.NOME_EXIBICAO || draft.NOME}
                        userId={managedUserId}
                        context={settingsContext}
                        {...reportFor("email")}
                      />
                    )}
                    {settingsContext &&
                      managedUserId &&
                      tab.id === "whatsapp" &&
                      whatsappSettingsEnabled && (
                        <ParameterSettingsPanel
                          source="whatsapp"
                          target={{ scope: "USER", userId: managedUserId }}
                          operatorContext={settingsContext}
                          {...reportFor("whatsapp")}
                        />
                      )}
                  </Stack>
                );
              })}
            {!loading && !fields.length && (
              <Button onClick={() => void load()}>Tentar carregar novamente</Button>
            )}
            {blocked &&
              (managedUserId ? (
                <Button
                  variant="outlined"
                  disabled={busy}
                  onClick={() => {
                    if (dirty) setDiscard("reload");
                    else void load();
                  }}
                >
                  Recarregar cadastro
                </Button>
              ) : (
                <Alert severity="warning">
                  Feche o formulário e confira a lista de usuários antes de cadastrar novamente.
                </Alert>
              ))}
          </Stack>
        </DialogContent>
        <DialogActions
          disableSpacing
          sx={{
            flexWrap: "wrap",
            justifyContent: "flex-end",
            gap: 1,
            px: { xs: 2, sm: 2.5 },
            bgcolor: "action.hover",
          }}
        >
          {associationDirty && (
            <Box sx={{ mr: "auto", flexBasis: { xs: "100%", sm: "auto" } }}>
              <Typography variant="caption" color="text.secondary">
                {pendingLabels.length === 1
                  ? "Salve na seção de " + pendingLabels[0] + "."
                  : "Ainda falta salvar " + pendingLabels.join(", ") + "."}
              </Typography>
            </Box>
          )}
          <Button disabled={busy} onClick={close}>
            {managedUserId ? "Concluir" : "Cancelar"}
          </Button>
          {(!managedUserId || formDirty || (active !== "email" && !associationDirty)) && (
            <Button
              type="submit"
              form={`${formId}-form-${active}`}
              variant="contained"
              disabled={
                busy ||
                loading ||
                blocked ||
                !fields.length ||
                (!validation.hasChanges && !avatar && validation.valid)
              }
            >
              {saving
                ? "Salvando…"
                : managedUserId
                  ? "Salvar usuário"
                  : nextIsAccess
                    ? "Continuar para acesso"
                    : "Criar usuário"}
            </Button>
          )}
        </DialogActions>
      </Box>
      {deactivation && managedUserId && detail && token && (
        <CrmUserDeactivationDialog
          key={instance + ":" + token + ":" + managedUserId}
          userId={managedUserId}
          name={String(detail.record.NOME ?? managedUserId)}
          reviewing={deactivation === "review"}
          context={{ token, instance }}
          onClose={() => setDeactivation(null)}
          onDeactivated={() => {
            void load();
            onSaved();
          }}
        />
      )}
      <Dialog
        open={Boolean(discard)}
        onClose={() => setDiscard(null)}
        aria-labelledby="discard-user-registration-title"
      >
        <DialogTitle id="discard-user-registration-title">
          {blocked ? "Conferir gravação?" : "Descartar alterações?"}
        </DialogTitle>
        <DialogContent>
          {blocked
            ? "A gravação pode ter sido concluída. Confira os dados atuais antes de tentar novamente."
            : "Há alterações que ainda não foram salvas."}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDiscard(null)}>Continuar editando</Button>
          <Button
            color="error"
            onClick={() => {
              const action = discard;
              setDiscard(null);
              if (action === "reload") void load();
              else onClose();
            }}
          >
            Descartar rascunho
          </Button>
        </DialogActions>
      </Dialog>
    </Dialog>
  );
}
