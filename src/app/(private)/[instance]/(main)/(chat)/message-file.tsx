import filesService from "@/lib/services/files.service";
import { hasViewedRecentFile, markRecentFileAsViewed } from "@/lib/utils/recent-files-cache";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import DownloadIcon from "@mui/icons-material/Download";
import { AppContext } from "../../app-context";
import { IconButton, Menu, MenuItem, Button, Tooltip } from "@mui/material";
import ZoomInIcon from "@mui/icons-material/ZoomIn";
import ZoomOutIcon from "@mui/icons-material/ZoomOut";
import CloseIcon from "@mui/icons-material/Close";
import AspectRatioIcon from "@mui/icons-material/AspectRatio";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import DescriptionIcon from "@mui/icons-material/Description";

interface MessageFileProps {
  fileName: string;
  fileType: string;
  fileSize: string;
  fileId: number;
  showMediaByDefault?: boolean;
}

const ZOOM_LEVELS = [50, 75, 100, 125, 150, 200, 300];

export default function MessageFile({
  fileName,
  fileType,
  fileSize,
  fileId,
  showMediaByDefault = true,
}: MessageFileProps) {
  const { closeModal, openModal } = useContext(AppContext);
  const [shouldRenderMedia, setShouldRenderMedia] = useState(
    showMediaByDefault || hasViewedRecentFile(fileId),
  );

  const showMedia = () => {
    setShouldRenderMedia(true);
    markRecentFileAsViewed(fileId);
  };

  useEffect(() => {
    setShouldRenderMedia(showMediaByDefault || hasViewedRecentFile(fileId));
  }, [showMediaByDefault, fileId]);

  const handleClickImage = () => {
    const url = filesService.getFileDownloadUrl(fileId);
    openModal(<ZoomableImageModal url={url} alt={fileName} onClose={closeModal} />);
  };

  function ZoomableImageModal({
    url,
    alt,
    onClose,
  }: {
    url: string;
    alt: string;
    onClose: () => void;
  }) {
    const [zoom, setZoom] = useState(1);
    const [position, setPosition] = useState({ x: 0, y: 0 });
    const lastPosition = useRef<{ x: number; y: number } | null>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    const MIN_ZOOM = 0.5;
    const MAX_ZOOM = 3;

    const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
    const open = Boolean(anchorEl);
    const zoomPercent = Math.round(zoom * 100);

    const onWheel = (e: React.WheelEvent) => {
      e.preventDefault();
      const delta = -e.deltaY / 500;
      setZoom((z) => {
        const newZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z + delta));
        if (newZoom !== z && containerRef.current) {
          const rect = containerRef.current.getBoundingClientRect();
          const offsetX = e.clientX - rect.left - rect.width / 2 - position.x;
          const offsetY = e.clientY - rect.top - rect.height / 2 - position.y;
          setPosition((pos) => ({
            x: pos.x - offsetX * (newZoom / z - 1),
            y: pos.y - offsetY * (newZoom / z - 1),
          }));
        }
        return newZoom;
      });
    };

    const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (zoom === 1 || !e.isPrimary || (e.target as Element).closest("button")) return;
      e.preventDefault();
      lastPosition.current = { x: e.clientX, y: e.clientY };
      e.currentTarget.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!lastPosition.current || !e.isPrimary) return;
      e.preventDefault();
      const dx = e.clientX - lastPosition.current.x;
      const dy = e.clientY - lastPosition.current.y;
      setPosition((pos) => ({ x: pos.x + dx, y: pos.y + dy }));
      lastPosition.current = { x: e.clientX, y: e.clientY };
    };

    const stopDrag = () => {
      lastPosition.current = null;
    };

    const resetZoom = () => {
      setZoom(1);
      setPosition({ x: 0, y: 0 });
    };

    const handleSelectZoom = (level: number) => {
      const newZoom = level / 100;
      setZoom(newZoom);
      setPosition({ x: 0, y: 0 });
      setAnchorEl(null);
    };

    const handleClickDropdown = (event: React.MouseEvent<HTMLButtonElement>) => {
      setAnchorEl(event.currentTarget);
    };

    const handleCloseDropdown = () => {
      setAnchorEl(null);
    };

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={alt}
        className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black bg-opacity-90 p-4 text-white"
        style={{ userSelect: "none" }}
      >
        <header className="mb-2 flex w-full max-w-[95vw] items-center justify-between">
          <Button
            variant="outlined"
            onClick={handleClickDropdown}
            sx={{ color: "white", borderColor: "white", minWidth: 70, fontWeight: "bold" }}
          >
            {zoomPercent}%
          </Button>
          <Menu
            anchorEl={anchorEl}
            open={open}
            onClose={handleCloseDropdown}
            PaperProps={{
              style: {
                backgroundColor: "#222",
                color: "white",
                minWidth: 80,
              },
            }}
          >
            {ZOOM_LEVELS.map((level) => (
              <MenuItem
                key={level}
                selected={level === zoomPercent}
                onClick={() => handleSelectZoom(level)}
                sx={{
                  "&.Mui-selected": { backgroundColor: "rgba(255,255,255,0.2)" },
                }}
              >
                {level}%
              </MenuItem>
            ))}
          </Menu>
          <IconButton aria-label="Fechar imagem" onClick={onClose} sx={{ color: "white" }}>
            <CloseIcon />
          </IconButton>
        </header>

        <div
          ref={containerRef}
          onWheel={onWheel}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onLostPointerCapture={stopDrag}
          className="relative flex max-h-[85vh] max-w-[95vw] cursor-grab items-center justify-center overflow-hidden rounded bg-black"
          style={{ flexGrow: 1, width: "100%", touchAction: zoom === 1 ? "auto" : "none" }}
        >
          <img
            src={url}
            alt={alt}
            draggable={false}
            onClick={(e) => {
              if (zoom !== 1 || !containerRef.current) return;
              const rect = containerRef.current.getBoundingClientRect();
              const clickX = e.clientX - rect.left - rect.width / 2 - position.x;
              const clickY = e.clientY - rect.top - rect.height / 2 - position.y;
              const targetZoom = Math.min(1.5, MAX_ZOOM);
              setPosition((pos) => ({
                x: pos.x - clickX * (targetZoom / zoom - 1),
                y: pos.y - clickY * (targetZoom / zoom - 1),
              }));
              setZoom(targetZoom);
            }}
            style={{
              transform: `translate(${position.x}px, ${position.y}px) scale(${zoom})`,
              transition: "transform 0.1s ease-out",
              maxWidth: "100%",
              maxHeight: "85vh",
              objectFit: "contain",
              cursor: zoom === 1 ? "zoom-in" : "grab",
              userSelect: "none",
            }}
          />
          <div
            className="absolute bottom-3 right-3 flex items-center gap-2 rounded bg-black bg-opacity-60 p-1"
            style={{ userSelect: "none" }}
          >
            <IconButton
              onClick={() => setZoom((z) => Math.min(z + 0.25, MAX_ZOOM))}
              sx={{
                color: "white",
                bgcolor: "transparent",
                borderRadius: 1,
                padding: 0,
                "&:hover": {
                  bgcolor: "rgba(255, 255, 255, 0.2)",
                },
              }}
              aria-label="Zoom In"
              size="small"
            >
              <ZoomInIcon />
            </IconButton>

            <IconButton
              onClick={() => setZoom((z) => Math.max(z - 0.25, MIN_ZOOM))}
              sx={{
                color: "white",
                bgcolor: "transparent",
                borderRadius: 1,
                padding: 0,
                "&:hover": {
                  bgcolor: "rgba(255, 255, 255, 0.2)",
                },
              }}
              aria-label="Zoom Out"
              size="small"
            >
              <ZoomOutIcon />
            </IconButton>

            <IconButton
              onClick={resetZoom}
              sx={{
                color: "white",
                width: 36,
                height: 36,
                borderRadius: 1,
                padding: 0,
                bgcolor: "transparent",
                "&:hover": {
                  bgcolor: "rgba(255, 255, 255, 0.2)",
                },
              }}
              aria-label="Reset Zoom"
              size="small"
            >
              <AspectRatioIcon fontSize="small" />
            </IconButton>
          </div>
        </div>
      </div>
    );
  }

  const fileComponent = useMemo(() => {
    const isImage = fileType.includes("image");
    const isVideo = fileType.includes("video");

    if ((isImage || isVideo) && !shouldRenderMedia) {
      return (
        <div className="flex max-w-full items-center gap-2 rounded-md border border-slate-200 bg-white/80 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/80">
          <span className="min-w-0 max-w-[14rem] truncate text-xs text-slate-700 dark:text-slate-300">
            {fileName}
          </span>
          <Button size="small" variant="outlined" onClick={showMedia}>
            Exibir
          </Button>
        </div>
      );
    }

    if (isImage) {
      const url = filesService.getFileDownloadUrl(fileId);
      return (
        <button type="button" aria-label={`Abrir imagem: ${fileName}`} onClick={handleClickImage} className="block max-w-full cursor-zoom-in">
          <img src={url} alt={fileName} className="block max-h-[20rem] max-w-full object-contain sm:max-h-[15rem]" />
        </button>
      );
    }

    if (isVideo) {
      const url = filesService.getFileDownloadUrl(fileId);
      return (
        <video
          controls
          playsInline
          className="max-h-[15rem] max-w-full object-contain sm:max-h-[10rem]"
        >
          <source src={url} type={fileType} />
        </video>
      );
    }

    if (fileType.includes("audio")) {
      const url = filesService.getFileDownloadUrl(fileId);
      return (
        <audio controls className="w-72 max-w-full">
          <source src={url} type={fileType} />
        </audio>
      );
    }

    const fileSizeText = () => {
      const size = parseInt(fileSize, 10);
      if (size < 1024) return `${size} B`;
      if (size < 1024 * 1024) return `${(size / 1024).toFixed(2)} KB`;
      return `${(size / (1024 * 1024)).toFixed(2)} MB`;
    };

    const ext = fileName.split(".").pop()?.toUpperCase() || "ARQUIVO";
    const isPdf = fileType.includes("pdf") || ext === "PDF";
    const fileLabel = `${ext} • ${fileSizeText()}`;
    const url = filesService.getFileDownloadUrl(fileId);

    return (
      <Tooltip title={fileName} arrow>
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="flex w-72 max-w-full items-center gap-2 sm:gap-3 rounded-md border border-slate-200 bg-white px-3 py-2 text-slate-800 shadow-sm hover:border-indigo-300 hover:text-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-slate-100 text-red-600 dark:bg-slate-700">
            {isPdf ? <PictureAsPdfIcon /> : <DescriptionIcon />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{fileName}</p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-300">{fileLabel}</p>
          </div>
          <DownloadIcon className="shrink-0" />
        </a>
      </Tooltip>
    );
  }, [fileId, fileName, fileType, fileSize, shouldRenderMedia]);

  return <div className="min-w-0 max-w-full">{fileComponent}</div>;
}
