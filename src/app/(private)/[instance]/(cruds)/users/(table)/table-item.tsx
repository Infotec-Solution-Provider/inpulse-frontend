"use client";
import RecordLink from "@/lib/components/record-link";
import type { User } from "@/lib/sdk-local";
import { Avatar, TableRow, TableCell } from "@mui/material";
import filesService from "@/lib/services/files.service";
import { History, Login } from "@mui/icons-material";
import { OperationalIconButton, UiIcon } from "@/lib/ui-system";
import { useUsersContext } from "../users-context";
interface Props {
  user: User;
  canEdit: boolean;
  canUseSipConfig: boolean;
  canImpersonate: boolean;
  openImpersonationHandler: (user: User) => void;
  openHistoryHandler?: (user: User) => void;
  openEditModalHandler: (user: User) => void;
  openSipConfigModalHandler: (user: User) => void;
}
export default function UsersTableItem({
  user,
  canEdit,
  canUseSipConfig,
  canImpersonate,
  openImpersonationHandler,
  openHistoryHandler,
  openEditModalHandler,
  openSipConfigModalHandler,
}: Props) {
  const { sectors } = useUsersContext();
  const roles: Record<string, string> = {
      ADMIN: "Administrador",
      ATIVO: "Ativo",
      RECEP: "Receptivo",
      AMBOS: "Ambos",
      EXTERNO: "Externo",
    },
    name = user.NOME || `Usuário #${user.CODIGO}`;
  return (
    <TableRow hover>
      <TableCell className="ip-crud-customer-identity" data-label="Usuário">
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <Avatar
            aria-hidden="true"
            src={user.AVATAR_ID ? filesService.getFileDownloadUrl(user.AVATAR_ID) : undefined}
            sx={{ width: 36, height: 36, fontSize: 13, flexShrink: 0, bgcolor: "var(--ip-accent-soft)", color: "var(--ip-accent)" }}
          >
            {name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "U"}
          </Avatar>
          <div style={{ minWidth: 0 }}>
            <strong style={{ fontWeight: 500 }}>
              <RecordLink reference={{ kind: "user", id: user.CODIGO }} unavailable={!canEdit} onOpen={() => openEditModalHandler(user)}>
                {name}
              </RecordLink>
            </strong>
            <div className="ip-muted" style={{ fontSize: 12, marginTop: 3 }}>
              #{user.CODIGO} · {user.LOGIN || "Sem login"}
            </div>
          </div>
        </div>
      </TableCell>
      <TableCell data-label="E-mail">{user.EMAIL || "—"}</TableCell>
      <TableCell data-label="Perfil">{roles[user.NIVEL ?? ""] ?? user.NIVEL ?? "—"}</TableCell>
      <TableCell data-label="Setor">
        {sectors.find((s) => s.id === user.SETOR)?.name ??
          (user.SETOR ? `Setor #${user.SETOR}` : "—")}
      </TableCell>
      <TableCell data-label="Ações" align="right">
        <div className="flex justify-end gap-1">
          {canImpersonate && (
            <OperationalIconButton label={`Entrar como ${name}`} tooltip="Entrar como usuário" onClick={() => openImpersonationHandler(user)}>
              <Login fontSize="small" />
            </OperationalIconButton>
          )}
          {canUseSipConfig && (
            <OperationalIconButton
              label={`Configurar SIP de ${name}`}
              tooltip="Configurar SIP"
              onClick={() => openSipConfigModalHandler(user)}
            >
              <UiIcon name="phone" scale="row" />
            </OperationalIconButton>
          )}
          {openHistoryHandler && (
            <OperationalIconButton label={`Ver histórico de ${name}`} tooltip="Ver histórico"
              onClick={() => openHistoryHandler(user)}>
              <History fontSize="small" />
            </OperationalIconButton>
          )}
          {canEdit && (
            <OperationalIconButton
              label={`Editar ${name}`}
              tooltip="Editar usuário"
              onClick={() => openEditModalHandler(user)}
            >
              <UiIcon name="edit" scale="row" />
            </OperationalIconButton>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}
