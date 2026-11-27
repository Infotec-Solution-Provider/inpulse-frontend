import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogTitle,
  IconButton,
  Popover,
  Tooltip,
  useTheme,
} from "@mui/material";
import EmojiPicker, { EmojiStyle, Theme } from "emoji-picker-react";
import { Check, Crop, Pencil, Smile, Undo2, X } from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import {
  exportEditedImage,
  getCropArea,
  renderImage,
  type CropArea,
  type ImageEdit,
  type Point,
  type Stroke,
} from "./image-editor-canvas";
import styles from "./chat-image-editor.module.css";

interface ChatImageEditorProps {
  file: File;
  onClose: () => void;
  onApply: (file: File) => void;
}

const tools = [
  { id: "draw", label: "Desenhar", icon: Pencil },
  { id: "emoji", label: "Emoji", icon: Smile },
  { id: "crop", label: "Recortar", icon: Crop },
] as const;

const brushColors = [
  { label: "Vermelho", value: "#e03131" },
  { label: "Amarelo", value: "#ffcc33" },
  { label: "Verde", value: "#12a875" },
  { label: "Azul", value: "#3489f0" },
  { label: "Preto", value: "#172033" },
  { label: "Branco", value: "#ffffff" },
];

const toolButtonStyle = {
  minWidth: 44,
  minHeight: 40,
  gap: 0.75,
  px: 1,
  borderRadius: "8px",
  color: "#f1f4fa",
  fontSize: 12,
  "&[aria-pressed=true]": {
    bgcolor: "var(--editor-accent)",
    color: "var(--editor-on-accent)",
  },
  "&:hover": { bgcolor: "rgb(255 255 255 / 12%)", color: "#fff" },
  "&[aria-pressed=true]:hover": {
    bgcolor: "var(--editor-accent)",
    color: "var(--editor-on-accent)",
  },
  "&.Mui-disabled": { color: "rgb(241 244 250 / 44%)" },
  "&.Mui-focusVisible": { outline: "2px solid #f1f4fa", outlineOffset: "-3px" },
} as const;

type Tool = (typeof tools)[number]["id"];
type Gesture = { pointerId: number } & (
  | { tool: "draw"; stroke: Stroke }
  | { tool: "crop"; start: Point }
);

const instructions = {
  draw: "Arraste para desenhar na imagem.",
  emoji: "Clique ou toque na imagem para posicionar o emoji.",
  crop: "Arraste para selecionar a área que deseja manter.",
};

function getPointerPoint(event: PointerEvent<HTMLCanvasElement>, area: CropArea) {
  const bounds = event.currentTarget.getBoundingClientRect();
  const x = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
  const y = Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height));
  return { x: area.x + x * area.width, y: area.y + y * area.height };
}

