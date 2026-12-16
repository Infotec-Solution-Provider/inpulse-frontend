import {
  Button,
  CircularProgress,
  IconButton,
  Menu,
  MenuItem,
  Tooltip,
  useTheme,
} from "@mui/material";
import { Download, ImageIcon, ImageOff, Maximize, Minus, Plus } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { OperationalIconButton } from "@/lib/ui-system/actions";
import { UiIcon } from "@/lib/ui-system/icons";
import styles from "./message-image-viewer.module.css";

interface MessageImageViewerProps {
  url: string;
  fileName: string;
  onClose: () => void;
}

interface View {
  zoom: number;
  x: number;
  y: number;
}

const FIT: View = { zoom: 100, x: 0, y: 0 };
const ZOOM_LEVELS = [50, 75, 100, 125, 150, 200, 300];
const MIN_ZOOM = 50;
const MAX_ZOOM = 300;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export default function MessageImageViewer({ url, fileName, onClose }: MessageImageViewerProps) {
  const theme = useTheme();
  const descriptionId = useId();
  const zoomMenuId = useId();
  const viewportRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const drag = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const [imageStatus, setImageStatus] = useState<"loading" | "ready" | "error">("loading");
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>();
  const [view, setView] = useState(FIT);
  const [dragging, setDragging] = useState(false);
  const [zoomAnchor, setZoomAnchor] = useState<HTMLElement | null>(null);
  const ready = imageStatus === "ready";
  const zoomPercent = Math.round(view.zoom);

  const updateView = useCallback((update: (previous: View) => View) => {
    const viewport = viewportRef.current;
    const image = imageRef.current;
    if (!viewport || !image) return;

    const viewportWidth = viewport.clientWidth;
    const viewportHeight = viewport.clientHeight;
    const imageWidth = image.offsetWidth;
    const imageHeight = image.offsetHeight;
    setView((previous) => {
      const next = update(previous);
      const limitX = Math.max(0, ((imageWidth * next.zoom) / 100 - viewportWidth) / 2);
      const limitY = Math.max(0, ((imageHeight * next.zoom) / 100 - viewportHeight) / 2);
      const x = clamp(next.x, -limitX, limitX);
      const y = clamp(next.y, -limitY, limitY);
      return next.zoom === previous.zoom && x === previous.x && y === previous.y
        ? previous
        : { zoom: next.zoom, x, y };
    });
  }, []);

  const zoomBy = useCallback(
    (delta: number, anchorX = 0, anchorY = 0) => {
      updateView((previous) => {
        const zoom = clamp(previous.zoom + delta, MIN_ZOOM, MAX_ZOOM);
        const ratio = zoom / previous.zoom;
        return {
          zoom,
          x: anchorX - (anchorX - previous.x) * ratio,
          y: anchorY - (anchorY - previous.y) * ratio,
        };
      });
    },
    [updateView],
  );

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!ready || !viewport) return;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey || !event.deltaY) return;
      event.preventDefault();
      const bounds = viewport.getBoundingClientRect();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? bounds.height : 1;
      zoomBy(
        (-event.deltaY * unit) / 5,
        event.clientX - bounds.left - bounds.width / 2,
        event.clientY - bounds.top - bounds.height / 2,
      );
    };
    const observer = new ResizeObserver(() => updateView((previous) => previous));
    observer.observe(viewport);
    viewport.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      observer.disconnect();
      viewport.removeEventListener("wheel", onWheel);
    };
  }, [ready, updateView, zoomBy]);

  const startPan = (event: PointerEvent<HTMLDivElement>) => {
    if (!ready || view.zoom <= FIT.zoom || !event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    setDragging(true);
  };

  const movePan = (event: PointerEvent<HTMLDivElement>) => {
    const previous = drag.current;
    if (previous?.pointerId !== event.pointerId) return;
    const dx = event.clientX - previous.x;
    const dy = event.clientY - previous.y;
    drag.current = { ...previous, x: event.clientX, y: event.clientY };
    updateView((current) => ({ ...current, x: current.x + dx, y: current.y + dy }));
  };

  const finishPan = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = null;
    setDragging(false);
  };

  const setZoomLevel = (zoom: number) => {
    setZoomAnchor(null);
    setView({ ...FIT, zoom });
  };

  const palette = {
    "--viewer-text": theme.palette.text.primary,
    "--viewer-muted": theme.palette.text.secondary,
    "--viewer-surface": theme.palette.background.paper,
    "--viewer-stage":
      theme.palette.mode === "dark" ? theme.palette.background.default : theme.palette.text.primary,
    "--viewer-accent": theme.palette.primary.main,
    "--viewer-border": theme.palette.divider,
  } as CSSProperties;
  const title = fileName || "Imagem";

  return (
    <section
      className={styles.panel}
      style={palette}
      role="dialog"
      aria-modal="true"
      aria-label="Visualizador de imagem"
      aria-describedby={descriptionId}
    >
      <header className={styles.header}>
        <div className={styles.fileIcon}>
          <UiIcon icon={ImageIcon} scale="toolbar" />
        </div>
        <div className={styles.fileDetails}>
          <h2 className={styles.fileName} id={descriptionId} title={title}>
            {title}
          </h2>
          {dimensions && (
            <p className={styles.dimensions}>
              {dimensions.width} × {dimensions.height} px
            </p>
          )}
        </div>
        <div className={styles.headerActions}>
          <Tooltip title="Baixar imagem">
            <IconButton
              component="a"
              href={url}
              download={fileName}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Baixar imagem"
              className="ip-icon-action"
            >
              <UiIcon icon={Download} scale="toolbar" />
            </IconButton>
          </Tooltip>
          <OperationalIconButton label="Fechar visualizador" autoFocus onClick={onClose}>
            <UiIcon name="close" scale="toolbar" />
          </OperationalIconButton>
        </div>
      </header>

      <div className={styles.stage}>
        <div
          ref={viewportRef}
          className={styles.viewport}
          role="group"
          aria-label="Prévia da imagem"
          aria-busy={imageStatus === "loading"}
          tabIndex={ready ? 0 : undefined}
          data-zoomed={ready && view.zoom > FIT.zoom}
          data-dragging={dragging}
          onPointerDown={startPan}
          onPointerMove={movePan}
          onPointerUp={finishPan}
          onPointerCancel={finishPan}
          onLostPointerCapture={finishPan}
          onKeyDown={(event) => {
            if (!ready || view.zoom <= FIT.zoom) return;
            const dx = event.key === "ArrowLeft" ? 40 : event.key === "ArrowRight" ? -40 : 0;
            const dy = event.key === "ArrowUp" ? 40 : event.key === "ArrowDown" ? -40 : 0;
            if (!dx && !dy) return;
            event.preventDefault();
            updateView((current) => ({ ...current, x: current.x + dx, y: current.y + dy }));
          }}
        >
          <img
            ref={imageRef}
            src={url}
            alt={title}
            draggable={false}
            className={styles.image}
            data-ready={ready}
            style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom / 100})` }}
            onLoad={(event) => {
              const image = event.currentTarget;
              setDimensions({ width: image.naturalWidth, height: image.naturalHeight });
              setImageStatus("ready");
            }}
            onError={() => setImageStatus("error")}
            onClick={(event) => {
              if (!ready || view.zoom > FIT.zoom) return;
              const bounds = viewportRef.current?.getBoundingClientRect();
              if (!bounds) return;
              zoomBy(
                150 - view.zoom,
                event.clientX - bounds.left - bounds.width / 2,
                event.clientY - bounds.top - bounds.height / 2,
              );
            }}
          />
          {imageStatus === "loading" && (
            <div className={styles.status} role="status">
              <CircularProgress size={20} color="inherit" />
              Carregando imagem…
            </div>
          )}
          {imageStatus === "error" && (
            <div className={styles.status} role="alert">
              <UiIcon icon={ImageOff} scale="empty" />
              Não foi possível abrir a imagem.
            </div>
          )}
        </div>
      </div>

      <footer className={styles.footer}>
        <div className={styles.toolbar} role="group" aria-label="Controles de zoom">
          <OperationalIconButton
            label="Diminuir zoom"
            onClick={() => zoomBy(-25)}
            disabled={!ready || view.zoom <= MIN_ZOOM}
          >
            <UiIcon icon={Minus} scale="toolbar" />
          </OperationalIconButton>
          <Button
            className={styles.zoomValue}
            aria-label={`Nível de zoom: ${zoomPercent}%`}
            aria-controls={zoomAnchor ? zoomMenuId : undefined}
            aria-haspopup="menu"
            aria-expanded={Boolean(zoomAnchor)}
            endIcon={<UiIcon name="chevronDown" scale="metadata" />}
            disabled={!ready}
            onClick={(event) => setZoomAnchor(event.currentTarget)}
          >
            {zoomPercent}%
          </Button>
          <OperationalIconButton
            label="Aumentar zoom"
            onClick={() => zoomBy(25)}
            disabled={!ready || view.zoom >= MAX_ZOOM}
          >
            <UiIcon icon={Plus} scale="toolbar" />
          </OperationalIconButton>
          <div className={styles.fitAction}>
            <OperationalIconButton
              label="Ajustar à janela"
              onClick={() => setZoomLevel(FIT.zoom)}
              disabled={!ready || view.zoom === FIT.zoom}
            >
              <UiIcon icon={Maximize} scale="toolbar" />
            </OperationalIconButton>
          </div>
        </div>
        <Menu
          anchorEl={zoomAnchor}
          open={Boolean(zoomAnchor)}
          onClose={() => setZoomAnchor(null)}
          anchorOrigin={{ vertical: "top", horizontal: "center" }}
          transformOrigin={{ vertical: "bottom", horizontal: "center" }}
          slotProps={{ list: { id: zoomMenuId, "aria-label": "Níveis de zoom" } }}
        >
          {ZOOM_LEVELS.map((zoom) => (
            <MenuItem key={zoom} selected={zoom === zoomPercent} onClick={() => setZoomLevel(zoom)}>
              {zoom}%
            </MenuItem>
          ))}
        </Menu>
      </footer>
    </section>
  );
}
