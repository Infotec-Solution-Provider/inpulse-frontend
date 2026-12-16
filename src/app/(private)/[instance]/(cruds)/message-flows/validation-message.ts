const messages: Record<string, string> = {
  "Flow must have an enabled step with stepNumber = 1":
    "O fluxo precisa começar com a etapa 1 habilitada.",
  "Step numbers must be positive integers": "Os números das etapas devem ser inteiros positivos.",
  "Flow must contain a reachable assignment step":
    "Conecte a etapa inicial a um destino de atendimento.",
  "QUERY requires storeAs": "Informe a variável que receberá o resultado da consulta.",
  "Unsupported QUERY operation": "A operação de consulta configurada é desconhecida.",
  "QUERY operation and query are mutually exclusive":
    "A identificação do cliente e a consulta SQL precisam de etapas separadas.",
  "Invalid QUERY operation storeAs":
    "Use um nome de variável válido e diferente dos campos de contexto.",
  "QUERY requires query or operation":
    "Configure a identificação do cliente ou reutilize uma consulta existente.",
  "Validated ASSIGN requires distinct positive userId and fallbackUserId":
    "Escolha operadores distintos para o destino e a contingência.",
  "Validated ASSIGN does not accept walletId":
    "Remova a carteira ao validar um operador de destino.",
  "ASSIGN validateUser must be boolean": "Escolha se o operador deve ser validado.",
  "ASSIGN fallbackRequireAdmin must be boolean": "Escolha se a contingência exige administrador.",
  "CHECK_AVAILABLE_USERS excludedUserIds must be an array of unique positive integer user IDs":
    "Revise a lista de operadores excluídos da distribuição.",
};
const connections: Record<string, string> = {
  "next step": "próxima etapa",
  "fallback step": "contingência",
  onTrue: "caminho se sim",
  onFalse: "caminho se não",
  onPublicAgenda: "caminho da agenda pública",
  route: "caminho por valor",
  "default route": "caminho padrão",
  continuation: "continuação",
};
export function validationMessage(message: string): string {
  if (messages[message]) return messages[message];
  const numbered = /^Etapa (\d+): (.+)$/.exec(message);
  if (numbered && messages[numbered[2]])
    return "Etapa " + numbered[1] + ". " + messages[numbered[2]];
  const badLink = /^Step #(\d+) has invalid (.+)$/.exec(message);
  if (badLink)
    return (
      "Etapa " +
      badLink[1] +
      ". Selecione uma etapa habilitada para " +
      (connections[badLink[2]] || badLink[2]) +
      "."
    );
  return message
    .replace(/^Duplicate step #(\d+)$/, "A etapa $1 está duplicada.")
    .replace(/^Step #(\d+) connections must be an object$/, "Revise as conexões da etapa $1.")
    .replace(/^Step #(\d+) routes must be an object$/, "Revise os caminhos por valor da etapa $1.");
}
export function errorResponse(e: unknown) {
  const reason = e instanceof Error && e.cause ? e.cause : e;
  return (
    reason as { response?: { status?: number; data?: { message?: string; errors?: string[] } } }
  )?.response;
}
export function errorMessage(e: unknown) {
  const response = errorResponse(e);
  if (response?.status === 409)
    return "Outra alteração foi salva. Confira a revisão atual antes de continuar.";
  return (
    response?.data?.errors?.map(validationMessage).join(" · ") ||
    response?.data?.message ||
    (e instanceof Error ? e.message : "Não foi possível concluir a operação.")
  );
}
