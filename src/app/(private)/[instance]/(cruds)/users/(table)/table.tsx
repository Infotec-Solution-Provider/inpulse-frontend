"use client";
import { TableHead } from "@mui/material";
import { useAuthContext } from "@/app/auth-context";
import { User, UserRole } from "@/lib/sdk-local";
import {
  Button,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TablePagination,
  TableRow,
} from "@mui/material";
import { useEffect, useState } from "react";
import CrmUserHistoryDialog from "@/lib/components/crm-user-history-dialog";
import { toast } from "react-toastify";
import authService from "@/lib/services/auth.service";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import UserSipConfigModal from "../(modal)/user-sip-config-modal";
import { useUsersContext } from "../users-context";
import { useWhatsappContext } from "../../../whatsapp-context";
import UsersTableHeader from "./table-header";
import UsersTableItem from "./table-item";

export default function UsersTable() {
  const { token, user: actor, instance, impersonating } = useAuthContext();
  const { state, dispatch, openUserModal } = useUsersContext();
  const { parameters } = useWhatsappContext();
  const [sipConfigUser, setSipConfigUser] = useState<User | null>(null);
  const [historyUser, setHistoryUser] = useState<{ user: User; instance: string; actorId: number } | null>(null);
  useEffect(() => { setHistoryUser(null); setSipConfigUser(null); }, [instance, actor?.CODIGO]);
  const canEdit = actor?.NIVEL === UserRole.ADMIN;
  const canUseSipConfig = canEdit && isFeatureEnabled(parameters, FEATURE_FLAGS.sipConfig);

  function openEditUserModal(user: User) {
    openUserModal(user);
  }

  function openSipConfigModal(user: User) {
    setSipConfigUser(user);
  }

  async function openImpersonation(user: User) {
    if (!window.confirm(`Entrar como ${user.NOME || user.LOGIN} em uma nova aba? As ações serão realizadas em nome desse usuário.`)) return;
    const tab = window.open("about:blank", "_blank");
    if (!tab) { toast.error("Permita a abertura de novas abas para entrar como outro usuário."); return; }
    try {
      const { credential } = await authService.startImpersonation(user.CODIGO);
      tab.opener = null;
      tab.location.replace(`/${encodeURIComponent(instance)}#impersonation=${encodeURIComponent(credential)}`);
    } catch {
      tab.close();
      toast.error("Não foi possível iniciar a impersonação.");
    }
  }

  const onChangePage = (page: number) => {
    dispatch({ type: "change-page", page });
  };

  const onChangePerPage = (perPage: number) => {
    dispatch({ type: "change-per-page", perPage });
  };

  return (
    <div className="flex min-w-0 w-full flex-col gap-4">
      <UsersTableHeader />
      <div className="ip-crud-table">
        <TableContainer className="w-full overflow-auto">
          <Table className="scrollbar-whatsapp" stickyHeader>
            <TableHead>
              <TableRow>
                {["Usuário", "E-mail", "Perfil", "Setor", "Ações"].map((label) => (
                  <TableCell key={label}>{label}</TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody
              sx={{
                minHeight: state.isLoading || state.users.length === 0 ? "300px" : "auto",
              }}
            >
              {state.isLoading && (
                <TableRow sx={{ height: "300px" }}>
                  <TableCell
                    colSpan={5}
                    className="border-0"
                    sx={{
                      textAlign: "center",
                      backgroundColor: "transparent",
                    }}
                  >
                    <div className="flex flex-col items-center gap-3 py-8">
                      <CircularProgress size={40} />
                      <span className="text-sm font-medium text-gray-600 dark:text-gray-300">
                        Carregando usuários...
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              )}
              {!state.isLoading && state.users.length === 0 && (
                <TableRow sx={{ height: "300px" }}>
                  <TableCell
                    colSpan={5}
                    className="border-0"
                    sx={{
                      textAlign: "center",
                      backgroundColor: "transparent",
                      borderBottom: "none",
                    }}
                  >
                    <div className="flex flex-col items-center gap-2 py-8">
                      <span className="text-sm text-gray-500 dark:text-gray-400">
                        Nenhum usuário encontrado
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              )}
              {!state.isLoading &&
                state.users.map((user) => (
                  <UsersTableItem
                    key={`${user.NOME}_${user.CODIGO}`}
                    user={user}
                    canImpersonate={!impersonating && canEdit && user.CODIGO !== actor?.CODIGO && user.ATIVO === "SIM"}
                    openImpersonationHandler={openImpersonation}
                    canEdit={canEdit}
                    openHistoryHandler={canEdit && !impersonating && actor ? (user) => setHistoryUser({ user, instance, actorId: actor.CODIGO }) : undefined}
                    canUseSipConfig={canUseSipConfig}
                    openEditModalHandler={openEditUserModal}
                    openSipConfigModalHandler={openSipConfigModal}
                  />
                ))}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={Number(state.totalRows || 0)}
          page={Number(state.filters.page || 1) - 1}
          rowsPerPage={Number(state.filters.perPage || 10)}
          labelRowsPerPage="Por página"
          labelDisplayedRows={(info) => {
            const { from, to, count } = info;
            return `${from}-${to} de ${count}`;
          }}
          onRowsPerPageChange={(e) => onChangePerPage(+e.target.value)}
          onPageChange={(_, newPage) => onChangePage(newPage)}
          sx={{
            ".MuiTablePagination-selectLabel, .MuiTablePagination-displayedRows": {
              marginBottom: 0,
            },
          }}
        />
      </div>

      {historyUser && token && canEdit && !impersonating && historyUser.instance === instance && historyUser.actorId === actor?.CODIGO && (
        <CrmUserHistoryDialog
          key={`${instance}:${historyUser.user.CODIGO}`}
          userId={historyUser.user.CODIGO}
          name={historyUser.user.NOME || `Operador #${historyUser.user.CODIGO}`}
          context={{ instance, token }}
          onClose={() => setHistoryUser(null)}
        />
      )}
      {canUseSipConfig && sipConfigUser ? (
        <UserSipConfigModal
          open={Boolean(sipConfigUser)}
          userId={sipConfigUser.CODIGO}
          userName={sipConfigUser.NOME || `Operador #${sipConfigUser.CODIGO}`}
          token={token || undefined}
          instance={instance}
          onClose={() => setSipConfigUser(null)}
        />
      ) : null}
    </div>
  );
}
