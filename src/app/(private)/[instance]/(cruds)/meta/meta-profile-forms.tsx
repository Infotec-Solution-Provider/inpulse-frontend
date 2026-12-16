"use client";

import {
  Alert,
  Avatar,
  Box,
  Button,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { type FormEvent, useEffect, useId, useState } from "react";
import {
  metaManagementService,
  type MetaProfile,
  type MetaProfilePatch,
} from "@/lib/services/meta-management.service";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { profileVertical, profileVerticals } from "./meta-display";
import { useMetaMutation } from "./meta-query";

interface EditorProps {
  clientId: number;
  target: string;
  token: string;
  onClose: () => void;
  onSuccess: (profile: MetaProfile) => void;
}

const textFields = [
  { key: "about", label: "Sobre", limit: 139, rows: 1 },
  { key: "description", label: "Descrição", limit: 256, rows: 3 },
  { key: "email", label: "E-mail", limit: 128, rows: 1 },
  { key: "address", label: "Endereço", limit: 256, rows: 1 },
] as const;

function isWebsite(value: string) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !/\s/.test(value) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function ProfileForm({ initialProfile, clientId, target, token, onClose, onSuccess }:
  EditorProps & { initialProfile: MetaProfile }) {
  const [draft, setDraft] = useState(initialProfile);
  const [websites, setWebsites] = useState([initialProfile.websites[0] || "", initialProfile.websites[1] || ""]);
  const { saving, error, setError, run } = useMetaMutation();
  const patch: MetaProfilePatch = {};
  for (const { key } of textFields) {
    const value = draft[key]?.trim() || null;
    if (value !== (initialProfile[key]?.trim() || null)) patch[key] = value;
  }
  if (draft.vertical && draft.vertical !== initialProfile.vertical) patch.vertical = draft.vertical;
  const cleanedWebsites = websites.map((value) => value.trim()).filter(Boolean);
  if (JSON.stringify(cleanedWebsites) !== JSON.stringify(initialProfile.websites)) patch.websites = cleanedWebsites;
  const hasChanges = Object.keys(patch).length > 0;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hasChanges) return;
    const tooLong = textFields.find(({ key, limit }) => [...(patch[key] ?? "")].length > limit);
    if (tooLong) {
      setError(`Use até ${tooLong.limit} caracteres no campo ${tooLong.label}.`);
      return;
    }
    if (patch.websites?.some((value) => !isWebsite(value))) {
      setError("Informe os sites com endereços completos, começando com https:// ou http://.");
      return;
    }
    if (patch.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(patch.email)) {
      setError("Informe um e-mail válido.");
      return;
    }
    void run((signal) => metaManagementService.updateProfile(clientId, patch, token, signal), onSuccess);
  }

  return (
    <CrmDialog open fullWidth maxWidth="sm" aria-labelledby="meta-profile-title" onClose={saving ? undefined : onClose}>
      <Box component="form" onSubmit={submit}>
        <DialogTitle id="meta-profile-title">Editar perfil comercial</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">Número selecionado: {target}</Typography>
            {error && <Alert severity="error">{error}</Alert>}
            {textFields.map(({ key, label, limit, rows }) => (
              <TextField
                key={key}
                label={label}
                value={draft[key] ?? ""}
                disabled={saving}
                multiline={rows > 1}
                minRows={rows > 1 ? rows : undefined}
                helperText={`Até ${limit} caracteres`}
                slotProps={{ htmlInput: { maxLength: limit * 2, inputMode: key === "email" ? "email" : undefined } }}
                onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
              />
            ))}
            {websites.map((website, index) => (
              <TextField
                key={index}
                label={index === 0 ? "Site principal" : "Site adicional"}
                placeholder="https://"
                value={website}
                disabled={saving}
                slotProps={{ htmlInput: { maxLength: 256, inputMode: "url" } }}
                onChange={(event) => setWebsites((current) => current.map((value, position) => (
                  index === position ? event.target.value : value
                )))}
              />
            ))}
            <TextField
              select
              label="Ramo de atividade"
              value={draft.vertical || "unset"}
              disabled={saving}
              onChange={(event) => setDraft({ ...draft, vertical: event.target.value })}
            >
              <MenuItem value="unset" disabled>Selecione</MenuItem>
              {initialProfile.vertical && !profileVerticals[initialProfile.vertical] && (
                <MenuItem value={initialProfile.vertical}>{profileVertical(initialProfile.vertical)}</MenuItem>
              )}
              {Object.entries(profileVerticals).map(([value, label]) => (
                <MenuItem key={value} value={value}>{label}</MenuItem>
              ))}
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={!hasChanges || saving} disableElevation>
            {saving ? "Salvando…" : "Salvar perfil"}
          </Button>
        </DialogActions>
      </Box>
    </CrmDialog>
  );
}

const photoSizeLimit = 5 * 1024 * 1024;
const photoMimeTypes = ["image/jpeg", "image/png"];

export function PhotoForm({ clientId, target, token, onClose, onSuccess }: EditorProps) {
  const inputId = useId();
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string>();
  const { saving, error, setError, run } = useMetaMutation();
  useEffect(() => {
    if (!photo) {
      setPreview(undefined);
      return;
    }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  function selectPhoto(file?: File) {
    setPhoto(null);
    setError("");
    if (!file) return;
    if (!photoMimeTypes.includes(file.type) || file.size === 0 || file.size > photoSizeLimit) {
      setError("Selecione uma imagem JPEG ou PNG de até 5 MB.");
      return;
    }
    setPhoto(file);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!photo) return;
    void run((signal) => metaManagementService.updatePhoto(clientId, photo, token, signal), onSuccess);
  }

  return (
    <CrmDialog open fullWidth maxWidth="xs" aria-labelledby="meta-photo-title" onClose={saving ? undefined : onClose}>
      <Box component="form" onSubmit={submit}>
        <DialogTitle id="meta-photo-title">Alterar foto do perfil</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">Número selecionado: {target}</Typography>
            {error && <Alert severity="error">{error}</Alert>}
            <Box>
              <Typography component="label" htmlFor={inputId} variant="subtitle2">Foto em JPEG ou PNG, até 5 MB</Typography>
              <Box
                component="input"
                id={inputId}
                type="file"
                accept={photoMimeTypes.join(",")}
                disabled={saving}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) => selectPhoto(event.target.files?.[0])}
                sx={{
                  display: "block",
                  mt: 1,
                  width: "100%",
                  "&::file-selector-button": { mr: 1, cursor: "pointer" },
                }}
              />
            </Box>
            {preview && <Avatar src={preview} alt="Prévia da nova foto" sx={{ width: 100, height: 100 }} />}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={!photo || saving} disableElevation>
            {saving ? "Enviando…" : "Salvar foto"}
          </Button>
        </DialogActions>
      </Box>
    </CrmDialog>
  );
}
