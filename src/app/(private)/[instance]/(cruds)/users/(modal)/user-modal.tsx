"use client";
import { useAuthContext } from "@/app/auth-context";
import CrmUserRegistrationDialog from "@/lib/components/crm-user-registration-dialog";
import { useWhatsappContext } from "../../../whatsapp-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import LegacyUserModal from "./legacy-user-modal";
import type { User } from "@/lib/sdk-local";
import { useEffect, useRef } from "react";
import { useUsersContext } from "../users-context";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { RecordStatus } from "@/lib/components/record-page";
import { useUserRecord } from "../use-user-record";

function UserById({ id }: { id: number }) {
  const { closeModal } = useUsersContext();
  const { result, reload, allowed } = useUserRecord(id);
  if (result?.data) return <LegacyUserModal user={result.data} />;
  return (
    <Dialog open onClose={closeModal} aria-label="Cadastro do usuário">
      <DialogTitle>Cadastro do usuário</DialogTitle>
      <DialogContent><RecordStatus allowed={allowed} valid error={result?.error} onRetry={reload} /></DialogContent>
      <DialogActions><Button onClick={closeModal}>Fechar</Button></DialogActions>
    </Dialog>
  );
}

export default function UserModal({ user, userId = user?.CODIGO }: { user?: User; userId?: number }) {
  const { instance, user: actor } = useAuthContext();
  const { loaded, parameters } = useWhatsappContext();
  const { closeModal, sectors, loadUsers } = useUsersContext();
  const scope = JSON.stringify([instance, actor?.CODIGO]);
  const openedScope = useRef(scope).current;
  const changed = openedScope !== scope;
  useEffect(() => {
    if (changed) closeModal();
  }, [changed, closeModal]);
  // A numeric ID belongs to the tenant that opened the form. Do not resolve it
  // again in another session merely because the containing provider survived.
  if (changed || !loaded) return null;
  if (!isFeatureEnabled(parameters, FEATURE_FLAGS.crmUsers)) {
    return !user && userId ? <UserById id={userId} /> : <LegacyUserModal key={openedScope} user={user} />;
  }
  return (
    <CrmUserRegistrationDialog
      key={`${openedScope}:${userId ?? "new"}`}
      userId={userId}
      sectors={sectors}
      onClose={closeModal}
      onSaved={loadUsers}
    />
  );
}
