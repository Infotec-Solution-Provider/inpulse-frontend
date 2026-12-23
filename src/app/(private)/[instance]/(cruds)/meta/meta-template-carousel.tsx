"use client";

import Add from "@mui/icons-material/Add";
import ImageOutlined from "@mui/icons-material/ImageOutlined";
import UploadOutlined from "@mui/icons-material/UploadOutlined";
import VideocamOutlined from "@mui/icons-material/VideocamOutlined";
import { Alert, Box, Button, LinearProgress, MenuItem, Stack, Tab, Tabs, TextField, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { metaManagementService, type MetaCard, type MetaCardInput } from "@/lib/services/meta-management.service";
import WhatsAppMessageText from "@/lib/components/whatsapp-message-text";
import { useMetaMutation } from "./meta-query";
import { TemplateButtonEditor, TemplateButtonPreview } from "./meta-template-buttons";

export function blankCard(format: MetaCard["format"] = "IMAGE"): MetaCardInput {
  return { format, handle: "", body: "", buttons: [] };
}

function MediaPreview({ format, file }: { format: MetaCard["format"]; file?: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file) return;
    const local = URL.createObjectURL(file);
    setUrl(local);
    return () => URL.revokeObjectURL(local);
  }, [file]);
  const Icon = format === "IMAGE" ? ImageOutlined : VideocamOutlined;
  // A Meta approval handle is opaque. Only a locally selected File can supply a preview.
  if (file && url) return format === "IMAGE"
    ? <Box component="img" src={url} alt="Amostra do cartão" sx={{ width: "100%", maxHeight: 160, objectFit: "cover" }} />
    : <Box component="video" controls preload="metadata" src={url} sx={{ width: "100%", maxHeight: 160 }} />;
  return (
    <Stack alignItems="center" justifyContent="center" sx={{ py: 2, bgcolor: "action.hover", color: "text.secondary" }}>
      <Icon />
      <Typography variant="caption">{format === "IMAGE" ? "Imagem" : "Vídeo"}</Typography>
    </Stack>
  );
}

export function TemplateCarouselPreview({ cards, files }: {
  cards: MetaCard[];
  files?: Map<string, File>;
}) {
  return (
    <Stack direction="row" gap={1} aria-label="Cartões do carrossel" sx={{ overflowX: "auto", py: 1, scrollSnapType: "x mandatory" }}>
      {cards.map((card, index) => {
        const handle = "handle" in card && typeof card.handle === "string" ? card.handle : "";
        return (
          <Stack key={index} spacing={0.75} sx={{
            minWidth: 0, flex: "0 0 min(252px, 85%)", scrollSnapAlign: "start",
            border: 1, borderColor: "divider", borderRadius: 1, p: 1, bgcolor: "background.paper",
          }}>
            <Typography variant="caption" color="text.secondary">Cartão {index + 1}</Typography>
            <MediaPreview format={card.format} file={files?.get(handle)} />
            <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{card.body}</Typography>
            <TemplateButtonPreview buttons={card.buttons} useExamples={Boolean(files)} />
          </Stack>
        );
      })}
    </Stack>
  );
}

