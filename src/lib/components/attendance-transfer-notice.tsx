export interface AttendanceTransferNotice {
  origin: string;
  destination: string;
  actor: string;
}

export function parseAttendanceTransferNotice(message: {
  from: string;
  to?: string;
  type: string;
  body?: string | null;
}): AttendanceTransferNotice | null {
  if (message.from !== "system" || message.to !== "system" || message.type !== "chat" || typeof message.body !== "string") {
    return null;
  }

  const lines = message.body.split(/\r?\n/);
  const [heading, route, attribution] = lines;
  if (!heading || !route) return null;

  const endpoints = route.split(" → ");
  const [origin, destination] = endpoints;
  if (endpoints.length !== 2 || !origin?.trim() || !destination?.trim()) return null;

  if (lines.length === 2) {
    const actor = /^Atendimento transferido por ([^\r\n]+)\.$/.exec(heading)?.[1]?.trim();
    return actor ? { origin, destination, actor } : null;
  }

  if (lines.length === 3 && attribution) {
    const sector = /^Transferido para a fila do setor ([^\r\n]+)\.$/.exec(heading)?.[1];
    const actor = /^Transferido por ([^\r\n]+)\.$/.exec(attribution)?.[1]?.trim();
    if (sector && actor && destination === `Fila do setor ${sector}`) return { origin, destination, actor };
  }

  return null;
}

export function AttendanceTransferNoticeText({ origin, destination, actor }: AttendanceTransferNotice) {
  return (
    <div className="min-w-0 break-words">
      <p><strong>{origin} → {destination}</strong></p>
      <p className="text-xs">Transferido por {actor}</p>
    </div>
  );
}
