import { find } from "linkifyjs";

type Mark = "*" | "_" | "~";
type LineKind = "plain" | "quote" | "bulleted" | "numbered";

export type WhatsAppInline =
  | { kind: "text" | "code"; text: string }
  | { kind: "link"; text: string; href: string }
  | { kind: "emphasis"; mark: Mark; children: WhatsAppInline[] };

interface Line {
  number?: number;
  content: WhatsAppInline[];
}

interface Block {
  kind: LineKind;
  lines: Line[];
}

interface CodeSpan {
  start: number;
  end: number;
  text: string;
}

interface EmphasisFrame {
  mark: Mark;
  children: WhatsAppInline[];
}

const word = /[\p{L}\p{M}\p{N}]/u;
const codeOrNewline = /(?<!`)```(?!`)[\s\S]+?(?<!`)```(?!`)|(?<!`)`(?!`)[^\n`]+`(?!`)|\n/g;

function parseInline(text: string, offset: number, codes: CodeSpan[]): WhatsAppInline[] {
  const content: WhatsAppInline[] = [];
  const frames: EmphasisFrame[] = [];
  const current = () => frames.at(-1)?.children ?? content;

  function appendText(value: string) {
    if (!value) return;
    const children = current();
    const previous = children.at(-1);
    if (previous?.kind === "text") previous.text += value;
    else children.push({ kind: "text", text: value });
  }

  function leaveUnclosed() {
    const frame = frames.pop()!;
    appendText(frame.mark);
    for (const child of frame.children) {
      if (child.kind === "text") appendText(child.text);
      else current().push(child);
    }
  }

  function handleMark(mark: Mark, index: number) {
    const before = text[index - 1] ?? "";
    const after = text[index + 1] ?? "";
    if (before !== mark && after !== mark) {
      const open = frames.findIndex((frame) => frame.mark === mark);
      if (open !== -1 && /\S/.test(before) && !word.test(after)) {
        while (frames.length > open + 1) leaveUnclosed();
        const frame = frames.pop()!;
        current().push({ kind: "emphasis", mark, children: frame.children });
        return;
      }
      if (open === -1 && !word.test(before) && /\S/.test(after)) {
        frames.push({ mark, children: [] });
        return;
      }
    }
    appendText(mark);
  }

  function scanMarks(start: number, end: number) {
    let cursor = start;
    for (const match of text.slice(start, end).matchAll(/[*_~]/g)) {
      const index = start + match.index;
      appendText(text.slice(cursor, index));
      handleMark(match[0] as Mark, index);
      cursor = index + 1;
    }
    appendText(text.slice(cursor, end));
  }

  function scanLinks(start: number, end: number) {
    let cursor = start;
    for (const link of find(text.slice(start, end), "url", { defaultProtocol: "https" })) {
      if (!/^https?:\/\//i.test(link.href)) continue;
      const linkStart = start + link.start;
      let linkEnd = start + link.end;
      scanMarks(cursor, linkStart);

      // Linkify can include closing WhatsApp markers in the URL path.
      for (const frame of frames) {
        if (
          text[linkEnd - 1] !== frame.mark ||
          text[linkEnd - 2] === frame.mark ||
          word.test(text[linkEnd] ?? "")
        )
          break;
        linkEnd--;
      }
      current().push({
        kind: "link",
        text: text.slice(linkStart, linkEnd),
        href: link.href.slice(0, link.href.length - (start + link.end - linkEnd)),
      });
      cursor = linkEnd;
    }
    scanMarks(cursor, end);
  }

  let cursor = offset;
  for (const code of codes) {
    scanLinks(cursor, code.start);
    current().push({ kind: "code", text: code.text });
    cursor = code.end;
  }
  scanLinks(cursor, text.length);
  while (frames.length) leaveUnclosed();
  return content;
}

export function parseWhatsAppText(text: string): Block[] {
  const normalized = text.replace(/\r\n?/g, "\n");
  const blocks: Block[] = [];
  let start = 0;
  let codes: CodeSpan[] = [];

  function addLine(end: number) {
    const line = normalized.slice(start, end);
    const prefix = /^(?:(\d{1,9})\.|([-*])|(>))[ \t]+(?=\S)/.exec(line);
    const kind = prefix?.[1]
      ? "numbered"
      : prefix?.[2]
        ? "bulleted"
        : prefix?.[3]
          ? "quote"
          : "plain";
    const block = blocks.at(-1);
    const item = {
      number: kind === "numbered" ? Number(prefix?.[1]) : undefined,
      content: parseInline(line, prefix?.[0].length ?? 0, codes),
    };
    if (block?.kind === kind) block.lines.push(item);
    else blocks.push({ kind, lines: [item] });
    start = end + 1;
    codes = [];
  }

  // A newline inside a closed code span is literal, even if it starts with a list marker.
  for (const match of normalized.matchAll(codeOrNewline)) {
    const value = match[0];
    if (value === "\n") {
      addLine(match.index);
    } else {
      const delimiter = value.startsWith("```") ? 3 : 1;
      codes.push({
        start: match.index - start,
        end: match.index - start + value.length,
        text: value.slice(delimiter, -delimiter),
      });
    }
  }
  addLine(normalized.length);
  return blocks;
}