export function TemplateCarouselEditor({ cards, disabled, clientId, token, preview, onChange, onUploading }: {
  cards: MetaCardInput[];
  disabled: boolean;
  clientId: number;
  token: string;
  preview: string;
  onChange: (cards: MetaCardInput[]) => void;
  onUploading: (busy: boolean) => void;
}) {
  const [selected, setSelected] = useState(0);
  const [files, setFiles] = useState(new Map<string, File>());
  const { saving, run, error, setError } = useMetaMutation();
  const current = cards[selected];
  const image = current.format === "IMAGE";
  function update(changes: Partial<MetaCardInput>) {
    onChange(cards.map((card, i) => selected === i ? { ...card, ...changes } : card));
  }
  function upload(file: File) {
    if (saving || disabled) return;
    if (image ? !["image/jpeg", "image/png"].includes(file.type) : file.type !== "video/mp4") {
      setError(image ? "Envie uma imagem JPEG ou PNG." : "Envie um vídeo MP4.");
      return;
    }
    onUploading(true);
    void run((signal) => metaManagementService.uploadTemplateMedia(clientId, file, token, signal), (handle) => {
      update({ handle });
      setFiles(previous => new Map(previous).set(handle, file));
    }).finally(() => onUploading(false));
  }
  function add() {
    const card = blankCard(current.format);
    card.buttons = cards[0].buttons.map(button => ({ ...button }));
    onChange([...cards, card]);
    setSelected(cards.length);
    setError("");
  }
  function remove() {
    onChange(cards.filter((_, i) => i !== selected));
    setSelected(Math.max(0, selected - 1));
    setError("");
  }

  return (
    <Stack spacing={1.5}>
      <Stack direction="row" alignItems="center" flexWrap="wrap" justifyContent="space-between">
        <Typography variant="subtitle2">Carrossel · {cards.length}/10 cartões</Typography>
        <Button size="small" disabled={disabled} onClick={() => onChange([])}>Remover carrossel</Button>
      </Stack>
      <Typography variant="body2" color="text.secondary">
        Todos os cartões precisam do mesmo formato de mídia e da mesma sequência de botões. Se usar texto em um deles, preencha todos.
      </Typography>
      <TextField select size="small" label="Mídia de todos os cartões"
        value={current.format} disabled={disabled || cards.some(card => card.handle.trim())}
        helperText={cards.some(card => card.handle.trim()) ? "Limpe as referências de mídia para trocar o formato." : undefined}
        onChange={(event) => onChange(cards.map(card => ({ ...card, format: event.target.value as MetaCard["format"] })))}>
        <MenuItem value="IMAGE">Imagem</MenuItem>
        <MenuItem value="VIDEO">Vídeo</MenuItem>
      </TextField>
      <Tabs variant="scrollable" allowScrollButtonsMobile scrollButtons="auto" aria-label="Editar cartão"
        value={selected} onChange={(_, index) => { setSelected(index); setError(""); }}>
        {cards.map((_, i) => <Tab key={i} value={i} label={`Cartão ${i + 1}`} disabled={disabled} />)}
      </Tabs>
      <Stack spacing={1.5} sx={{ p: 1.5, border: 1, borderColor: "divider", borderRadius: 1 }}>
        <Typography variant="caption" color="text.secondary">
          Ao selecionar um arquivo, você envia uma amostra à Meta para aprovação. Se já enviou, cole a referência da Meta.
          A mídia de cada envio ao cliente será escolhida separadamente.
        </Typography>
        <Button variant="outlined" component="label" disabled={disabled} startIcon={<UploadOutlined />}>
          {image ? "Enviar imagem à Meta" : "Enviar vídeo à Meta"}
          <input hidden type="file" disabled={disabled} accept={image ? "image/jpeg,image/png" : "video/mp4"}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) upload(file);
            }} />
        </Button>
        {saving && <LinearProgress aria-label="Enviando amostra à Meta" />}
        {error && <Alert severity="error">{error}</Alert>}
        <TextField
          size="small" required label="Referência de aprovação da Meta" value={current.handle}
          disabled={disabled} slotProps={{ htmlInput: { maxLength: 4096 } }}
          helperText={files.get(current.handle)?.name}
          onChange={event => { setError(""); update({ handle: event.target.value }); }}
        />
        <TextField
          multiline minRows={2} size="small" label="Texto do cartão" value={current.body}
          disabled={disabled} helperText="Use texto fixo. As variáveis ficam na mensagem principal e nos links."
          onChange={event => update({ body: event.target.value })}
        />
        <TemplateButtonEditor card buttons={current.buttons} onChange={buttons => update({ buttons })} disabled={disabled} />
        <Stack direction="row" flexWrap="wrap" justifyContent="space-between">
          <Button disabled={disabled || cards.length <= 2} color="error" onClick={remove}>Remover cartão</Button>
          <Button disabled={disabled || cards.length >= 10} startIcon={<Add />} onClick={add}>Adicionar cartão</Button>
        </Stack>
      </Stack>
      <Box sx={{ p: 1.5, bgcolor: "action.hover", borderRadius: 1 }}>
        <Typography variant="subtitle2">Prévia</Typography>
        <WhatsAppMessageText text={preview} />
        <TemplateCarouselPreview cards={cards} files={files} />
      </Box>
    </Stack>
  );
}
