import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";

dayjs.extend(utc);
dayjs.extend(timezone);

// O comprovante é gravado em UTC e chega como DATETIME sem indicação de fuso.
export function formatDeactivationDate(createdAt: string) {
  const instant = dayjs.utc(createdAt);
  return instant.isValid() ? instant.tz("America/Sao_Paulo").format("DD/MM/YYYY HH:mm") : "Data indisponível";
}
