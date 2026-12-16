"use client";
import { CrmPage, UiIcon } from "@/lib/ui-system";
import { useCustomersContext } from "./customers-context";
import { useAuthContext } from "@/app/auth-context";
import { AppContext } from "../../app-context";
import { useContext, useState } from "react";
import { Button, Tab, Tabs } from "@mui/material";
import CreateCustomerModal from "./(table)/(modal)/create-customer-modal";
import CustomersTable from "./(table)/table";
import { canCustomizeRegisteredCustomers } from "./_views/model";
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
  const { state } = useCustomersContext(),
    { user, instance, token } = useAuthContext(),
    { openModal } = useContext(AppContext);
  const canViewNewContacts = Boolean(instance.trim()) && user?.NIVEL === "ADMIN";
  const canCustomizeCustomers = canCustomizeRegisteredCustomers(instance, user?.NIVEL);
  const create = () => openModal(<CreateCustomerModal />);
  return (
    <CrmPage
      title="Clientes"
      description="Consulte e mantenha os clientes e seus dados comerciais."
      count={canViewNewContacts || state.isLoading ? undefined : state.totalRows}
      actions={
        <Button
          disabled={!token || !user || !instance.trim()}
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
