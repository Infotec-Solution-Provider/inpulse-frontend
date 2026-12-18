import { Fragment, type ReactNode } from "react";
import { parseWhatsAppText, type WhatsAppInline } from "../utils/whatsapp-formatting";

const emphasisTags = { "*": "strong", _: "em", "~": "s" } as const;
const previewPrefixes = { plain: "", quote: "› ", bulleted: "• " } as const;

export default function WhatsAppMessageText({
  text,
  renderText = (value) => value,
  clickableLinks = true,
  compact = false,
}: {
  text: string;
  renderText?: (text: string) => ReactNode;
  clickableLinks?: boolean;
  compact?: boolean;
}) {
  function renderInline(nodes: WhatsAppInline[]): ReactNode {
    return nodes.map((node, index) => {
      switch (node.kind) {
        case "text":
          return <Fragment key={index}>{renderText(node.text)}</Fragment>;
        case "code":
          return (
            <code key={index} className="rounded bg-slate-500/10 font-mono">
              {compact ? renderText(node.text) : node.text}
            </code>
          );
        case "link":
          if (compact) return <Fragment key={index}>{renderText(node.text)}</Fragment>;
          if (!clickableLinks) return node.text;
          return (
            <a
              key={index}
              href={node.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-800 underline underline-offset-2 dark:text-sky-200"
              onClick={(event) => event.stopPropagation()}
              onContextMenu={(event) => event.stopPropagation()}
            >
              {node.text}
            </a>
          );
        case "emphasis": {
          const Tag = emphasisTags[node.mark];
          return <Tag key={index}>{renderInline(node.children)}</Tag>;
        }
      }
    });
  }

  const blocks = parseWhatsAppText(text);
  if (compact) {
    return blocks.map(({ kind, lines }, index) => (
      <Fragment key={index}>
        {lines.map((line, lineIndex) => (
          <Fragment key={lineIndex}>
            {(index > 0 || lineIndex > 0) && "\n"}
            {kind === "numbered" ? `${line.number}. ` : previewPrefixes[kind]}
            {renderInline(line.content)}
          </Fragment>
        ))}
      </Fragment>
    ));
  }

  return (
    <div className="max-w-full whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">
      {blocks.map(({ kind, lines }, index) => {
        if (kind === "bulleted" || kind === "numbered") {
          const List = kind === "numbered" ? "ol" : "ul";
          return (
            <List
              key={index}
              start={lines[0].number}
              className={kind === "numbered" ? "list-decimal ps-6" : "list-disc ps-5"}
            >
              {lines.map((line, lineIndex) => (
                <li key={lineIndex} value={line.number}>
                  {renderInline(line.content)}
                </li>
              ))}
            </List>
          );
        }
        const Tag = kind === "quote" ? "blockquote" : "div";
        return (
          <Tag
            key={index}
            className={kind === "quote" ? "border-s-2 border-slate-400/60 ps-2" : undefined}
          >
            {lines.map((line, lineIndex) => (
              <Fragment key={lineIndex}>
                {lineIndex > 0 && "\n"}
                {renderInline(line.content)}
              </Fragment>
            ))}
            {lines.at(-1)?.content.length === 0 && <br />}
          </Tag>
        );
      })}
    </div>
  );
}
