import { useEffect, useState } from "react";
import type { Named, TriageApi } from "@/lib/services/triage.service";
import s from "./triage.module.css";
export function Operators({ api, id }: { api: TriageApi; id: number }) {
  const [grants, setGrants] = useState<Named[]>([]),
    [found, setFound] = useState<Named[]>([]);
  const [search, setSearch] = useState(""),
    [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let open = true;
    api
      .grants(id)
      .then((v) => {
        if (open) setGrants(v.users);
      })
      .catch((e) => {
        if (open) setError(e.message);
      });
    return () => {
      open = false;
    };
  }, [api, id]);
  useEffect(() => {
    let open = true;
    setFound([]);
    const timer = setTimeout(() => {
      if (search.trim())
        api
          .operators(search.trim())
          .then((v) => {
            if (open) setFound(v.users);
          })
          .catch((e) => {
            if (open) setError(e.message);
          });
    }, 250);
    return () => {
      open = false;
      clearTimeout(timer);
    };
  }, [api, search]);
  async function grant(user: Named, enabled: boolean) {
    setBusy(true);
    setError("");
    try {
      setGrants((await api.grant(id, user.id, enabled)).users);
      setSearch("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={s.fields}>
      <h3>Supervisores do canal</h3>
      <p>Quem tem acesso pode criar, editar, publicar, pausar e reverter os bots deste número.</p>
      {error && <p role="alert">{error}</p>}
      {grants.length === 0 && <p>Nenhuma delegação neste canal.</p>}
      {grants.map((u) => (
        <div className={s.row} key={u.id}>
          <strong>{u.name}</strong>
          <button disabled={busy} onClick={() => grant(u, false)}>
            Revogar acesso
          </button>
        </div>
      ))}
      <label>
        Buscar usuário da empresa
        <input value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>
      {found
        .filter((u) => !grants.some((g) => g.id === u.id))
        .map((u) => (
          <div className={s.row} key={u.id}>
            <span>{u.name}</span>
            <button disabled={busy} onClick={() => grant(u, true)}>
              Delegar acesso
            </button>
          </div>
        ))}
    </div>
  );
}
