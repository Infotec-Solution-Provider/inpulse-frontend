"use client";
import { CrmPage, UiIcon } from "@/lib/ui-system";
import { useCustomersContext } from "./customers-context";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { AppContext } from "../../app-context";
import { useContext, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Tab, Tabs } from "@mui/material";
import CreateCustomerModal from "./(table)/(modal)/create-customer-modal";
import CustomersTable from "./(table)/table";
import NewContactsView from "./_views/new-contacts";

function CustomerViews({ instance, customizable }: { instance: string; customizable: boolean }) {
  const [view, setView] = useState<"customers" | "new-contacts">("customers");
  const [visitedContacts, setVisitedContacts] = useState(false);
  return (
    <>
      <Tabs
        value={view}
        aria-label="Visões de clientes"
        onChange={(_event, next: typeof view) => {
          setView(next);
          if (next === "new-contacts") setVisitedContacts(true);
        }}
      >
        <Tab id="customers-tab" aria-controls="customers-panel" label="Clientes cadastrados" value="customers" />
        <Tab id="new-contacts-tab" aria-controls="new-contacts-panel" label="Novos contatos" value="new-contacts" />
      </Tabs>
      <div role="tabpanel" id="customers-panel" aria-labelledby="customers-tab" hidden={view !== "customers"}>
        <CustomersTable customizable={customizable} />
      </div>
      <div role="tabpanel" id="new-contacts-panel" aria-labelledby="new-contacts-tab" hidden={view !== "new-contacts"}>
        {visitedContacts && <NewContactsView instance={instance} active={view === "new-contacts"} />}
      </div>
    </>
  );
}

export default function CustomersManagementPage() {
  const { parameters } = useWhatsappContext();
  const fullRegistration = isFeatureEnabled(parameters, FEATURE_FLAGS.crmCustomers);
  const { state } = useCustomersContext(),
    { user, instance } = useAuthContext(),
    { openModal } = useContext(AppContext),
    router = useRouter();
  const canViewNewContacts = Boolean(instance.trim()) && user?.NIVEL === "ADMIN";
  const canCustomizeCustomers = canViewNewContacts && instance.trim().toLowerCase() === "suprimaxxi";
  const create = () =>
    user?.NIVEL === "ADMIN" && fullRegistration
      ? router.push(`/${instance}/crm-customers/new`)
      : openModal(<CreateCustomerModal />);
  return (
    <CrmPage
      title="Clientes"
      description="Consulte e mantenha os clientes e seus dados comerciais."
      count={canViewNewContacts || state.isLoading ? undefined : state.totalRows}
      actions={
        <Button
          onClick={create}
          variant="contained"
          startIcon={<UiIcon name="add" scale="toolbar" />}
        >
          Novo cliente
        </Button>
      }
    >
      {canViewNewContacts
        ? <CustomerViews key={`${instance}:${user?.CODIGO}`} instance={instance} customizable={canCustomizeCustomers} />
        : <CustomersTable />}
    </CrmPage>
  );
}
