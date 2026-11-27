import { IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useContext, useMemo, useState } from "react";
import StartInternalChatModalItem from "./start-internal-chat-modal-item";
import { InternalChatContext } from "../../../internal-context";

export default function StartInternalChatModal({ onClose }: { onClose: () => void }) {
  const { users, internalChats } = useContext(InternalChatContext);
  const [searchTerm, setSearchTerm] = useState("");

  const startedChats: Array<number> = useMemo(() => {
    const directChats = internalChats.filter((c) => !c.isGroup);
    const usersSet: Set<number> = new Set();

    directChats.forEach((chat) => {
      chat.participants.forEach((p) => usersSet.add(p.userId));
    });

    return Array.from(usersSet);
  }, [internalChats]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) =>
      u.NOME.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [users, searchTerm]);

  return (
    <div className="flex max-h-[calc(100dvh-2rem)] w-[22rem] max-w-[calc(100vw-2rem)] flex-col rounded-md bg-white p-4 text-gray-800 dark:bg-slate-800 dark:text-white">
      <header className="flex shrink-0 items-center justify-between gap-2 pb-4">
        <h1 id="start-internal-chat-heading" className="text-lg font-semibold">Iniciar conversa interna</h1>
        <IconButton aria-label="Fechar seleção de usuário" onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </header>
      <input
        type="text"
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        aria-label="Buscar usuário por nome"
        placeholder="Buscar por nome..."
        className="mb-4 w-full shrink-0 rounded-md border border-gray-300 bg-white px-3 py-2 text-base dark:border-gray-600 dark:bg-slate-700 dark:text-white sm:text-sm"
      />
      <ul className="scrollbar-whatsapp flex h-[25rem] min-h-0 flex-col gap-2 overflow-y-auto text-sm">
        {filteredUsers.map((u) => {
          return (
            <StartInternalChatModalItem
              key={u.CODIGO}
              user={u}
              isStarted={startedChats.some((su) => su === u.CODIGO)}
              onSelect={onClose}
            />
          );
        })}
      </ul>
    </div>
  );
}
