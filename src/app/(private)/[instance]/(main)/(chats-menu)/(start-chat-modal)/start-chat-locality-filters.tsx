import instancesService from "@/lib/services/instances.service";
import type { StartChatBusinessFilters } from "@/lib/types/customer-business-filters";
import { Alert, Autocomplete, Button, TextField, createFilterOptions } from "@mui/material";
import { useEffect, useMemo, useState } from "react";

const cityLimit = 20;
const cityLabel = (pair: string) => `${pair.slice(3)} · ${pair.slice(0, 2)}`;
const filterCities = createFilterOptions<string>({
  stringify: cityLabel,
  limit: 80,
  trim: true,
});

type Catalog = { states: Map<string, string>; cities: string[] };

export default function StartChatLocalityFilters({
  filters,
  onChange,
}: {
  filters: StartChatBusinessFilters;
  onChange: (value: StartChatBusinessFilters) => void;
}) {
  const { states, cityPairs = [] } = filters;
  const [catalog, setCatalog] = useState<Catalog>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    setFailed(false);
    Promise.all([instancesService.getStates(), instancesService.getMunicipalities()])
      .then(([ufs, municipalities]) => {
        if (!current) return;
        if (!ufs.length || !municipalities.length) throw new Error("Catálogo vazio");
        const cities = [...municipalities]
          .sort((a, b) => a.name.localeCompare(b.name, "pt-BR") || a.uf.localeCompare(b.uf))
          .map(({ uf, name }) => `${uf}:${name}`);
        setCatalog({
          states: new Map(ufs.map(({ code, name }) => [code, `${code} · ${name}`])),
          cities,
        });
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [retry]);

  const cities = useMemo(() => {
    const all = catalog?.cities ?? [];
    if (!states.length) return all;
    const allowed = new Set(states);
    return all.filter((pair) => allowed.has(pair.slice(0, 2)));
  }, [catalog, states]);
  const common = {
    multiple: true,
    size: "small",
    disableCloseOnSelect: true,
    limitTags: 2,
    loading: !catalog && !failed,
    loadingText: "Carregando…",
    noOptionsText: failed ? "Lista indisponível" : "Nenhuma opção encontrada",
    openText: "Abrir lista",
    closeText: "Fechar lista",
    clearText: "Limpar seleção",
    sx: { minWidth: 0, "& .MuiChip-root": { maxWidth: "100%" } },
  } as const;
  return (
    <>
      <Autocomplete
        {...common}
        options={Array.from(catalog?.states.keys() ?? [])}
        value={states}
        getOptionLabel={(code) => catalog?.states.get(code) ?? code}
        onChange={(_, next) =>
          onChange({
            ...filters,
            states: next,
            cityPairs: cityPairs.filter((pair) => !next.length || next.includes(pair.slice(0, 2))),
          })
        }
        renderInput={(params) => (
          <TextField {...params} label="Estados" placeholder={states.length ? "" : "Nome ou UF"} />
        )}
      />
      <Autocomplete
        {...common}
        options={cities}
        value={cityPairs}
        filterOptions={filterCities}
        getOptionLabel={cityLabel}
        getOptionDisabled={(pair) => cityPairs.length >= cityLimit && !cityPairs.includes(pair)}
        onChange={(_, next) => onChange({ ...filters, cityPairs: next })}
        renderInput={(params) => (
          <TextField
            {...params}
            label="Cidades"
            placeholder={cityPairs.length ? "" : "Buscar município"}
            helperText={cityPairs.length === cityLimit ? "Limite de 20 cidades" : undefined}
          />
        )}
      />
      {failed && (
        <Alert
          className="sm:col-span-2"
          severity="warning"
          action={
            <Button color="inherit" size="small" onClick={() => setRetry((n) => n + 1)}>
              Tentar novamente
            </Button>
          }
        >
          Não foi possível carregar os estados e as cidades.
        </Alert>
      )}
    </>
  );
}
