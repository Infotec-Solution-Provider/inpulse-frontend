import { Alert, Avatar, Box, ButtonBase, CircularProgress, DialogContent, DialogTitle } from "@mui/material";
import { useEffect, useId, useState } from "react";
import { OperationalIconButton } from "@/lib/ui-system/actions";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { UiIcon } from "@/lib/ui-system/icons";

type LoadOriginalAvatar = (signal: AbortSignal) => Promise<Blob | null>;

interface AvatarPhotoProps {
  name: string;
  url?: string | null;
  loadOriginal?: LoadOriginalAvatar;
}

interface ChatAvatarProps extends AvatarPhotoProps {
  originalAvailable?: boolean;
}

function AvatarPhoto({ name, url, loadOriginal }: AvatarPhotoProps) {
  const [original, setOriginal] = useState<{ loader: LoadOriginalAvatar; url: string | null }>();
  const [failedThumbnail, setFailedThumbnail] = useState<string>();
  const originalResult = original?.loader === loadOriginal ? original : undefined;
  const originalUrl = originalResult?.url;
  const photoUrl = originalUrl ?? url;

  useEffect(() => {
    if (!loadOriginal) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;

    const load = async () => {
      try {
        const blob = await loadOriginal(controller.signal);
        if (!blob || controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        const image = new Image();
        image.src = objectUrl;
        await image.decode();
      } catch {
        // Keep the thumbnail when the original is unavailable or cannot be decoded.
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        objectUrl = undefined;
      } finally {
        if (!controller.signal.aborted) setOriginal({ loader: loadOriginal, url: objectUrl ?? null });
      }
    };

    void load();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [loadOriginal]);

  if (!photoUrl || (!originalUrl && failedThumbnail === photoUrl)) {
    if (loadOriginal && !originalResult) {
      return (
        <Box role="status" sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <CircularProgress size={16} aria-hidden="true" />
          Carregando foto…
        </Box>
      );
    }
    return <Alert severity="error">Não foi possível abrir a foto.</Alert>;
  }

  return (
    <img
      src={photoUrl}
      alt={`Foto de ${name}`}
      className="ip-attendance-avatar-photo"
      onError={() => {
        if (originalUrl && originalResult) setOriginal({ ...originalResult, url: null });
        else setFailedThumbnail(photoUrl);
      }}
    />
  );
}

export default function ChatAvatar({ name, url, loadOriginal, originalAvailable }: ChatAvatarProps) {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const avatar = (
    <Avatar variant="rounded" alt="" src={url || undefined} className="ip-attendance-avatar">
      {name.trim().charAt(0).toLocaleUpperCase()}
    </Avatar>
  );

  if (!url && !originalAvailable) return avatar;

  const close = () => setOpen(false);

  return (
    <>
      <ButtonBase
        className="ip-attendance-avatar-trigger"
        type="button"
        aria-label={`Ampliar foto de ${name}`}
        aria-haspopup="dialog"
        title="Ampliar foto"
        onClick={() => setOpen(true)}
      >
        {avatar}
      </ButtonBase>
      <CrmDialog open={open} onClose={close} aria-labelledby={titleId} maxWidth="sm" fullWidth>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", pr: 2 }}>
          <DialogTitle id={titleId} sx={{ minWidth: 0, overflowWrap: "anywhere", pr: 1 }}>
            Foto de {name}
          </DialogTitle>
          <OperationalIconButton label="Fechar foto" autoFocus onClick={close}>
            <UiIcon name="close" scale="toolbar" />
          </OperationalIconButton>
        </Box>
        <DialogContent sx={{ display: "grid", justifyItems: "center" }}>
          {open && <AvatarPhoto name={name} url={url} loadOriginal={loadOriginal} />}
        </DialogContent>
      </CrmDialog>
    </>
  );
}
