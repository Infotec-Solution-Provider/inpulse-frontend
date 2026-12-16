"use client";
import CloseIcon from "@mui/icons-material/Close";
import { IconButton } from "@mui/material";
import { QRCodeSVG } from "qrcode.react";
import { useContext } from "react";
import { AppContext } from "../app-context";
import { usePairingNotifications } from "@/lib/hooks/use-pairing-notifications";

export default function QRModal({ channel }: { channel: string }) {
  const { closeModal } = useContext(AppContext);
  const qr = usePairingNotifications().qrFor(channel);

  return (
    <section aria-labelledby="pairing-qr-title" className="flex w-[min(480px,90vw)] flex-col items-center gap-2 rounded-md bg-[var(--ip-surface)] p-4 text-[var(--ip-text)]">
      <div className="flex w-full items-center justify-between">
        <h2 id="pairing-qr-title" className="text-lg font-semibold">Parear WhatsApp</h2>
        <IconButton aria-label="Fechar" onClick={closeModal}>
          <CloseIcon sx={{ pointerEvents: "none" }} />
        </IconButton>
      </div>
      <p>{channel}</p>
      {qr ? (
        <QRCodeSVG value={qr} marginSize={4} role="img" aria-label="QR de pareamento" className="h-auto w-full" />
      ) : (
        <p role="status">Este código não está mais disponível.</p>
      )}
    </section>
  );
}