export default function ChatImageEditor({ file, onClose, onApply }: ChatImageEditorProps) {
  const titleId = useId();
  const instructionsId = useId();
  const theme = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const emojiTrigger = useRef<HTMLButtonElement>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const sessionRef = useRef<HTMLImageElement | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [edits, setEdits] = useState<ImageEdit[]>([]);
  const [stroke, setStroke] = useState<Stroke | null>(null);
  const [selection, setSelection] = useState<CropArea | null>(null);
  const [tool, setTool] = useState<Tool>("draw");
  const [color, setColor] = useState("#e03131");
  const [brushSize, setBrushSize] = useState(5);
  const [emoji, setEmoji] = useState<string | null>(null);
  const [emojiAnchor, setEmojiAnchor] = useState<HTMLButtonElement | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [saving, setSaving] = useState(false);

  const lastCrop = edits.findLast((edit) => edit.kind === "crop");
  const area = useMemo(
    () =>
      lastCrop?.area ??
      (image && {
        x: 0,
        y: 0,
        width: image.naturalWidth,
        height: image.naturalHeight,
      }),
    [lastCrop, image],
  );
  const pendingCrop =
    area && selection && (selection.width < area.width || selection.height < area.height)
      ? selection
      : null;
  const previewScale = area ? Math.min(1, 1200 / Math.max(area.width, area.height)) : 1;
  const hasImage = Boolean(area) && !loadError;
  const canEdit = hasImage && !saving;

  useEffect(() => {
    const source = new Image();
    const url = URL.createObjectURL(file);
    sessionRef.current = source;
    source.src = url;
    void source
      .decode()
      .then(() => {
        if (sessionRef.current === source) setImage(source);
      })
      .catch(() => {
        if (sessionRef.current === source) setLoadError(true);
      });
    return () => {
      sessionRef.current = null;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image || !area) return;
    try {
      renderImage(canvas, image, area, stroke ? [...edits, stroke] : edits, pendingCrop);
    } catch {
      setLoadError(true);
    }
  }, [image, area, edits, stroke, pendingCrop]);

  const close = () => {
    sessionRef.current = null;
    onClose();
  };

  const openEmojiPicker = (trigger: HTMLButtonElement) => {
    emojiTrigger.current = trigger;
    setEmojiAnchor(trigger);
  };

  const changeTool = (nextTool: Tool, button: HTMLButtonElement) => {
    if (tool !== nextTool) {
      gestureRef.current = null;
      setStroke(null);
      setSelection(null);
      setTool(nextTool);
    }
    if (nextTool === "emoji") openEmojiPicker(button);
  };

  const startGesture = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!area || !canEdit || event.button !== 0 || gestureRef.current) return;
    const point = getPointerPoint(event, area);
    const scale = area.width / event.currentTarget.getBoundingClientRect().width;
    if (tool === "emoji") {
      if (emoji)
        setEdits((current) => [
          ...current,
          { kind: "emoji", position: point, emoji, size: 44 * scale },
        ]);
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    if (tool === "draw") {
      const nextStroke: Stroke = {
        kind: "stroke",
        points: [point],
        color,
        width: brushSize * scale,
      };
      gestureRef.current = { tool, pointerId: event.pointerId, stroke: nextStroke };
      setStroke(nextStroke);
    } else {
      gestureRef.current = { tool, pointerId: event.pointerId, start: point };
      setSelection(null);
    }
  };

  const moveGesture = (event: PointerEvent<HTMLCanvasElement>) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId || !area) return;
    const point = getPointerPoint(event, area);
    if (gesture.tool === "draw") {
      gesture.stroke = { ...gesture.stroke, points: [...gesture.stroke.points, point] };
      setStroke(gesture.stroke);
    } else {
      setSelection(getCropArea(gesture.start, point));
    }
  };

  const finishGesture = (event: PointerEvent<HTMLCanvasElement>) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId || !area) return;
    const point = getPointerPoint(event, area);
    if (gesture.tool === "draw") {
      const last = gesture.stroke.points.at(-1);
      const finished =
        last?.x === point.x && last.y === point.y
          ? gesture.stroke
          : { ...gesture.stroke, points: [...gesture.stroke.points, point] };
      setEdits((current) => [...current, finished]);
      setStroke(null);
    } else {
      setSelection(getCropArea(gesture.start, point));
    }
    gestureRef.current = null;
  };

  const cancelGesture = (event: PointerEvent<HTMLCanvasElement>) => {
    if (gestureRef.current?.pointerId !== event.pointerId) return;
    gestureRef.current = null;
    setStroke(null);
    setSelection(null);
  };

  const undo = () => {
    if (gestureRef.current) return;
    if (pendingCrop) setSelection(null);
    else setEdits((current) => current.slice(0, -1));
  };

  const applyCrop = () => {
    if (!pendingCrop || gestureRef.current) return;
    setEdits((current) => [...current, { kind: "crop", area: pendingCrop }]);
    setSelection(null);
  };

  const save = async () => {
    if (!image || !area || !canEdit || gestureRef.current) return;
    setSaving(true);
    setSaveError(false);

    try {
      const editedFile = await exportEditedImage(file, image, pendingCrop ?? area, edits);
      if (sessionRef.current === image) onApply(editedFile);
    } catch {
      if (sessionRef.current === image) setSaveError(true);
    } finally {
      if (sessionRef.current === image) setSaving(false);
    }
  };

  return (
    <Dialog
      open
      maxWidth={false}
      aria-labelledby={titleId}
      onClose={(_, reason) => {
        if (reason === "escapeKeyDown") close();
      }}
      slotProps={{
        paper: {
          sx: {
            "--editor-surface": theme.palette.background.paper,
            "--editor-stage":
              theme.palette.mode === "dark"
                ? theme.palette.background.default
                : theme.palette.text.primary,
            "--editor-text": theme.palette.text.primary,
            "--editor-muted": theme.palette.text.secondary,
            "--editor-border": theme.palette.divider,
            "--editor-hover": theme.palette.action.hover,
            "--editor-checker": "color-mix(in srgb, var(--editor-text) 12%, transparent)",
            "--editor-accent": theme.palette.primary.main,
            "--editor-on-accent": theme.palette.primary.contrastText,
            width: { xs: "100%", sm: "calc(100% - 48px)" },
            height: { xs: "100dvh", sm: "min(792px, calc(100dvh - 48px))" },
            maxWidth: 1040,
            maxHeight: { xs: "100dvh", sm: "calc(100dvh - 48px)" },
            m: { xs: 0, sm: 3 },
            borderWidth: { xs: 0, sm: 1 },
            borderRadius: { xs: 0 },
            "@media (orientation: landscape) and (max-height: 540px)": {
              m: 0,
              width: "100%",
              height: "100dvh",
              maxHeight: "100dvh",
              borderRadius: 0,
            },
          },
        },
      }}
    >
      <header className={styles.header}>
        <div className={styles.identity}>
          <DialogTitle id={titleId} sx={{ p: 0, fontSize: 16, fontWeight: 650, lineHeight: 1.4 }}>
            Editar imagem
          </DialogTitle>
          <div className={styles.filename} title={file.name}>
            {file.name}
          </div>
        </div>
        {area && (
          <span className={styles.dimensions}>
            {area.width} × {area.height} px
          </span>
        )}
        <Tooltip title="Cancelar">
          <IconButton aria-label="Cancelar" onClick={close} sx={{ minWidth: 44, minHeight: 44 }}>
            <X size={20} aria-hidden="true" />
          </IconButton>
        </Tooltip>
      </header>

      <div className={styles.workspace}>
        <div className={styles.rail}>
          <div className={styles.tools} role="group" aria-label="Ferramentas de edição">
            {tools.map(({ id, label, icon: Icon }) => (
              <Button
                key={id}
                aria-label={label}
                aria-pressed={tool === id}
                aria-haspopup={id === "emoji" ? "dialog" : undefined}
                aria-expanded={id === "emoji" ? Boolean(emojiAnchor) : undefined}
                disabled={!canEdit}
                sx={toolButtonStyle}
                onClick={(event) => changeTool(id, event.currentTarget)}
              >
                <Icon size={18} aria-hidden="true" />
                <span className={styles.toolLabel}>{label}</span>
              </Button>
            ))}
            <div className={styles.undo}>
              <Tooltip title="Desfazer">
                <span>
                  <IconButton
                    aria-label="Desfazer"
                    onClick={undo}
                    disabled={!canEdit || (!edits.length && !pendingCrop)}
                    sx={toolButtonStyle}
                  >
                    <Undo2 size={20} aria-hidden="true" />
                  </IconButton>
                </span>
              </Tooltip>
            </div>
          </div>
        </div>

        <div className={styles.stage}>
          <div className={styles.imageViewport}>
            {loadError ? (
              <Alert severity="error">
                O navegador não conseguiu abrir esta imagem para edição.
              </Alert>
            ) : area ? (
              <canvas
                className={styles.image}
                aria-label="Imagem em edição"
                aria-describedby={instructionsId}
                aria-busy={saving}
                ref={canvasRef}
                width={Math.max(1, Math.round(area.width * previewScale))}
                height={Math.max(1, Math.round(area.height * previewScale))}
                onPointerDown={startGesture}
                onPointerMove={moveGesture}
                onPointerUp={finishGesture}
                onPointerCancel={cancelGesture}
                onLostPointerCapture={cancelGesture}
                style={{ "--editor-image-ratio": area.width / area.height } as CSSProperties}
              />
            ) : (
              <div className={styles.status} role="status">
                <CircularProgress size={16} color="inherit" />
                Carregando imagem…
              </div>
            )}
          </div>
        </div>
      </div>

      {hasImage && (
        <div className={styles.options}>
          {tool === "draw" && (
            <>
              <div className={styles.brushControl} role="group" aria-label="Cores do pincel">
                <span className={styles.controlLabel} aria-hidden="true">
                  Cor
                </span>
                <div className={styles.swatches}>
                  {brushColors.map(({ label, value }) => (
                    <button
                      key={value}
                      type="button"
                      className={styles.swatch}
                      aria-label={label}
                      aria-pressed={color === value}
                      title={label}
                      disabled={!canEdit}
                      style={{ "--editor-swatch": value } as CSSProperties}
                      onClick={() => setColor(value)}
                    />
                  ))}
                  <div
                    className={styles.customColor}
                    title="Cor personalizada"
                    data-active={!brushColors.some(({ value }) => color === value)}
                    style={{ "--editor-swatch": color } as CSSProperties}
                  >
                    <input
                      type="color"
                      aria-label="Cor do pincel"
                      value={color}
                      disabled={!canEdit}
                      onChange={(event) => setColor(event.target.value)}
                    />
                  </div>
                </div>
              </div>

              <label className={styles.brushControl}>
                <span className={styles.controlLabel}>Espessura</span>
                <span className={styles.sizeDot} aria-hidden="true" />
                <input
                  className={styles.brushSize}
                  type="range"
                  min={1}
                  max={30}
                  value={brushSize}
                  disabled={!canEdit}
                  onChange={(event) => setBrushSize(event.target.valueAsNumber)}
                />
                <span className={styles.sizeDot} aria-hidden="true" />
              </label>
            </>
          )}
          {tool === "emoji" && (
            <Button
              variant="outlined"
              size="small"
              disabled={!canEdit}
              aria-haspopup="dialog"
              onClick={(event) => openEmojiPicker(event.currentTarget)}
              startIcon={
                emoji ? <span className={styles.emojiStamp}>{emoji}</span> : <Smile size={17} />
              }
            >
              {emoji ? "Trocar emoji" : "Escolher emoji"}
            </Button>
          )}
          {tool === "crop" && (
            <Button
              variant="outlined"
              size="small"
              onClick={applyCrop}
              disabled={!canEdit || !pendingCrop}
            >
              Aplicar recorte
            </Button>
          )}
        </div>
      )}

      {saveError && (
        <Alert severity="error" className={styles.saveError}>
          Não foi possível salvar a edição. Tente novamente ou cancele para voltar ao anexo.
        </Alert>
      )}
      <footer className={styles.footer}>
        {hasImage && (
          <span id={instructionsId} className={styles.hint}>
            {tool === "emoji" && !emoji ? "Escolha um emoji para inserir." : instructions[tool]}
          </span>
        )}
        <Button
          variant="contained"
          disableElevation
          startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <Check size={17} />}
          onClick={() => void save()}
          disabled={!canEdit || (!edits.length && !pendingCrop)}
          sx={{ minHeight: 44, flexShrink: 0, marginInlineStart: "auto", px: 2 }}
        >
          {saving ? "Aplicando…" : "Aplicar edições"}
        </Button>
      </footer>

      <Popover
        open={Boolean(emojiAnchor)}
        disableRestoreFocus
        anchorEl={emojiAnchor}
        onClose={() => setEmojiAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        slotProps={{
          transition: {
            onExited: () => emojiTrigger.current?.focus({ preventScroll: true }),
          },
          paper: {
            role: "dialog",
            "aria-label": "Selecionar emoji",
            sx: { width: "min(320px, calc(100vw - 32px))" },
          },
        }}
      >
        <EmojiPicker
          width="100%"
          height="min(350px, 60dvh)"
          emojiStyle={EmojiStyle.NATIVE}
          theme={theme.palette.mode === "dark" ? Theme.DARK : Theme.LIGHT}
          searchPlaceholder="Buscar emoji"
          previewConfig={{ showPreview: false }}
          lazyLoadEmojis
          onEmojiClick={({ emoji: chosenEmoji }) => {
            setEmoji(chosenEmoji);
            setEmojiAnchor(null);
          }}
        />
      </Popover>
    </Dialog>
  );
}
