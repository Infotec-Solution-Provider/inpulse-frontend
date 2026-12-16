import { getCustomerSegmentsError } from "@/lib/customer-segments-error";

export function scheduleHolidayError(
  failure: unknown,
): { message: string; chatFinished: boolean } | undefined {
  const { code } = getCustomerSegmentsError(failure);
  switch (code) {
    case "SCHEDULE_HOLIDAY_BLOCKED":
      return {
        message: "A empresa não permite agendamentos em feriados. Selecione outra data.",
        chatFinished: false,
      };
    case "SCHEDULE_HOLIDAY_CHECK_UNAVAILABLE":
      return {
        message:
          "Não foi possível verificar o calendário de feriados. Tente novamente em instantes.",
        chatFinished: false,
      };
    case "CHAT_FINISHED_SCHEDULE_HOLIDAY_BLOCKED":
      return {
        message:
          "A conversa foi finalizada. O agendamento não foi criado porque a data é um feriado.",
        chatFinished: true,
      };
    case "CHAT_FINISHED_SCHEDULE_UNCONFIRMED":
      return {
        message: "A conversa foi finalizada. Confira os agendamentos para verificar o registro.",
        chatFinished: true,
      };
  }
}
