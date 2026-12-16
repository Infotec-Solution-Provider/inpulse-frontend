"use client";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { AuthContext } from "@/app/auth-context";
import { isExternalOperator } from "@/lib/permissions/operator-access";
import walletsService from "@/lib/services/wallets.service";
import { showingMessagesTypes } from "@/lib/reducers/chats-filter.reducer";
import ChatsMenuFilters from "./chats-menu-filters";
import type { DialAgendaSchedule } from "./(schedules-modal)/schedule-actions";
import ChatsMenuList from "./chats-menu-list";
import TelephoneDialerCard, { type TelephoneAppointmentWorkspace } from "./telephone-dialer-card";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { useWhatsappChatList } from "../../whatsapp-chat-list-context";
import { TelephonyPanelSlot } from "@/lib/telephony/telephony-panel";
import ConversationSidebar from "./conversation-sidebar";
import type { AttendanceViewOptions } from "../attendance-view-menu";

interface ChatsMenuProps {
  integrated?: boolean;
  dockCall?: boolean;
  viewOptions?: AttendanceViewOptions;
  appointmentWorkspace?: TelephoneAppointmentWorkspace;
  onAppointmentFinished?: () => void;
}

export default function ChatsMenu({
  integrated = false,
  dockCall = false,
  viewOptions,
  appointmentWorkspace,
  onAppointmentFinished,
}: ChatsMenuProps) {
  const { chats, chatFilters, changeChatFilters, parameters } = useWhatsappChatList();
  const { instance, user } = useContext(AuthContext);
  const walletScope = instance && user?.CODIGO && !isExternalOperator(user.NIVEL)
    ? `${instance}:${user.CODIGO}`
    : null;
  const walletIds = useMemo(() => [...new Set((Array.isArray(chats) ? chats : []).flatMap((chat) =>
    chat.instance === instance && chat.walletId ? [chat.walletId] : [],
  ))].sort((a, b) => a - b).join(","), [chats, instance]);
  const [walletDirectory, setWalletDirectory] = useState<{ scope: string; names: Map<number, string> | null }>();
  const walletNames = walletDirectory?.scope === walletScope ? walletDirectory.names : undefined;
  const filterStorageKey = walletScope ? `inpulse.ui.attendance.filters:${walletScope}` : null;
  const [restoredFilterKey, setRestoredFilterKey] = useState<string | null>(null);
  const { showingType, walletFilter } = chatFilters;

  useEffect(() => {
    if (!filterStorageKey) {
      setRestoredFilterKey(null);
      return;
    }
    let saved: { showingType?: unknown; walletFilter?: unknown } | null = null;
    try {
      saved = JSON.parse(localStorage.getItem(filterStorageKey) ?? "null");
    } catch {
      // A preferência é opcional quando o navegador bloqueia o armazenamento.
    }
    const savedWallet = saved?.walletFilter;
    changeChatFilters({
      type: "change-showing-type",
      showingType: showingMessagesTypes.find((type) => type === saved?.showingType) ?? "all",
      walletFilter: savedWallet === "supervision" ||
        (typeof savedWallet === "number" && Number.isSafeInteger(savedWallet) && savedWallet > 0)
        ? savedWallet
        : undefined,
    });
    setRestoredFilterKey(filterStorageKey);
  }, [filterStorageKey, changeChatFilters]);

  useEffect(() => {
    if (!filterStorageKey || restoredFilterKey !== filterStorageKey) return;
    try {
      localStorage.setItem(filterStorageKey, JSON.stringify({ showingType, walletFilter }));
    } catch {
      // A lista continua utilizável quando não há armazenamento.
    }
  }, [filterStorageKey, restoredFilterKey, showingType, walletFilter]);

  useEffect(() => {
    if (!walletScope) return;
    const controller = new AbortController();
    void walletsService.getMyWallets(controller.signal).then((wallets) => {
      if (controller.signal.aborted) return;
      const entries = wallets.map(({ id, name }) => [id, name.trim()] as const)
        .filter(([, name]) => name)
        .sort(([, first], [, second]) => first.localeCompare(second, "pt-BR"));
      setWalletDirectory({ scope: walletScope, names: new Map(entries) });
    }).catch(() => {
      if (!controller.signal.aborted) setWalletDirectory({ scope: walletScope, names: null });
    });
    return () => controller.abort();
  }, [walletScope, walletIds]);
  const showTelephonyDialer = isFeatureEnabled(parameters, FEATURE_FLAGS.telephonyDialer);
  const agendaDialRef = useRef<DialAgendaSchedule | null>(null);
  const dialAgendaSchedule: DialAgendaSchedule = async (schedule) => {
    if (!agendaDialRef.current) throw new Error("O discador ainda não está disponível.");
    await agendaDialRef.current(schedule);
  };

  return (
    <ConversationSidebar
      integrated={integrated}
      viewOptions={viewOptions}
      filters={<ChatsMenuFilters
        walletNames={walletNames}
        onDialSchedule={showTelephonyDialer ? dialAgendaSchedule : undefined}
      />}
      telephony={
        showTelephonyDialer ? (
          <>
            {!dockCall && <TelephonyPanelSlot className="attendance-telephony-phone-slot" />}
            <TelephoneDialerCard
              workspace={appointmentWorkspace}
              onFinished={onAppointmentFinished}
              agendaDialRef={agendaDialRef}
            />
          </>
        ) : undefined
      }
    >
      <ChatsMenuList walletNames={walletNames} />
    </ConversationSidebar>
  );
}
