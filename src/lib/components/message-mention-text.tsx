"use client";

import { createContext, useContext, useMemo } from "react";
import { Tooltip } from "@mui/material";
import type { MessageMentionEntity } from "@/lib/sdk-local";
import { EMPTY_MENTION_DIRECTORY, resolveMessageMentions } from "../utils/message-mentions";
import WhatsAppMessageText from "./whatsapp-message-text";

export const MentionDirectoryContext = createContext(EMPTY_MENTION_DIRECTORY);

export default function MessageMentionText({
  text,
  mentionEntities,
  format,
  clickableLinks = true,
  compact = false,
}: {
  text: string;
  mentionEntities?: MessageMentionEntity[];
  format?: "whatsapp";
  clickableLinks?: boolean;
  compact?: boolean;
}) {
  const directory = useContext(MentionDirectoryContext);
  return useMemo(() => {
    const renderText = (value: string) =>
      resolveMessageMentions(value, mentionEntities, directory).map((segment, index) =>
        segment.kind === "text" || compact ? (
          segment.text
        ) : (
          <Tooltip
            key={index}
            title={`Identidade: ${segment.identity} · Texto original: ${segment.rawToken}`}
          >
            <span
              tabIndex={0}
              className="font-medium"
              aria-label={`${segment.text}. Identidade: ${segment.identity}`}
            >
              {segment.text}
            </span>
          </Tooltip>
        ),
      );
    if (format === "whatsapp" && text) {
      return (
        <WhatsAppMessageText
          text={text}
          renderText={renderText}
          clickableLinks={clickableLinks}
          compact={compact}
        />
      );
    }
    if (compact) return <>{renderText(text || "")}</>;
    return (
      <p className="max-w-full whitespace-pre-wrap break-words text-sm">{renderText(text || "")}</p>
    );
  }, [text, mentionEntities, directory, format, clickableLinks, compact]);
}
