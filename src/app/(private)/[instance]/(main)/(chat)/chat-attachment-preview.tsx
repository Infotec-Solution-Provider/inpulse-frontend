import { lazy, Suspense, useContext, useEffect, useRef, useState } from "react";
import { Button, CircularProgress, Dialog, DialogActions, DialogTitle, TextField } from "@mui/material";
import { DefaultExtensionType, FileIcon, defaultStyles } from "react-file-icon";
import prettyBytes from "pretty-bytes";
import { ActionIcon } from "@/lib/ui-system/action-icons";
import { OperationalIconButton } from "@/lib/ui-system/actions";
import { UiIcon } from "@/lib/ui-system/icons";
import { ChatContext } from "./chat-context";
import "./attendance-composer.css";

const ChatImageEditor = lazy(() => import("./chat-image-editor"));
const EDITABLE_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

interface ChatAttachmentPreviewProps {
  file: File;
}

export default function ChatAttachmentPreview({ file }: ChatAttachmentPreviewProps) {
  const { dispatch, sendMessage, state, isSending, isReadOnlyMode, editingMessage } =
    useContext(ChatContext);
  const isDisabled = isSending || isReadOnlyMode;
  const canEdit = !editingMessage && EDITABLE_IMAGE_TYPES.has(file.type);
  const captionRef = useRef<HTMLTextAreaElement | null>(null);
  const [source, setSource] = useState<{ file: File; url: string }>();
  const [editingFile, setEditingFile] = useState<File | null>(null);
  const sourceUrl = source?.file === file ? source.url : undefined;
  const isEditing = canEdit && !isDisabled && editingFile === file;
  const canSend = !isDisabled && !isEditing;

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSource({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (editingFile && !isEditing) setEditingFile(null);

  const handleClose = () => dispatch({ type: "remove-file" });
  const handleCloseEditor = () => setEditingFile(null);
  const handleApplyEdit = (editedFile: File) => {
    if (!isEditing) return;
    dispatch({ type: "replace-file", originalFile: file, file: editedFile });
    handleCloseEditor();
  };
  const handleSend = () => {
    if (canSend) void sendMessage();
  };
  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    dispatch({ type: "change-text", text: e.target.value });
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target !== captionRef.current || e.isComposing || e.key !== "Enter" ||
        e.shiftKey || e.altKey || e.ctrlKey || e.metaKey ||
        window.matchMedia("(pointer: coarse)").matches
      ) return;

      e.preventDefault();
      if (canSend) void sendMessage();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [sendMessage, canSend]);

  const ext = file.name.split(".").reverse()[0];
  return (
    <section className="ip-attendance-attachment" aria-label="Prévia do anexo">
      <header className="ip-attachment-header">
        <div className="ip-attachment-identity">
          <strong title={file.name}>{file.name}</strong>
          <span>{prettyBytes(file.size)} · Prévia do anexo</span>
        </div>
        {canEdit && (
          <Button
            size="small"
            aria-haspopup="dialog"
            disabled={isDisabled}
            onClick={() => setEditingFile(file)}
            className="ip-action-secondary"
            data-action-tone="edit"
            startIcon={<ActionIcon name="note-pencil" />}
            sx={{ flexShrink: 0, whiteSpace: "nowrap" }}
          >
            Editar imagem
          </Button>
        )}
          <OperationalIconButton label="Remover anexo" onClick={handleClose}>
            <UiIcon name="close" scale="toolbar" />
        </OperationalIconButton>
      </header>
      <div className="ip-attachment-preview">
        {file.type.includes("image") ? (
          <img src={sourceUrl} alt={file.name} />
        ) : file.type.includes("video") ? (
          <video key={sourceUrl} controls playsInline aria-label={file.name}>
            <source src={sourceUrl} type={file.type} />
          </video>
        ) : file.type.includes("audio") ? (
          <audio key={sourceUrl} controls aria-label={file.name}>
            <source src={sourceUrl} type={file.type} />
          </audio>
        ) : (
          <div className="ip-attachment-document">
            <div className="ip-attachment-file-icon" aria-hidden="true">
              <FileIcon {...(defaultStyles[ext as DefaultExtensionType] || {})} radius={1.25} />
            </div>
            <p>Prévia indisponível · {ext.toLocaleUpperCase()}</p>
          </div>
        )}
      </div>
      <div className="ip-attachment-footer">
        <TextField
          className="ip-attachment-caption"
          placeholder="Adicione uma legenda"
          inputProps={{ "aria-label": "Legenda do anexo", enterKeyHint: "enter" }}
          inputRef={captionRef}
          fullWidth
          multiline
          maxRows={3}
          size="small"
          onChange={handleTextChange}
          value={state.text}
          disabled={isReadOnlyMode}
        />
        <div className="ip-attachment-actions">
          <Button variant="outlined" onClick={handleClose}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            className="ip-action-solid"
            data-action-tone="success"
            disableElevation
            onClick={handleSend}
            disabled={!canSend}
            aria-label={isSending ? "Registrando anexo" : "Enviar anexo"}
            startIcon={
              isSending ? (
                <CircularProgress size={16} color="inherit" />
              ) : (
                  <ActionIcon name="paper-plane-tilt" />
              )
            }
          >
            {isSending ? "Registrando…" : "Enviar"}
          </Button>
        </div>
      </div>
      {isSending && (
        <p className="ip-composer-help" role="status">
          Registrando anexo…
        </p>
      )}
      {isEditing && (
        <Suspense
          fallback={
            <Dialog open onClose={handleCloseEditor} aria-label="Abrindo editor de imagem">
              <DialogTitle role="status">Abrindo editor de imagem…</DialogTitle>
              <DialogActions>
                <Button onClick={handleCloseEditor}>Cancelar</Button>
              </DialogActions>
            </Dialog>
          }
        >
          <ChatImageEditor file={file} onClose={handleCloseEditor} onApply={handleApplyEdit} />
        </Suspense>
      )}
    </section>
  );
}
