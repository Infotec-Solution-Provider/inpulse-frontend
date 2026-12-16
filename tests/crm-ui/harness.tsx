import "../monitor/harness.css";
import { createRoot } from "react-dom/client";
import { useContext, useState } from "react";
import { ThemeProvider } from "../../src/app/theme-context";
import { PilotDesignProvider, CrmQueryProvider } from "../../src/lib/ui-system";
import Shell from "../../src/lib/ui-system/monitor-shell";
import CustomersProvider from "../../src/app/(private)/[instance]/(cruds)/customers/customers-context";
import CustomersPage from "../../src/app/(private)/[instance]/(cruds)/customers/page";
import SegmentPage from "../../src/app/(private)/[instance]/(cruds)/customer-segments/page";
import UserCatalog from "../../src/lib/components/crm-user-catalog-management";
import UsersProvider from "../../src/app/(private)/[instance]/(cruds)/users/users-context";
import ChangelogPage from "../../src/app/(private)/[instance]/changelog/page";
import { CHANGELOG_ENTRIES } from "../../src/app/(private)/[instance]/changelog/changelog-data";
import { FEATURE_FLAGS } from "../../src/lib/feature-flags";
import UsersPage from "../../src/app/(private)/[instance]/(cruds)/users/page";
import CustomerManagement from "../../src/lib/components/crm-customer-management";
import { CrmLeaveGuardProvider } from "../../src/lib/ui-system/leave-guard";
import CampaignCatalog from "../../src/lib/components/crm-marketing/catalogs";
import CampaignConfiguration from "../../src/lib/components/crm-marketing/configuration";
import Exceptions from "../../src/lib/components/crm-marketing/exceptions";
import Ordering from "../../src/lib/components/crm-marketing/ordering";
import Purchases from "../../src/lib/components/crm-purchases";
import Catalog from "../../src/lib/components/crm-catalog-management";
import { isCrmCatalog } from "../../src/lib/crm-catalogs-form";
import { navigate, usePathname } from "../monitor/navigation-doubles";
import { AuthContext, AppContext, WhatsappContext } from "./doubles";
const previewParameters = new URLSearchParams(location.search);
if (previewParameters.has("changelog-preview")) {
  CHANGELOG_ENTRIES.push({
    date: "2026-07-24",
    category: "melhoria",
    title: "Entrega demonstrativa de homologação",
    description: "Exemplo de um recurso em validação.",
    homologOnly: true,
    requiresActivation: true,
  });
}
navigate("/tenant-a/customers");
function Harness() {
  const whatsapp = useContext(WhatsappContext);
  const [actor, setActor] = useState(1),
    [tenant, setTenant] = useState("tenant-a"),
    [role, setRole] = useState("ADMIN"),
    [modal, setModal] = useState<unknown>(null);
  const path = usePathname(),
    catalog = path.split("/").at(-1)!;
  const corrections = previewParameters.get("changelog-corrections");
  const parameters = tenant === "tenant-a" && corrections !== null
    ? { ...whatsapp.parameters, [FEATURE_FLAGS.changelogCorrections]: corrections }
    : whatsapp.parameters;
  Object.assign(window, {
    crmUiTest: {
      navigate,
      switchTenant: (value: string) => {
        setTenant(value);
        navigate(`/${value}/customers`);
      },
      switchActor: setActor,
      setRole,
    },
  });
  const content = path.endsWith("/customers") ? (
    <CustomersPage />
  ) : path.endsWith("/changelog") ? (
    <WhatsappContext.Provider value={{ ...whatsapp, parameters }}>
      <ChangelogPage />
    </WhatsappContext.Provider>
  ) : path.endsWith("/users") ? (
    <UsersProvider key={`${tenant}:${actor}`}>
      <UsersPage />
    </UsersProvider>
  ) : path.endsWith("/crm-campaigns") || path.endsWith("/crm-results") ? (
    <CampaignCatalog catalog={path.endsWith("/crm-results") ? "results" : "campaigns"} />
  ) : path.includes("/crm-campaigns/") ? (
    <CampaignConfiguration campaignId={10} />
  ) : path.endsWith("/crm-exceptions") ? (
    <Exceptions />
  ) : path.endsWith("/crm-ordering") ? (
    <Ordering />
  ) : path.endsWith("/crm-purchases") ? (
    <Purchases />
  ) : path.includes("/crm-customers/") ? (
    <CustomerManagement customerId={path.endsWith("/new") ? undefined : Number(catalog)} />
  ) : path.includes("/user-catalogs/") ? (
    <UserCatalog catalog={catalog as "shifts"} />
  ) : path.endsWith("/customer-segments") ? (
    <SegmentPage />
  ) : path.includes("/crm-catalogs/") && isCrmCatalog(catalog) ? (
    <Catalog catalog={catalog} />
  ) : (
    <section className="ip-crud-page">
      <h1>Prévia de navegação</h1>
      <p>Destino: {path}</p>
      <p>Os dados são fictícios; esta etapa demonstra Clientes, Segmentos e catálogos.</p>
      <button onClick={() => navigate(`/${tenant}/customers`)}>Voltar à lista</button>
    </section>
  );
  return (
    <AuthContext.Provider
      value={{
        instance: tenant,
        token: `fixture-${tenant}-${actor}`,
        status: "authenticated",
        user: { CODIGO: actor, NOME: "Supervisão demonstrativa", NIVEL: role },
        signOut: () => {},
      }}
    >
      <AppContext.Provider
        value={{ modal: modal as never, openModal: setModal, closeModal: () => setModal(null) }}
      >
        <ThemeProvider>
          <CrmQueryProvider scope={`${tenant}:${actor}`}>
            <CustomersProvider>
              <CrmLeaveGuardProvider scope={`${tenant}:${actor}`} navigate={navigate}>
                <Shell>
                  <PilotDesignProvider>{content}</PilotDesignProvider>
                </Shell>
              </CrmLeaveGuardProvider>
            </CustomersProvider>
          </CrmQueryProvider>
        </ThemeProvider>
      </AppContext.Provider>
    </AuthContext.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<Harness />);
