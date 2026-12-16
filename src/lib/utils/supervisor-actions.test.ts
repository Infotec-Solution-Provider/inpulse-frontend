import { describe, expect, it } from "vitest";
import type { SupervisorAiAction } from "@/lib/types/sdk-local.types";
import { startChatOutcome, supervisorActionConversation, supervisorAssistantHref, supervisorQueryContext } from "./supervisor-actions";

const action = (status: SupervisorAiAction["status"], result: Record<string, unknown> | null) => ({ status, result });

describe("resultado da ação Iniciar chat", () => {
	it("chat novo aberto em nome do gestor", () => {
		expect(startChatOutcome(action("EXECUTED", { chatId: 812, contactId: 5, status: "created" }))).toEqual({
			status: "created",
			chatId: 812,
			title: "Chat aberto em seu nome",
			detail: "Chat #812 · Nenhuma mensagem foi enviada ao cliente.",
			toast: "Chat aberto em seu nome. Nenhuma mensagem foi enviada ao cliente.",
		});
	});

	it("contato que já tinha atendimento aberto", () => {
		expect(startChatOutcome(action("EXECUTED", { chatId: 77, status: "already_exists" }))).toMatchObject({
			status: "already_exists",
			chatId: 77,
			title: "O contato já tinha um atendimento aberto",
			detail: "Chat #77 · Nenhum chat novo foi criado.",
		});
	});

	it("resultado antigo, sem status, e ações não executadas", () => {
		expect(startChatOutcome(action("EXECUTED", { chatId: 9 }))).toMatchObject({ status: null, chatId: 9, title: "Chat #9 iniciado" });
		expect(startChatOutcome(action("EXECUTED", null))).toMatchObject({ status: null, chatId: null, title: "Ação executada" });
		expect(startChatOutcome(action("EXECUTED", { chatId: "9", status: "created" }))).toMatchObject({
			chatId: null,
			detail: "Nenhuma mensagem foi enviada ao cliente.",
		});
		expect(startChatOutcome(action("PENDING", null))).toBeNull();
		expect(startChatOutcome(action("FAILED", { chatId: 9 }))).toBeNull();
	});
});

describe("destinos das ações do Assistente", () => {
	it("abre a conversa por referência de WhatsApp validada somente depois da execução", () => {
		const proposal = { title: "Transferir conversa", details: [], target: { kind: "whatsapp-chat", id: 11 } };
		const transfer = { type: "TRANSFER_WHATSAPP_CHAT", status: "EXECUTED", result: null, preview: proposal } as const;
		expect(supervisorActionConversation(transfer)).toEqual({ kind: "whatsapp", id: 11 });
		expect(supervisorActionConversation({ ...transfer, status: "UNKNOWN" })).toBeNull();
		expect(supervisorActionConversation({ ...transfer, type: "SEND_INTERNAL_NOTICE", result: { chatId: 11 } })).toEqual({ kind: "internal", id: 11 });
		expect(supervisorActionConversation({ ...transfer, preview: { ...proposal, target: { kind: "link", id: 11 } } })).toBeNull();
	});

	it("monta apenas parâmetros aceitos no Assistente e preserva a instância como segmento", () => {
		expect(supervisorAssistantHref("infotec", { chatId: 15, customerId: 38 })).toBe("/infotec/ai-supervisor?chatId=15&customerId=38");
		expect(supervisorAssistantHref("infotec", { chatId: 15, customerId: -1 })).toBe("/infotec/ai-supervisor?chatId=15");
		expect(supervisorAssistantHref("a/b", { customerId: 38 })).toBe("/a%2Fb/ai-supervisor?customerId=38");
	});

	it("reconhece um cliente sem acoplar conversa ou discagem ao contexto", () => {
		expect(supervisorQueryContext(new URLSearchParams("customerId=38&callId=14"))).toEqual({ customerId: 38 });
		expect(supervisorQueryContext(new URLSearchParams("chatId=7&customerId=38"))).toEqual({ chatId: 7, customerId: 38 });
		expect(supervisorQueryContext(new URLSearchParams("chatId=2.5&customerId=-1"))).toBeNull();
	});
});
