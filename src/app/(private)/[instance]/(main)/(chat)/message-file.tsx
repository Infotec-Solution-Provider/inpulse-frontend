import filesService from "@/lib/services/files.service";
import { hasViewedRecentFile, markRecentFileAsViewed } from "@/lib/utils/recent-files-cache";
import { useContext, useEffect, useState } from "react";
import DownloadIcon from "@mui/icons-material/Download";
import { AppContext } from "../../app-context";
import { Button, Tooltip } from "@mui/material";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import DescriptionIcon from "@mui/icons-material/Description";
import MessageImageViewer from "./message-image-viewer";

interface MessageFileProps {
  fileName: string;
  fileType: string;
  fileSize: string;
  fileId: number;
  showMediaByDefault?: boolean;
}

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

  const renderFile = () => {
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
        <button
          type="button"
          aria-label={fileName ? `Abrir imagem: ${fileName}` : "Abrir imagem"}
          aria-haspopup="dialog"
          className="block max-w-full cursor-zoom-in border-0 bg-transparent p-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
          onClick={() => {
            openModal(<MessageImageViewer url={url} fileName={fileName} onClose={closeModal} />);
          }}
        >
          <img
            src={url}
            alt={fileName}
            className="max-h-[20rem] max-w-full object-contain sm:max-h-[15rem]"
          />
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
  };

  return <div className="min-w-0 max-w-full">{renderFile()}</div>;
}
