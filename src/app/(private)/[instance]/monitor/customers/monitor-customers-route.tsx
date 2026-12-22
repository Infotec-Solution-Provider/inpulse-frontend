"use client";

import { Button } from "@mui/material";
import Link from "next/link";
import { useEffect } from "react";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "../../whatsapp-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import CrmSearch from "./crm-search";
import Repurchase from "./repurchase-view";
import AlmostInactive from "./almost-inactive-view";

const titles = { search: "Filtro do CRM", repurchase: "Recompra a expirar", "almost-inactive": "Clientes quase inativos" };

export default function MonitorCustomersRoute({ view }: { view: keyof typeof titles }) {
  const { instance, user, token } = useAuthContext();
  const { loaded, parameters } = useWhatsappContext();
  const allowed = user?.NIVEL === "ADMIN" && isFeatureEnabled(parameters, FEATURE_FLAGS.crmCustomers);

  useEffect(() => {
    if (!loaded || !allowed || !instance || !user || !token) return;
    try {
      localStorage.setItem(`monitor_tab:v1:${encodeURIComponent(instance)}:${user.CODIGO}`, "customers");
    } catch { /* A preferência é opcional. */ }
  }, [loaded, allowed, instance, user, token]);

  if (!loaded || !user || !token) return <p role="status" className="p-5">Carregando permissões…</p>;
  if (!allowed || !instance) return <p role="alert" className="p-5">Monitoria de clientes indisponível para esta instância.</p>;

  const basePath = `/${encodeURIComponent(instance)}/monitor/customers`;
  const scope = JSON.stringify([instance, user.CODIGO, user.SETOR]);
  return (
    <section className="ip-page flex min-h-0 w-full min-w-0 flex-col gap-4 lg:h-full lg:overflow-hidden" aria-label="Monitoria de clientes">
      <header className="ip-page-header shrink-0">
        <h1>{titles[view]}</h1>
      </header>
      <nav aria-label="Consultas de clientes" className="flex shrink-0 flex-wrap gap-2">
        <Button component={Link} href={basePath} prefetch={false} aria-current={view === "search" ? "page" : undefined} variant={view === "search" ? "contained" : "outlined"}>
          Filtro do CRM
        </Button>
        <Button component={Link} href={`${basePath}/repurchase`} prefetch={false} aria-current={view === "repurchase" ? "page" : undefined} variant={view === "repurchase" ? "contained" : "outlined"}>
          Recompra a expirar
        </Button>
        <Button component={Link} href={`${basePath}/almost-inactive`} prefetch={false}
          aria-current={view === "almost-inactive" ? "page" : undefined} variant={view === "almost-inactive" ? "contained" : "outlined"}>
          Clientes quase inativos
        </Button>
      </nav>
      {view === "search" && <CrmSearch instance={instance} key={scope} />}
      {view === "repurchase" && <Repurchase instance={instance} key={scope} />}
      {view === "almost-inactive" && <AlmostInactive instance={instance} userId={user.CODIGO} key={scope} />}
    </section>
  );
}
