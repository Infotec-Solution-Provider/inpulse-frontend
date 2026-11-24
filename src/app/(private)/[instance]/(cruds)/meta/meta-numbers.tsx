"use client";

import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useCallback, useState } from "react";
import {
  metaManagementService,
  type MetaNumber,
  type MetaProfile,
} from "@/lib/services/meta-management.service";
import { numberStatus, profileVertical, qualityRating } from "./meta-display";
import { useMetaQuery } from "./meta-query";
import { PhotoForm, ProfileForm } from "./meta-profile-forms";

export function MetaNumbers({ accountId, token }: { accountId: string; token: string }) {
  const [selected, setSelected] = useState<number | null>(null);
  const load = useCallback(
    (signal: AbortSignal) => metaManagementService.listNumbers(accountId, signal),
    [accountId],
  );
  const { state, reload } = useMetaQuery(load);
  if (state.phase === "loading") return <LinearProgress aria-label="Carregando números" />;
  if (state.phase === "failed") {
    return (
      <Alert severity="error" action={<Button color="inherit" onClick={reload}>Tentar novamente</Button>}>
        {state.message}
      </Alert>
    );
  }
  if (!state.data.length) return <Alert severity="info">Nenhum número vinculado a esta conta.</Alert>;

  const number = state.data.find((item) => item.clientId === selected) ?? state.data[0];
  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: "column", sm: "row" }} gap={1}>
        <TextField
          select
          label="Número"
          size="small"
          value={number.clientId}
          onChange={(event) => setSelected(Number(event.target.value))}
          sx={{ width: { xs: "100%", sm: "min(100%, 360px)" } }}
        >
          {state.data.map((item) => (
            <MenuItem key={item.clientId} value={item.clientId}>
              {item.phone ? `${item.name} · ${item.phone}` : item.name}
            </MenuItem>
          ))}
        </TextField>
        <Button onClick={reload} variant="outlined">Atualizar</Button>
      </Stack>
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={1}>
          <Box>
            <Typography variant="subtitle1" component="h2">{number.verifiedName || number.name}</Typography>
            <Typography variant="body2" color="text.secondary">{number.phone || "Número não informado"}</Typography>
          </Box>
          <Stack direction="row" gap={1} sx={{ flexWrap: "wrap" }}>
            <Chip size="small" label={`Status: ${numberStatus(number.status)}`} variant="outlined" />
            <Chip
              size="small"
              label={`Qualidade: ${qualityRating(number.qualityRating)}`}
              color={number.qualityRating === "GREEN" ? "success" :
                number.qualityRating === "YELLOW" ? "warning" :
                  number.qualityRating === "RED" ? "error" : "default"}
              variant="outlined"
            />
          </Stack>
        </Stack>
      </Paper>
      <NumberProfile key={number.clientId} number={number} token={token} />
    </Stack>
  );
}

function NumberProfile({ number, token }: { number: MetaNumber; token: string }) {
  const load = useCallback(
    (signal: AbortSignal) => metaManagementService.getProfile(number.clientId, signal),
    [number.clientId],
  );
  const { state, reload } = useMetaQuery(load);
  if (state.phase === "loading") return <LinearProgress aria-label="Carregando perfil comercial" />;
  if (state.phase === "failed") {
    return (
      <Alert severity="error" action={<Button color="inherit" onClick={reload}>Tentar novamente</Button>}>
        {state.message}
      </Alert>
    );
  }
  return <ProfileDetail initialProfile={state.data} number={number} token={token} />;
}

function ProfileDetail({ initialProfile, number, token }: {
  initialProfile: MetaProfile;
  number: MetaNumber;
  token: string;
}) {
  const [profile, setProfile] = useState(initialProfile);
  const [editor, setEditor] = useState<"profile" | "photo" | null>(null);
  const [notice, setNotice] = useState("");
  const target = number.phone ?? number.name;
  const complete = (updated: MetaProfile) => {
    setProfile(updated);
    setNotice(editor === "photo" ? "Foto do perfil atualizada." : "Perfil comercial atualizado.");
    setEditor(null);
  };
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack spacing={2}>
        {notice && <Alert severity="success" role="status" onClose={() => setNotice("")}>{notice}</Alert>}
        <Stack direction={{ xs: "column", sm: "row" }} alignItems={{ sm: "center" }} gap={2}>
          <Avatar
            src={profile.photoUrl?.startsWith("https://") ? profile.photoUrl : undefined}
            alt={`Foto do perfil de ${target}`}
            sx={{ width: 64, height: 64 }}
          >
            {(number.verifiedName || number.name).slice(0, 1)}
          </Avatar>
          <Typography variant="subtitle1" component="h2" sx={{ flexGrow: 1 }}>Perfil comercial</Typography>
          <Stack direction={{ xs: "column", md: "row" }} gap={1}>
            <Button onClick={() => setEditor("photo")} variant="outlined">Alterar foto</Button>
            <Button onClick={() => setEditor("profile")} variant="outlined">Editar perfil</Button>
          </Stack>
        </Stack>
        <Box component="dl" sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: 2, m: 0 }}>
          <ProfileItem label="Sobre" value={profile.about} />
          <ProfileItem label="Descrição" value={profile.description} />
          <ProfileItem label="E-mail" value={profile.email} />
          <ProfileItem label="Endereço" value={profile.address} />
          <ProfileItem label="Sites" value={profile.websites.join("\n")} />
          <ProfileItem label="Ramo de atividade" value={profile.vertical ? profileVertical(profile.vertical) : null} />
        </Box>
      </Stack>
      {editor === "profile" && (
        <ProfileForm
          initialProfile={profile}
          clientId={number.clientId}
          target={target}
          token={token}
          onClose={() => setEditor(null)}
          onSuccess={complete}
        />
      )}
      {editor === "photo" && (
        <PhotoForm
          clientId={number.clientId}
          target={target}
          token={token}
          onClose={() => setEditor(null)}
          onSuccess={complete}
        />
      )}
    </Paper>
  );
}

function ProfileItem({ label, value }: { label: string; value: string | null }) {
  return (
    <Box>
      <Typography component="dt" variant="body2" color="text.secondary">{label}</Typography>
      <Typography component="dd" variant="body2" sx={{ m: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
        {value || "Não informado"}
      </Typography>
    </Box>
  );
}
