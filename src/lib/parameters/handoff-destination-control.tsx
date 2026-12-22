"use client";

import { useEffect, useMemo, useState } from "react";
import { Autocomplete, Button, MenuItem, TextField } from "@mui/material";
import parameterSettingsService from "@/lib/services/parameter-settings.service";
import { parseHandoffDraft } from "./handoff-destination";
import type { HandoffDestinationOptions } from "./parameter-settings.types";
import type { CrmRequestContext } from "@/lib/sdk-local/crm-request-context";

interface Props {
  sourceUserId: number;
  operatorContext?: CrmRequestContext;
  value: string | null;
  disabled: boolean;
  error?: string;
  onChange: (value: string | null) => void;
}

function NamedDestination({
  sourceUserId,
  operatorContext,
  type,
  selectedId,
  disabled,
  error,
  onSelect,
}: {
  sourceUserId: number;
  operatorContext?: CrmRequestContext;
  type: "wallet" | "user";
  selectedId?: number;
  disabled: boolean;
  error?: string;
  onSelect: (id?: number) => void;
}) {
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<HandoffDestinationOptions | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadFailed(false);
    const request = window.setTimeout(
      async () => {
        try {
          const options = await parameterSettingsService.getHandoffDestinations(
            sourceUserId,
            type,
            search,
            selectedId,
            controller.signal,
            operatorContext,
          );
          if (!controller.signal.aborted) setResult(options);
        } catch {
          if (!controller.signal.aborted) setLoadFailed(true);
        } finally {
          if (!controller.signal.aborted) setLoading(false);
        }
      },
      search ? 250 : 0,
    );

    return () => {
      window.clearTimeout(request);
      controller.abort();
    };
  }, [sourceUserId, type, search, selectedId, retry, operatorContext?.instance, operatorContext?.token]);

  const selected = useMemo(() => {
    if (selectedId === undefined) return null;
    if (result?.selected?.id === selectedId) return result.selected;
    return (
      result?.options.find((option) => option.id === selectedId) ?? { id: selectedId, name: null }
    );
  }, [result, selectedId]);
  const unavailable =
    selected &&
    !loading &&
    (selected.name === null || ("available" in selected && !selected.available));
  let hint = result?.hasMore ? "Busque pelo nome ou código para ver mais opções." : undefined;
  if (unavailable)
    hint = "Destino indisponível. A supervisão do setor recebe o atendimento nesse caso.";
  if (loadFailed) hint = "Não foi possível consultar os destinos.";

  return (
    <div className="min-w-0 flex-1">
      <Autocomplete<{ id: number; name: string | null }>
        size="small"
        disabled={disabled}
        loading={loading}
        loadingText="Buscando destinos…"
        noOptionsText={loadFailed ? "Falha na consulta" : "Nenhum destino encontrado"}
        options={result?.options ?? []}
        value={selected}
        filterOptions={(options) => options}
        getOptionLabel={(option) =>
          option.name ? `${option.name} (#${option.id})` : `#${option.id}`
        }
        getOptionKey={(option) => option.id}
        isOptionEqualToValue={(option, value) => option.id === value.id}
        onChange={(_, option) => {
          setSearch("");
          onSelect(option?.id);
        }}
        onInputChange={(_, value, reason) => {
          if (reason === "input" || reason === "clear") setSearch(value);
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            label={type === "wallet" ? "Carteira de destino" : "Usuário de destino"}
            error={!!error || loadFailed}
            helperText={error ?? hint}
          />
        )}
      />
      {loadFailed && (
        <Button size="small" disabled={disabled} onClick={() => setRetry((count) => count + 1)}>
          Buscar destinos novamente
        </Button>
      )}
    </div>
  );
}

export function HandoffDestinationControl({
  sourceUserId,
  operatorContext,
  value,
  disabled,
  error,
  onChange,
}: Props) {
  const destination = parseHandoffDraft(value);

  return (
    <div className="flex flex-col gap-3">
      <TextField
        select
        label="Destino do encaminhamento"
        size="small"
        value={destination?.type ?? "disabled"}
        disabled={disabled}
        slotProps={{
          select: {
            SelectDisplayProps: {
              "aria-label": "Destino do encaminhamento",
              "aria-labelledby": undefined,
            },
          },
        }}
        onChange={(event) => {
          const type = event.target.value;
          onChange(type === "disabled" ? null : JSON.stringify({ type }));
        }}
      >
        <MenuItem value="disabled">Desativado</MenuItem>
        <MenuItem value="supervision">Supervisão do setor do chat</MenuItem>
        <MenuItem value="wallet">Carteira compartilhada</MenuItem>
        <MenuItem value="user">Usuário específico</MenuItem>
      </TextField>
      {(destination?.type === "wallet" || destination?.type === "user") && (
        <NamedDestination
          key={destination.type}
          sourceUserId={sourceUserId}
          operatorContext={operatorContext}
          type={destination.type}
          selectedId={destination.type === "wallet" ? destination.walletId : destination.userId}
          disabled={disabled}
          error={error}
          onSelect={(id) =>
            onChange(
              JSON.stringify(
                destination.type === "wallet"
                  ? { type: "wallet", walletId: id }
                  : { type: "user", userId: id },
              ),
            )
          }
        />
      )}
    </div>
  );
}
