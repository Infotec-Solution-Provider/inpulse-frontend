import Message from "./message";
import { useContext, useEffect, useMemo, useRef } from "react";
import { WhatsappContext } from "../../whatsapp-context";
import { InternalMessage, User, WppMessage } from "@/lib/sdk-local";
import { InternalChatContext } from "../../internal-context";
import { AuthContext } from "@/app/auth-context";
import GroupMessage from "./group-message";
import { parseAttendanceTransferNotice } from "@/lib/components/attendance-transfer-notice";

function getWppMessageStyle(msg: WppMessage) {
  if (msg.from.startsWith("system")) {
    return "system";
  }
  if (msg.from.startsWith("bot")) {
    return "sent";
  }
  if (msg.from.startsWith("me:")) {
    return "sent";
  }

  return "received";
}

function getInternalMessageStyle(msg: InternalMessage, userId: number) {
  if (msg.from === "system") {
    return "system";
  }
  if (msg.from === `user:${userId}`) {
    return "sent";
  }

  return "received";
}

export default function ChatMessagesListMonitor() {
  const { currentChatMessages, currentChat } = useContext(WhatsappContext);
  const { currentInternalChatMessages, users } = useContext(InternalChatContext);
  const { user } = useContext(AuthContext);

  const ulRef = useRef<HTMLUListElement>(null);

  const usersMap = useMemo(() => {
    const map = new Map<number, User>();
    for (const user of users) {
      map.set(user.CODIGO, user);
    }

    return map;
  }, [users]);

  useEffect(() => {
    if (ulRef.current) {
      ulRef.current.scrollTop = ulRef.current.scrollHeight;
    }
  }, [currentChatMessages, currentInternalChatMessages]);

  useEffect(() => {
    const handleScrollToBottom = () => {
      if (ulRef.current) {
        ulRef.current.scrollTop = ulRef.current.scrollHeight;
      }
    };

    document.addEventListener("scroll-to-bottom", handleScrollToBottom);

    return () => {
      document.removeEventListener("scroll-to-bottom", handleScrollToBottom);
    };
  }, []);

  return (
    <ul className="scrollbar-whatsap flex h-full w-full flex-col gap-2 p-2" ref={ulRef}>
      {currentChat?.chatType === "wpp" &&
        currentChatMessages.length > 0 &&
        currentChatMessages.map((m) => (
          <Message
            id={m.id}
            key={`message_${m.id}`}
            type={m.type}
            style={getWppMessageStyle(m)}
            text={m.body}
            attendanceTransfer={parseAttendanceTransferNotice(m)}
            mentionEntities={m.mentionEntities}
            date={new Date(+m.timestamp)}
            status={m.status}
            fileId={m.fileId}
            fileName={m.fileName}
            fileType={m.fileType}
            fileSize={m.fileSize}
          />
        ))}

      {currentChat?.chatType === "internal" &&
        usersMap.size > 0 &&
        currentInternalChatMessages &&
        currentInternalChatMessages.length > 0 &&
        currentInternalChatMessages.map((m: InternalMessage, i: number, arr: any[]) => {
          const userId = Number(m.from.split(":")[1]);
          const findUser = usersMap.get(userId);
          const prev = i > 0 ? arr[i - 1] : null;
          const groupFirst = !findUser || !prev || prev.from !== m.from;
          return (
            <GroupMessage
              id={m.id}
              key={`message_${m.id}`}
              style={getInternalMessageStyle(m, user!.CODIGO)}
              groupFirst={groupFirst}
              sentBy={findUser ? findUser.NOME : "Desconhecido"}
              senderId={m.from.startsWith("user:") ? findUser?.CODIGO : undefined}
              text={m.body}
              mentionEntities={m.mentionEntities}
              type={m.type}
              date={new Date(+m.timestamp)}
              status={m.status}
              fileId={m.fileId}
              fileName={m.fileName}
              fileType={m.fileType}
              fileSize={m.fileSize}
            />
          );
        })}
    </ul>
  );
}
