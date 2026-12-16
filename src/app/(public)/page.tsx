"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import styles from "./access.module.css";

const LAST_TENANT_STORAGE_KEY = "@inpulse/last-tenant";

function normalizeTenantName(value: string) {
  return value.trim().replace(/^\/+|\/+$/g, "").toLowerCase();
}

export default function TenantEntryPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("trocar") !== "1") {
      const savedTenant = normalizeTenantName(localStorage.getItem(LAST_TENANT_STORAGE_KEY) ?? "");
      if (savedTenant) {
        router.replace(`/${savedTenant}/login`);
        return;
      }
    }
    setReady(true);
  }, [router]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const data = new FormData(event.currentTarget);
    const normalizedTenant = normalizeTenantName(String(data.get("tenant") ?? ""));
    if (!normalizedTenant) {
      return;
    }

    localStorage.setItem(LAST_TENANT_STORAGE_KEY, normalizedTenant);
    router.push(`/${normalizedTenant}/login`);
  };

  return (
    <>
      <h1>Selecionar empresa</h1>
      <form className={styles.form} onSubmit={handleSubmit}>
        <div className={styles.field}>
          <label htmlFor="tenant">Empresa</label>
          <input
            id="tenant"
            name="tenant"
            placeholder="Digite o nome da empresa"
            required
            autoComplete="organization"
            autoCapitalize="none"
            enterKeyHint="go"
            spellCheck={false}
          />
        </div>
        <button className={styles.submit} type="submit" disabled={!ready}>
          Continuar <ArrowRight size={18} aria-hidden="true" />
        </button>
      </form>
    </>
  );
}
