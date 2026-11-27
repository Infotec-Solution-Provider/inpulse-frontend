import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Popover,
  Stack,
  Typography,
  useTheme,
} from "@mui/material";
import EmojiPicker, { EmojiStyle, Theme } from "emoji-picker-react";
import { Crop, Pencil, Smile, Undo2 } from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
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

type Tool = (typeof tools)[number]["id"];
type Gesture = { pointerId: number } & (
  | { tool: "draw"; stroke: Stroke }
  | { tool: "crop"; start: Point }
);

const instructions = {
  draw: "Arraste sobre a imagem para desenhar.",
  emoji: "Toque na imagem para posicionar o emoji.",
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
  const canEdit = Boolean(area) && !loadError && !saving;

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

  const changeTool = (nextTool: Tool, button: HTMLButtonElement) => {
    if (tool !== nextTool) {
      gestureRef.current = null;
      setStroke(null);
      setSelection(null);
      setTool(nextTool);
    }
    if (nextTool === "emoji") setEmojiAnchor(button);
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
      fullWidth
      maxWidth="md"
      aria-labelledby={titleId}
      onClose={(_, reason) => {
        if (reason === "escapeKeyDown") close();
      }}
      slotProps={{
        paper: { sx: { mx: { xs: 1, sm: 4 }, width: { xs: "calc(100% - 16px)", sm: undefined } } },
      }}
    >
      <DialogTitle id={titleId} sx={{ px: { xs: 2, sm: 3 }, py: 1.5 }}>
        Editar imagem
      </DialogTitle>
      <DialogContent dividers sx={{ p: { xs: 1.5, sm: 2 } }}>
        <Stack
          direction="row"
          useFlexGap
          flexWrap="wrap"
          spacing={1}
          role="group"
          aria-label="Ferramentas de edição"
        >
          {tools.map(({ id, label, icon: Icon }) => (
            <Button
              key={id}
              size="small"
              variant={tool === id ? "contained" : "outlined"}
              disableElevation
              aria-pressed={tool === id}
              aria-haspopup={id === "emoji" ? "dialog" : undefined}
              disabled={!canEdit}
              startIcon={<Icon size={16} />}
              onClick={(event) => changeTool(id, event.currentTarget)}
            >
              {label}
            </Button>
          ))}
          <Button
            size="small"
            startIcon={<Undo2 size={16} />}
            onClick={undo}
            disabled={!canEdit || (!edits.length && !pendingCrop)}
          >
            Desfazer
          </Button>
        </Stack>

        {canEdit && (
          <Stack
            direction="row"
            useFlexGap
            flexWrap="wrap"
            spacing={1.5}
            alignItems="center"
            sx={{ my: 1, minHeight: 32 }}
          >
            {tool === "draw" ? (
              <>
                <Stack component="label" direction="row" alignItems="center" spacing={0.75}>
                  <Typography component="span" variant="body2">
                    Cor do pincel
                  </Typography>
                  <Box
                    component="input"
                    type="color"
                    value={color}
                    onChange={(event) => setColor(event.target.value)}
                    sx={{ width: 36, height: 32, cursor: "pointer" }}
                  />
                </Stack>
                <Stack component="label" direction="row" alignItems="center" spacing={0.75}>
                  <Typography component="span" variant="body2">
                    Espessura
                  </Typography>
                  <Box
                    component="input"
                    type="range"
                    min={1}
                    max={30}
                    value={brushSize}
                    onChange={(event) => setBrushSize(event.target.valueAsNumber)}
                    sx={{ width: 88, accentColor: "primary.main" }}
                  />
                </Stack>
              </>
            ) : null}
            {tool === "emoji" && emoji && (
              <Typography aria-label="Emoji selecionado">{emoji}</Typography>
            )}
            {tool === "crop" && (
              <Button size="small" onClick={applyCrop} disabled={!pendingCrop}>
                Aplicar recorte
              </Button>
            )}
          </Stack>
        )}

        {loadError ? (
          <Alert severity="error" sx={{ mt: 2 }}>
            O navegador não conseguiu abrir esta imagem para edição.
          </Alert>
        ) : area ? (
          <>
            <Typography id={instructionsId} variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              {tool === "emoji" && !emoji ? "Escolha um emoji para inserir." : instructions[tool]}
            </Typography>
            <Box
              sx={{
                display: "grid",
                placeItems: "center",
                bgcolor: "action.hover",
                borderRadius: 1,
                p: 1,
                overflow: "hidden",
              }}
            >
              <Box
                component="canvas"
                aria-label="Imagem em edição"
                aria-describedby={instructionsId}
                ref={canvasRef}
                width={Math.max(1, Math.round(area.width * previewScale))}
                height={Math.max(1, Math.round(area.height * previewScale))}
                onPointerDown={startGesture}
                onPointerMove={moveGesture}
                onPointerUp={finishGesture}
                onPointerCancel={cancelGesture}
                onLostPointerCapture={cancelGesture}
                sx={{
                  display: "block",
                  width: `min(100%, 680px, calc(clamp(9rem, 48dvh, 32rem) * ${area.width / area.height}))`,
                  height: "auto",
                  aspectRatio: `${area.width} / ${area.height}`,
                  bgcolor: "background.paper",
                  cursor: saving ? "progress" : "crosshair",
                  touchAction: "none",
                  userSelect: "none",
                }}
              />
            </Box>
          </>
        ) : (
          <Stack role="status" direction="row" spacing={1} alignItems="center" sx={{ mt: 2 }}>
            <CircularProgress size={16} />
            <Typography variant="body2">Carregando imagem…</Typography>
          </Stack>
        )}
        {saveError && (
          <Alert severity="error" sx={{ mt: 2 }}>
            Não foi possível salvar a edição. Tente novamente ou cancele para voltar ao anexo.
          </Alert>
        )}
        <Popover
          open={Boolean(emojiAnchor)}
          anchorEl={emojiAnchor}
          onClose={() => setEmojiAnchor(null)}
          anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
          slotProps={{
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
      </DialogContent>
      <DialogActions>
        <Button onClick={close}>Cancelar</Button>
        <Button
          variant="contained"
          disableElevation
          onClick={() => void save()}
          disabled={!canEdit || (!edits.length && !pendingCrop)}
        >
          {saving ? "Aplicando…" : "Aplicar edições"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
