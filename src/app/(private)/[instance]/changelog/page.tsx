"use client";

import { AuthContext } from "@/app/auth-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { UserRole } from "@/lib/sdk-local";
import { CrmPage, CrmToolbar } from "@/lib/ui-system/crm-components";
import { UiIcon } from "@/lib/ui-system/icons";
import { normalizeSearchText } from "@/lib/utils/normalize-search-text";
import { Alert, Button, Chip, InputAdornment, TextField } from "@mui/material";
import { Bug, Sparkles, TrendingUp } from "lucide-react";
import { useContext, useEffect, useRef, useState } from "react";
import { useWhatsappContext } from "../whatsapp-context";
import { userGoalsEnabled } from "@/lib/services/user-goals.service";
import useScheduleBatchOptions from "../monitor/telephony/use-schedule-batch-options";
import { CHANGELOG_ENTRIES, isPublished, type ChangelogCategory, type ChangelogEntry } from "./changelog-data";
import "./changelog.css";

const CATEGORIES = {
  novidade: { label: "Novidade", icon: Sparkles, color: "--ip-accent" },
  melhoria: { label: "Melhoria", icon: TrendingUp, color: "--ip-success" },
  correcao: { label: "Correção", icon: Bug, color: "--ip-warning" },
};

const FILTERS = [
  { value: "todos", label: "Todas" },
  { value: "novidade", label: "Novidades" },
  { value: "melhoria", label: "Melhorias" },
  { value: "correcao", label: "Correções" },
] as const;

const monthFormat = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

export default function ChangelogPage() {
  const { instance, user } = useContext(AuthContext);
  const { loaded, parameters } = useWhatsappContext();
  const [category, setCategory] = useState<ChangelogCategory | "todos">("todos");
  const [query, setQuery] = useState("");
  const [isHomolog, setIsHomolog] = useState(false);
  const batchOptions = useScheduleBatchOptions(instance, user?.NIVEL === UserRole.ADMIN ? user.CODIGO : null);
  const searchInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setIsHomolog(window.location.hostname === "homolog.infotecrs.inf.br");
  }, []);

  if (!user) {
    return (
      <CrmPage title="Central de Novidades">
        <p role="status" className="ip-changelog-status ip-muted">
          Carregando permissões…
        </p>
      </CrmPage>
    );
  }

  if (user.NIVEL !== UserRole.ADMIN) {
    return (
      <CrmPage title="Central de Novidades">
        <Alert severity="info">Acesso restrito a administradores.</Alert>
      </CrmPage>
    );
  }

  const showCorrections = loaded && isFeatureEnabled(parameters, FEATURE_FLAGS.changelogCorrections);
  const filters = showCorrections ? FILTERS : FILTERS.filter((item) => item.value !== "correcao");
  const activeCategory = !showCorrections && category === "correcao" ? "todos" : category;
  const terms = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  type PublishedEntry = ChangelogEntry & { date: string };
  const visibleEntries = CHANGELOG_ENTRIES.filter((entry): entry is PublishedEntry => {
    const forUserGoals = entry.feature === "user-goals";
    const inHomolog = forUserGoals ? process.env.NEXT_PUBLIC_USER_GOALS_HOMOLOG === "true" : isHomolog;
    if (!isPublished(entry, inHomolog)) return false;
    if (forUserGoals && !userGoalsEnabled(instance)) return false;
    if (entry.feature === "schedule-temporary" && !batchOptions?.temporaryEnabled) return false;
    if (entry.feature === "schedule-batch" && !batchOptions?.enabled) return false;
    if (entry.feature === "schedule-window" && !process.env.NEXT_PUBLIC_SCHEDULE_WINDOW_ENABLED_INSTANCES
      ?.split(",").some(name => name.trim() === instance)) return false;
    if (entry.instances && !entry.instances.includes(instance)) return false;
    if (!showCorrections && entry.category === "correcao") return false;
    if (activeCategory !== "todos" && entry.category !== activeCategory) return false;
    const text = normalizeSearchText(`${entry.title} ${entry.description}`);
    return terms.every((term) => text.includes(term));
  });
  const resultCount = visibleEntries.length;
  const resultLabel = resultCount === 1 ? "atualização encontrada" : "atualizações encontradas";
  const months = new Map<string, PublishedEntry[]>();
  for (const entry of visibleEntries) {
    const month = entry.date.slice(0, 7);
    const entries = months.get(month);
    if (entries) entries.push(entry);
    else months.set(month, [entry]);
  }

  return (
    <div className="ip-changelog">
      <CrmPage
        title="Central de Novidades"
        description="Acompanhe as entregas recentes do in.pulse."
      >
        <CrmToolbar>
          <div className="ip-crud-search">
            <TextField
              size="small"
              type="search"
              label="Buscar nas novidades"
              inputRef={searchInput}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <UiIcon name="search" scale="metadata" />
                    </InputAdornment>
                  ),
                },
              }}
            />
          </div>
          <div className="ip-changelog-filters" role="group" aria-label="Filtrar por categoria">
            {filters.map((item) => (
              <Chip
                key={item.value}
                label={item.label}
                color={activeCategory === item.value ? "primary" : "default"}
                variant={activeCategory === item.value ? "filled" : "outlined"}
                onClick={() => setCategory(item.value)}
                aria-pressed={activeCategory === item.value}
              />
            ))}
          </div>
        </CrmToolbar>

        <p className="ip-changelog-results ip-muted" role="status">
          {resultCount === 0 ? "Nenhuma atualização encontrada." : `${resultCount} ${resultLabel}`}
        </p>

        {resultCount === 0 && (
          <div>
            <Button
              variant="outlined"
              onClick={() => {
                setQuery("");
                setCategory("todos");
                searchInput.current?.focus();
              }}
            >
              Limpar filtros
            </Button>
          </div>
        )}

        {[...months].map(([month, entries]) => (
          <section
            key={month}
            aria-labelledby={`novidades-${month}`}
            className="ip-changelog-month"
          >
            <h2 id={`novidades-${month}`}>{monthFormat.format(new Date(`${month}-01`))}</h2>
            <ol className="ip-crud-record-list" role="list">
              {entries.map((entry) => {
                const presentation = CATEGORIES[entry.category];

                return (
                  <li key={`${entry.date}-${entry.title}`}>
                    <article className="ip-crud-record">
                      <div className="ip-changelog-meta ip-muted">
                        <span>
                          <UiIcon
                            icon={presentation.icon}
                            scale="metadata"
                            style={{ color: `var(${presentation.color})` }}
                          />
                          {presentation.label}
                        </span>
                        <time dateTime={entry.date}>
                          {entry.dateKind === "implementation" && "Implementação em "}
                          {dateFormat.format(new Date(entry.date))}
                        </time>
                        {entry.homologOnly && <span>Em homologação</span>}
                      </div>
                      <h3>{entry.title}</h3>
                      <p className="ip-muted">{entry.description}</p>
                      {entry.requiresActivation && (
                        <p className="ip-changelog-activation ip-muted">
                          <UiIcon name="info" scale="metadata" />
                          <span>Se ainda não estiver habilitado, solicite a ativação.</span>
                        </p>
                      )}
                    </article>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </CrmPage>
    </div>
  );
}
