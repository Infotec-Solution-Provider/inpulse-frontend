"use client";

import { useState, useEffect, type ReactNode } from "react";
import {
  Autocomplete,
  Box,
  Divider,
  IconButton,
  InputAdornment,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlined from "@mui/icons-material/VisibilityOffOutlined";
import {
  CalendarDays,
  KeyRound,
  Mail,
  MessageCircle,
  Network,
  Phone,
  PhoneCall,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import {
  operatorGrid,
  OperatorHeading,
  operatorLabel,
  OperatorSwitch,
} from "./crm-user-form-layout";
import type { CrmUserRegistrationField } from "@/lib/sdk-local/types/crm-users.types";
import { formatContactPhoneInput } from "@/lib/crm-contact-phone";
import type { RegistrationDraft } from "@/lib/crm-user-registration-form";

type Field = CrmUserRegistrationField;
type Section = { title?: string; names: string[]; advanced?: boolean; icon?: LucideIcon };
const permissions = ["EDITA_CONTATOS", "EXCLUI_CONTATOS", "ALTERA_SENHA"];
const sections: Section[] = [
  { title: "Identificação", icon: UserRound, names: ["NOME", "NOME_EXIBICAO"] },
  { title: "Contato", icon: Mail, names: ["EMAIL"] },
  { title: "Credenciais e perfil", icon: KeyRound, names: ["LOGIN", "SENHA", "NIVEL", "ATIVO"] },
  {
    title: "Permissões",
    icon: ShieldCheck,
    names: ["CADASTRO", "VISUALIZA_COMPRAS", ...permissions],
  },
  { title: "Organização", icon: Network, names: ["SETOR"] },
  { title: "Integrações da empresa", advanced: true, names: ["CODIGO_ERP", "OMNI"] },
  { title: "Discagem", icon: Phone, names: ["ASTERISK_RAMAL", "CODTELEFONIA"] },
  {
    title: "Clientes de representantes",
    icon: PhoneCall,
    names: ["LIGA_REPRESENTANTE", "LIGA_REPRESENTANTE_DIAS"],
  },
  {
    title: "Integrações e discagem no CRM clássico",
    advanced: true,
    names: ["IDCAMPANHA_WEON", "CODEC", "AGENDA_LIG", "FILTRA_DDD", "FILTRA_ESTADO"],
  },
  { title: "Agendamentos por dia", icon: CalendarDays, names: ["LIMITE_DIARIO_AGENDAMENTO"] },
  { title: "WhatsApp", icon: MessageCircle, names: ["WHATSAPP", "DESATIVAR_EXIBICAO_WHATS"] },
];

const labels: Record<string, string> = {
  EMAIL: "E-mail de contato",
  WHATSAPP: "WhatsApp para notificações",
  ATIVO: "Situação da conta",
  SETOR: "Setor de atendimento",
  CODIGO_ERP: "Código do usuário no ERP",
  OMNI: "ID do agente no OMNI",
  CODTELEFONIA: "Código do operador na central",
  IDCAMPANHA_WEON: "ID da campanha no WeON",
  CADASTRO: "Edição da ficha de clientes",
  ALTERA_SENHA: "Alterar a própria senha",
  EDITA_CONTATOS: "Incluir e editar contatos",
  EXCLUI_CONTATOS: "Excluir contatos",
  VISUALIZA_COMPRAS: "Visualizar compras",
  AGENDA_LIG: "Acessar o módulo manual",
  FILTRA_DDD: "Limitar discagem por DDD",
  FILTRA_ESTADO: "Limitar discagem por estado",
  LIGA_REPRESENTANTE: "Incluir na fila de ligações",
  LIGA_REPRESENTANTE_DIAS: "Dias sem compra",
  DESATIVAR_EXIBICAO_WHATS: "Visibilidade nas listas do WhatsApp",
};
const hints: Record<string, string> = {
  EMAIL: "Configure o remetente de mensagens na aba E-mail.",
  NOME_EXIBICAO: "Se ficar em branco, o CRM usa o nome cadastrado.",
  WHATSAPP: "Usado nos avisos de menções do chat interno.",
  IDCAMPANHA_WEON: "Use o identificador fornecido pelo WeON.",
  EDITA_CONTATOS: "Cadastrar e corrigir pessoas vinculadas ao cliente.",
  EXCLUI_CONTATOS: "Remover pessoas da ficha de clientes, quando permitido.",
  ALTERA_SENHA: "Permitir a troca no perfil com a senha atual.",
  LIGA_REPRESENTANTE_DIAS: "Prazo desde a última compra. Zero mantém a regra padrão.",
};
// Formatação de leitura. Manter o valor recebido evita regravar números antigos ao salvar outra aba.
function displayWhatsapp(value: string) {
  if (/^\+?55\d{10,11}$/.test(value)) return "+55 " + formatContactPhoneInput(value);
  return /^\d{10,11}$/.test(value) ? formatContactPhoneInput(value) : value;
}
const optionNames: Record<string, Record<string, string>> = {
  NIVEL: {
    ADMIN: "Administrador",
    ATIVO: "Atendimento ativo",
    RECEP: "Atendimento receptivo",
    AMBOS: "Atendimento ativo e receptivo",
    EXTERNO: "Operador externo",
  },
  ATIVO: { SIM: "Ativa", NAO: "Desativada" },
  CADASTRO: { TOTAL: "Edição completa", NULOS: "Somente campos vazios" },
  DESATIVAR_EXIBICAO_WHATS: { "0": "Visível", "1": "Oculto" },
};
// IDs do discador clássico (uCadoperadores.ListaCodec), independentes de CODECS_SIP.
const codecs: Record<string, string> = {
  "0": "PCMU",
  "1": "PCMA",
  "2": "SPEEX",
  "3": "SPEEX 5",
  "4": "SPEEX 15",
  "5": "SPEEX 24",
  "6": "GSM",
  "7": "iLBC",
  "8": "G729A",
  "9": "G723",
};
const codecName = (key: string) => (Object.hasOwn(codecs, key) ? codecs[key]! : `Outro (${key})`);

export function UserAdvanced({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box
      component="details"
      sx={{
        minWidth: 0,
        borderBlock: "1px solid",
        borderColor: "divider",
        "& > summary": {
          cursor: "pointer",
          py: 1.5,
          fontSize: 14,
          fontWeight: 600,
          color: "text.secondary",
        },
        "& > summary:hover": { color: "primary.main" },
      }}
    >
      <summary>{title}</summary>
      <Box sx={{ pt: 1, pb: 2 }}>{children}</Box>
    </Box>
  );
}

type Props = {
  fields: Field[];
  draft: RegistrationDraft;
  editing: boolean;
  active: boolean;
  disabled: boolean;
  errors: Record<string, string>;
  triedSubmit: boolean;
  formId: string;
  sectors: { id: number; name: string }[];
  change: (name: string, value: string) => void;
  photo?: ReactNode;
  emailEnabled: boolean;
  limitEnabled: boolean;
  onLimitToggle: (enabled: boolean) => void;
};

export default function RegistrationFields(props: Props) {
  const { fields, draft, editing, disabled, errors, triedSubmit, formId, sectors, change } = props;
  const [showPassword, setShowPassword] = useState(false);
  const [editingPhone, setEditingPhone] = useState(false);
  useEffect(() => {
    if (!props.active || !draft.SENHA) setShowPassword(false);
  }, [props.active, draft.SENHA]);
  function render(field: Field) {
    const { name, type, nullable, requiredOnCreate } = field;
    const value = draft[name] ?? "";
    const set = (next: string) => change(name, next);
    const label = labels[name] ?? field.label;
    const required = !!requiredOnCreate && !(editing && type === "password");
    const id = `${formId}-field-${name}`;
    const error = triedSubmit || value || editing ? errors[name] : undefined;
    const canClear = !required && (!editing || nullable);
    if (name === "SETOR") {
      const match = sectors.find((s) => String(s.id) === value);
      const selected =
        match ?? (value ? { id: Number(value), name: `Setor #${value} (indisponível)` } : null);
      return (
        <Autocomplete
          key={name}
          id={id}
          options={sectors}
          value={selected}
          disabled={disabled || !sectors.length}
          disableClearable={!canClear && !!value}
          getOptionLabel={(option) =>
            sectors.some((other) => other.id !== option.id && other.name === option.name)
              ? `${option.name} (#${option.id})`
              : option.name
          }
          getOptionKey={(o) => o.id}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          noOptionsText="Nenhum setor encontrado"
          clearText="Remover setor"
          openText="Ver setores"
          closeText="Fechar"
          onChange={(_, next) => set(next ? String(next.id) : "")}
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              label={label}
              required={required}
              placeholder="Buscar setor"
              error={!!error}
              helperText={
                error ||
                (sectors.length
                  ? "Define o setor das conversas no WhatsApp."
                  : "Nenhum setor disponível. O vínculo atual será mantido.")
              }
            />
          )}
        />
      );
    }
    if (name === "CODEC") {
      const selected = value
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);
      return (
        <Autocomplete
          multiple
          disableCloseOnSelect
          filterSelectedOptions
          key={name}
          id={id}
          options={Object.keys(codecs)}
          value={selected}
          disabled={disabled}
          noOptionsText="Nenhum formato encontrado"
          clearText="Limpar formatos"
          openText="Ver formatos"
          closeText="Fechar"
          getOptionLabel={codecName}
          onChange={(_, values) => set(values.join(","))}
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              label="Codecs de áudio"
              placeholder={selected.length ? undefined : "Selecionar formatos"}
              error={!!error}
              helperText={error || "Escolha os formatos aceitos pelo discador clássico."}
            />
          )}
        />
      );
    }
    if (name === "LIMITE_DIARIO_AGENDAMENTO") {
      return (
        <Stack key={name} spacing={1.5} sx={{ gridColumn: "1 / -1" }}>
          <OperatorSwitch
            label="Definir um limite para este usuário"
            hint="Quando desligado, segue apenas a regra da empresa."
            checked={props.limitEnabled}
            disabled={disabled}
            onChange={props.onLimitToggle}
          />
          {props.limitEnabled && (
            <TextField
              size="small"
              id={id}
              label="Limite diário individual"
              disabled={disabled}
              value={value}
              required
              error={!!error}
              helperText={error}
              onChange={(event) => set(event.target.value)}
              slotProps={{
                htmlInput: { inputMode: "numeric" },
                input: { endAdornment: <InputAdornment position="end">por dia</InputAdornment> },
              }}
            />
          )}
          <Typography variant="body2" color="text.secondary">
            A contagem inclui agendamentos pendentes e concluídos do usuário. O limite geral da
            empresa continua valendo.
          </Typography>
        </Stack>
      );
    }
    if (permissions.includes(name)) {
      return (
        <OperatorSwitch
          key={name}
          label={label}
          hint={hints[name]}
          checked={value === "SIM"}
          disabled={disabled}
          onChange={(checked) => set(checked ? "SIM" : "NAO")}
        />
      );
    }
    const visibility = name === "DESATIVAR_EXIBICAO_WHATS";
    const options = visibility ? ["0", "1"] : (field.options ?? []);
    const historical = value !== "" && !options.includes(value);
    const caption = (option: string) =>
      optionNames[name]?.[option] ?? (option === "SIM" ? "Sim" : option === "NAO" ? "Não" : option);
    const unset = editing ? "Sem definição" : "Padrão";
    if (
      visibility ||
      (name !== "ATIVO" &&
        options.length === 2 &&
        options.includes("SIM") &&
        options.includes("NAO"))
    ) {
      return (
        <Box key={name} sx={{ minWidth: 0 }}>
          <Typography id={id + "-label"} variant="body2" sx={operatorLabel}>
            {label}
          </Typography>
          <ToggleButtonGroup
            id={id}
            aria-labelledby={id + "-label"}
            disabled={disabled}
            size="small"
            value={value}
            exclusive
            onChange={(_, next: string | null) => {
              if (next !== null) set(next);
            }}
            fullWidth
            sx={{
              minHeight: "var(--operator-control-height)",
              "& button": { px: 0.75, py: 0.5, lineHeight: 1.25, minWidth: 0, flex: 1 },
              "& button[value='']": { flexGrow: editing ? 1.6 : 1 },
            }}
          >
            {(canClear || !value) && (
              <ToggleButton value="" disabled={!canClear}>
                {unset}
              </ToggleButton>
            )}
            {historical && (
              <ToggleButton value={value} disabled>
                Anterior
              </ToggleButton>
            )}
            {(visibility ? options : ["SIM", "NAO"]).map((option) => (
              <ToggleButton key={option} value={option}>
                {caption(option)}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Box>
      );
    }
    if (type === "select") {
      // Em novas contas o serviço assume SIM quando a situação é omitida.
      const status = name === "ATIVO";
      const current = status && !editing && !value && options.includes("SIM") ? "SIM" : value;
      return (
        <TextField
          key={name}
          id={id}
          size="small"
          select
          label={label}
          value={current}
          required={required}
          disabled={disabled}
          error={!!error}
          helperText={
            error ||
            (name === "CADASTRO" && current === "NULOS"
              ? "Os dados já preenchidos ficam protegidos."
              : undefined)
          }
          onChange={(event) => set(event.target.value)}
          slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
        >
          {(!current || (canClear && !status && name !== "CADASTRO")) && (
            <MenuItem value="" disabled={!canClear || status}>
              {required ? "Selecione o perfil" : unset}
            </MenuItem>
          )}
          {historical && (
            <MenuItem value={value} disabled>
              {value} (anterior)
            </MenuItem>
          )}
          {options.map((option) => (
            <MenuItem key={option} value={option}>
              {caption(option)}
            </MenuItem>
          ))}
        </TextField>
      );
    }
    const password = type === "password";
    const days = name === "LIGA_REPRESENTANTE_DIAS";
    const daysOff =
      days && draft.LIGA_REPRESENTANTE !== undefined && draft.LIGA_REPRESENTANTE !== "SIM";
    const helper =
      password && editing
        ? "Deixe em branco para manter a senha atual."
        : name === "EMAIL" && !props.emailEnabled
          ? undefined
          : daysOff
            ? "Disponível ao incluir clientes de representantes."
            : days && Number(value) > 0
              ? `Inclui quem comprou pela última vez há mais de ${Number(value)} ${Number(value) === 1 ? "dia" : "dias"}.`
              : hints[name];
    return (
      <TextField
        key={name}
        id={id}
        label={label}
        size="small"
        value={name === "WHATSAPP" && !editingPhone ? displayWhatsapp(value) : value}
        onFocus={name === "WHATSAPP" ? () => setEditingPhone(true) : undefined}
        onBlur={name === "WHATSAPP" ? () => setEditingPhone(false) : undefined}
        type={
          password && !showPassword
            ? "password"
            : type === "date"
              ? "date"
              : name === "EMAIL"
                ? "email"
                : name === "WHATSAPP"
                  ? "tel"
                  : "text"
        }
        required={required}
        disabled={disabled || (daysOff && !error)}
        autoComplete={password ? "new-password" : "off"}
        onChange={(event) => set(event.target.value)}
        error={!!error}
        helperText={error || helper}
        sx={name === "LOGIN" && !byName.has("SENHA") ? { gridColumn: "1 / -1" } : undefined}
        placeholder={
          name === "WHATSAPP"
            ? "+55 (54) 99999-0000"
            : name === "EMAIL"
              ? "nome@empresa.com.br"
              : password && editing
                ? "Manter a senha atual"
                : undefined
        }
        slotProps={{
          inputLabel: { shrink: true },
          htmlInput: type === "number" ? { inputMode: "numeric" } : undefined,
          input: password
            ? {
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      disabled={disabled}
                      edge="end"
                      aria-label={
                        showPassword ? "Ocultar senha digitada" : "Mostrar senha digitada"
                      }
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? (
                        <VisibilityOffOutlined fontSize="small" />
                      ) : (
                        <VisibilityOutlined fontSize="small" />
                      )}
                    </IconButton>
                  </InputAdornment>
                ),
              }
            : days
              ? { endAdornment: <InputAdornment position="end">dias</InputAdornment> }
              : undefined,
        }}
      />
    );
  }

  const byName = new Map(fields.map((field) => [field.name, field]));
  const extra = fields.filter(
    (field) => !sections.some((section) => section.names.includes(field.name)),
  );
  return (
    <Stack
      gap={2}
      sx={{
        "& > .MuiStack-root + .MuiStack-root": { borderTop: 1, borderColor: "divider", pt: 2 },
      }}
    >
      {[...sections, { names: extra.map((field) => field.name) } as Section].map(
        ({ names, title, advanced, icon }) => {
          const group = names.flatMap((name) => byName.get(name) ?? []);
          if (!group.length) return null;
          const inputs = group.filter((field) => !permissions.includes(field.name));
          const rows = group.filter((field) => permissions.includes(field.name));
          const grid = inputs.length ? <Box sx={operatorGrid}>{inputs.map(render)}</Box> : null;
          if (advanced && title)
            return (
              <UserAdvanced key={title} title={title}>
                {grid}
              </UserAdvanced>
            );
          return (
            <Stack gap={1.25} key={names[0]}>
              {title && icon && <OperatorHeading icon={icon}>{title}</OperatorHeading>}
              {props.photo && names.includes("NOME") ? (
                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "100px minmax(0, 1fr)" },
                    gap: 2,
                    alignItems: "center",
                  }}
                >
                  {props.photo}
                  {grid}
                </Box>
              ) : (
                grid
              )}
              {rows.length > 0 && <Stack divider={<Divider />}>{rows.map(render)}</Stack>}
            </Stack>
          );
        },
      )}
    </Stack>
  );
}
