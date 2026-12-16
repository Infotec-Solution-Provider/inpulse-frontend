"use client";
import { CrmPage, UiIcon } from "@/lib/ui-system";
import { useCustomersContext } from "./customers-context";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { CustomerCrmEditor } from "@/lib/components/crm-customer-management";
import { useState } from "react";
import { Button } from "@mui/material";
import CreateCustomerModal from "./(table)/(modal)/create-customer-modal";
import CustomersTable from "./(table)/table";
export default function CustomersManagementPage() {
  const { parameters } = useWhatsappContext();
  const fullRegistration = isFeatureEnabled(parameters, FEATURE_FLAGS.crmCustomers);
  const { state, loadCustomers } = useCustomersContext();
  const { user, instance, token } = useAuthContext();
  const [creating, setCreating] = useState<string | null>(null);
  const complete = user?.NIVEL === "ADMIN" && fullRegistration;
  const scope = `${instance}:${user?.CODIGO}:${complete}`;
  const close = () => setCreating(null);
  const created = () => {
    close();
    loadCustomers();
  };
  return (
    <CrmPage
      title="Clientes"
      description="Consulte e mantenha os clientes e seus dados comerciais."
      count={state.isLoading ? undefined : state.totalRows}
      actions={
        <Button
          disabled={!token || !user}
          onClick={() => setCreating(scope)}
          variant="contained"
          startIcon={<UiIcon name="add" scale="toolbar" />}
        >
          Novo cliente
        </Button>
      }
    >
      <CustomersTable />
      {creating === scope && token && user && (
        complete ? (
          <CustomerCrmEditor
            key={scope}
            instance={instance}
            userId={user.CODIGO}
            token={token}
            creationDialog={{ close, created }}
          />
        ) : (
          <CreateCustomerModal key={scope} onClose={close} onCreated={created} />
        )
      )}
    </CrmPage>
  );
}
