import type { SupervisorAiAction, SupervisorAiContextInput } from "@/lib/types/sdk-local.types";

export type StartChatResultStatus = "created" | "already_exists";

export interface StartChatOutcome {
	status: StartChatResultStatus | null;
	chatId: number | null;
	title: string;
	detail: string;
	toast: string;
}

function validResourceId(value: unknown): number | null {
	return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;
}

type AssistantRecordContext = Pick<SupervisorAiContextInput, "chatId" | "customerId">;

export function supervisorAssistantHref(instance: string, { chatId, customerId }: AssistantRecordContext): string {
	const path = `/${encodeURIComponent(instance)}/ai-supervisor`;
	const query = new URLSearchParams();
	if (validResourceId(chatId) !== null) query.set("chatId", String(chatId));
	if (validResourceId(customerId) !== null) query.set("customerId", String(customerId));
	const search = query.toString();
	return search ? `${path}?${search}` : path;
}

export function supervisorQueryContext(query: Pick<URLSearchParams, "get">): AssistantRecordContext | null {
	const chatId = validResourceId(Number(query.get("chatId")));
	const customerId = validResourceId(Number(query.get("customerId")));
	if (chatId === null && customerId === null) return null;
	return { ...(chatId !== null && { chatId }), ...(customerId !== null && { customerId }) };
}

export interface SupervisorActionConversation {
	kind: "whatsapp" | "internal";
	id: number;
}

export function supervisorActionConversation(action: Pick<SupervisorAiAction, "status" | "type" | "result" | "preview">): SupervisorActionConversation | null {
	if (action.status !== "EXECUTED") return null;
	const id = validResourceId(action.result?.chatId);
	if (action.type === "SEND_INTERNAL_NOTICE") return id === null ? null : { kind: "internal", id };
	if (action.type === "START_WHATSAPP_CHAT" || action.type === "CREATE_WHATSAPP_SCHEDULE" || action.type === "SEND_WHATSAPP_TEXT") {
		return id === null ? null : { kind: "whatsapp", id };
	}
	if (action.type !== "TRANSFER_WHATSAPP_CHAT" && action.type !== "FINISH_WHATSAPP_CHAT") return null;
	const target = action.preview?.target;
	const chatId = id ?? (target?.kind === "whatsapp-chat" ? validResourceId(target.id) : null);
	return chatId === null ? null : { kind: "whatsapp", id: chatId };
}

export function supervisorCrmProposalReceipt(action: Pick<SupervisorAiAction, "status" | "type" | "result" | "preview">) {
	if (action.status !== "EXECUTED" || (action.type !== "UPDATE_CRM_PROPOSAL" && action.type !== "CANCEL_CRM_PROPOSAL")) return null;
	const result = action.result;
	const target = action.preview?.target;
	const proposalId = validResourceId(result?.proposalId) ?? (target?.kind === "crm-proposal" ? validResourceId(target.id) : null);
	const value = result?.value;
	const update = action.type === "UPDATE_CRM_PROPOSAL";
	const expectedAction = update ? "UPDATE" : "CANCEL";
	let title = "Solicitação processada";
	if (result?.action === undefined || result.action === expectedAction) {
		if (result?.outcome === "applied") title = update ? "Valor da proposta alterado no CRM" : "Proposta cancelada no CRM";
		if (result?.outcome === "unchanged") title = "Proposta mantida sem alterações";
	}
	return {
		title,
		proposalId,
		value: typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value) ? value.replace(".", ",") : null,
		status: result?.status === "ATIVA" ? "Ativa" : result?.status === "CANCELADA" ? "Cancelada" : null,
	};
}

export function supervisorCrmPortfolioReceipt(action: Pick<SupervisorAiAction, "status" | "type" | "result">) {
	if (action.type !== "TRANSFER_CRM_PORTFOLIO" || action.status !== "EXECUTED") return null;
	const { transferId, outcome, source, destination, customerCount } = action.result ?? {};
	return {
		title: outcome === "applied" ? "Carteira transferida no CRM" : "Solicitação processada",
		transferId: validResourceId(transferId),
		source: validResourceId(source),
		destination: validResourceId(destination),
		customerCount: typeof customerCount === "number" && Number.isSafeInteger(customerCount) && customerCount >= 0 ? customerCount : null,
	};
}

/** Resultado da ação "Iniciar chat" já executada, nos textos do cartão e do aviso. */
export function startChatOutcome(action: Pick<SupervisorAiAction, "status" | "result">): StartChatOutcome | null {
	if (action.status !== "EXECUTED") return null;
	const result = action.result ?? {};
	const chatId = validResourceId(result.chatId);
	const chatLabel = chatId ? `Chat #${chatId}` : "";

	if (result.status === "already_exists") {
		return {
			status: "already_exists",
			chatId,
			title: "O contato já tinha um atendimento aberto",
			detail: [chatLabel, "Nenhum chat novo foi criado."].filter(Boolean).join(" · "),
			toast: "O contato já tinha um atendimento aberto. Nenhum chat novo foi criado.",
		};
	}
	if (result.status === "created") {
		return {
			status: "created",
			chatId,
			title: "Chat aberto em seu nome",
			detail: [chatLabel, "Nenhuma mensagem foi enviada ao cliente."].filter(Boolean).join(" · "),
			toast: "Chat aberto em seu nome. Nenhuma mensagem foi enviada ao cliente.",
		};
	}
	return {
		status: null,
		chatId,
		title: chatId ? `Chat #${chatId} iniciado` : "Ação executada",
		detail: "",
		toast: "Ação executada após sua confirmação.",
	};
}
