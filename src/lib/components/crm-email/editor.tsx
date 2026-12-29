"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Menu,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Braces,
  ChevronDown,
  Ellipsis,
  FileText,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Monitor,
  Paperclip,
  RemoveFormatting,
  Smartphone,
  Table2,
  Underline,
  Unlink,
  type LucideIcon,
} from "lucide-react";
import type { Attachment } from "./types";
import { bytes, escapeHtml, fields, fieldLabel, validAttachments, variablePattern } from "./model";

export const panel = {
  border: "1px solid",
  borderColor: "divider",
  bgcolor: "background.paper",
  borderRadius: "12px",
  minWidth: 0,
};
const bodyStyle =
  "body{font:15px/1.55 Arial,sans-serif;overflow-wrap:anywhere;color:#23232d;margin:16px}img,table{max-width:100%}td,th{padding:5px}table{border-collapse:collapse}";

export function EmailPreview({
  html,
  height = 280,
  responsive = true,
}: {
  html: string;
  height?: number;
  responsive?: boolean;
}) {
  const [mobile, setMobile] = useState(false);
  return (
    <Stack gap={1} alignItems="center" minWidth={0}>
      {responsive && (
        <ToggleButtonGroup
          size="small"
          exclusive
          value={mobile ? "phone" : "desktop"}
          onChange={(_, mode) => mode && setMobile(mode === "phone")}
          aria-label="Tamanho da prévia"
        >
          <ToggleButton value="desktop">
            <Monitor size={16} /> Computador
          </ToggleButton>
          <ToggleButton value="phone">
            <Smartphone size={16} /> Celular
          </ToggleButton>
        </ToggleButtonGroup>
      )}
      <Box
        component="iframe"
        title="Conteúdo da prévia"
        sandbox=""
        referrerPolicy="no-referrer"
        srcDoc={
          "<!doctype html><html><head><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; img-src https:; base-uri 'none'; form-action 'none'\"><meta name=\"referrer\" content=\"no-referrer\"><style>" +
          bodyStyle +
          "</style></head><body>" +
          html +
          "</body></html>"
        }
        sx={{ ...panel, width: "100%", maxWidth: mobile ? 375 : "100%", height, bgcolor: "white" }}
      />
    </Stack>
  );
}

function readFile(file: File) {
  return new Promise<Attachment>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({ name: file.name, content: String(reader.result).split(",")[1] });
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function Attachments({
  items,
  onChange,
  disabled,
  onBusy,
}: {
  items: Attachment[];
  onChange?: (items: Attachment[]) => void;
  disabled?: boolean;
  onBusy?: (busy: boolean) => void;
}) {
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  async function add(files: File[]) {
    if (!files.length || !onChange || reading) return;
    if (!validAttachments(items, files))
      return setError("Escolha até 5 arquivos não vazios, de até 2 MB cada e 4 MB no total.");
    setReading(true);
    onBusy?.(true);
    try {
      onChange([...items, ...(await Promise.all(files.map(readFile)))]);
      setError("");
    } catch {
      setError("Não foi possível ler um dos arquivos. Selecione novamente.");
    } finally {
      setReading(false);
      onBusy?.(false);
    }
  }
  if (!onChange && !items.length) return null;
  return (
    <Stack gap={0.75}>
      <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1}>
        <Typography variant="subtitle2">Anexos</Typography>
        {items.map((item, i) => (
          <Chip
            key={i}
            icon={<FileText size={16} />}
            label={
              <>
                <span>{item.name}</span> · {Math.ceil(bytes(item) / 1000)} KB
              </>
            }
            disabled={disabled || reading}
            onDelete={
              onChange
                ? () => {
                    onChange(items.filter((_, index) => i !== index));
                    setError("");
                  }
                : undefined
            }
          />
        ))}
        {onChange && (
          <Button
            component="label"
            size="small"
            disabled={disabled || reading}
            startIcon={<Paperclip size={16} />}
          >
            {reading ? "Lendo arquivos…" : "Adicionar anexos"}
            <input
              type="file"
              hidden
              multiple
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                void add(files);
              }}
            />
          </Button>
        )}
      </Stack>
      {onChange && (
        <Typography variant="caption" color="text.secondary">
          Até 5 arquivos, 2 MB por arquivo e 4 MB no total.
        </Typography>
      )}
      {error && (
        <Alert severity="error" onClose={() => setError("")}>
          {error}
        </Alert>
      )}
    </Stack>
  );
}

// Somente HTML já filtrado pelo serviço ou produzido pelas ferramentas do editor.
// A colagem de conteúdo externo é feita como texto para não carregar código ou imagens de terceiros.
function showVariables(editor: HTMLElement, html: string) {
  const fragment = document.createElement("template");
  fragment.innerHTML = html;
  const walker = document.createTreeWalker(fragment.content, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  for (const text of nodes) {
    const pieces = text.data.split(variablePattern);
    if (pieces.length <= 1) continue;
    text.replaceWith(
      ...pieces.map((piece, i) => {
        if (i % 2 === 0) return piece;
        const token = document.createElement("span");
        token.contentEditable = "false";
        token.dataset.variable = piece.toUpperCase();
        token.textContent = fieldLabel(token.dataset.variable);
        return token;
      }),
    );
  }
  editor.replaceChildren(fragment.content);
}
function restoreVariables(copy: HTMLElement | DocumentFragment) {
  copy
    .querySelectorAll<HTMLElement>("[data-variable]")
    .forEach((span) => span.replaceWith("{" + span.dataset.variable + "}"));
}
function readHtml(editor: HTMLElement) {
  const copy = editor.cloneNode(true) as HTMLElement;
  restoreVariables(copy);
  return copy.innerHTML;
}

const tools: [string, string, LucideIcon][] = [
  ["bold", "Negrito", Bold],
  ["italic", "Itálico", Italic],
  ["underline", "Sublinhado", Underline],
  ["insertUnorderedList", "Lista", List],
  ["insertOrderedList", "Lista numerada", ListOrdered],
  ["justifyLeft", "Alinhar à esquerda", AlignLeft],
  ["justifyCenter", "Centralizar", AlignCenter],
  ["justifyRight", "Alinhar à direita", AlignRight],
];
type Insert = "link" | "image" | "table";
const insertTitle = { link: "Inserir link", image: "Inserir imagem", table: "Inserir tabela" };

export function RichEditor({
  html,
  onChange,
  variables = true,
  disabled = false,
}: {
  html: string;
  onChange: (html: string) => void;
  variables?: boolean;
  disabled?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLDivElement>(null);
  const previous = useRef<string | undefined>(undefined);
  const selection = useRef<Range | null>(null);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [insert, setInsert] = useState<Insert | null>(null);
  const pendingInsert = useRef("");
  const [url, setUrl] = useState(""),
    [label, setLabel] = useState("");
  const [rows, setRows] = useState(2),
    [columns, setColumns] = useState(2);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!input.current || html === previous.current) return;
    previous.current = html;
    selection.current = null;
    showVariables(input.current, html);
  }, [html]);
  function remember() {
    const sel = window.getSelection();
    if (sel?.rangeCount && input.current?.contains(sel.getRangeAt(0).commonAncestorContainer))
      selection.current = sel.getRangeAt(0).cloneRange();
  }
  function publish() {
    if (!input.current) return;
    const next = readHtml(input.current);
    if (previous.current !== next) {
      previous.current = next;
      onChange(next);
    }
    remember();
  }
  function format(command: string, value?: string) {
    const editor = input.current;
    if (!editor || disabled) return;
    const saved = selection.current;
    editor.focus();
    const sel = window.getSelection();
    if (sel) {
      const range =
        saved && editor.contains(saved.commonAncestorContainer) ? saved : document.createRange();
      if (range !== saved) {
        range.selectNodeContents(editor);
        range.collapse(false);
      }
      sel.removeAllRanges();
      sel.addRange(range);
    }
    // Os comandos nativos mantêm a pilha de desfazer da área de edição.
    document.execCommand(command, false, value);
    // O Chromium pode deixar o cursor dentro do marcador não editável recém-inserido.
    const token = sel?.focusNode?.parentElement?.closest("[data-variable]");
    if (sel?.isCollapsed && token && editor.contains(token)) {
      const range = document.createRange();
      range.setStartAfter(token);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    }
    publish();
  }
  function openInsert(mode: Insert) {
    remember();
    setInsert(mode);
    setUrl("");
    setError("");
    const fragment = mode === "link" ? selection.current?.cloneContents() : null;
    if (fragment) restoreVariables(fragment);
    setLabel(fragment?.textContent || "");
  }
  function applyInsert() {
    let snippet = "";
    if (insert === "table") {
      if (![rows, columns].every((n) => Number.isInteger(n) && n > 0 && n <= 12))
        return setError("Escolha de 1 a 12 linhas e colunas.");
      snippet =
        '<table border="1" cellpadding="5" cellspacing="0"><tbody>' +
        ("<tr>" + "<td><br></td>".repeat(columns) + "</tr>").repeat(rows) +
        "</tbody></table><p><br></p>";
    } else {
      let address: URL;
      try {
        address = new URL(url.trim());
      } catch {
        return setError("Informe um endereço completo.");
      }
      if (
        !(insert === "image" ? ["https:"] : ["https:", "http:", "mailto:"]).includes(
          address.protocol,
        ) ||
        address.password ||
        address.username
      )
        return setError(
          insert === "image"
            ? "A imagem deve estar hospedada em HTTPS."
            : "Use HTTP, HTTPS ou mailto.",
        );
      const src = escapeHtml(address.href),
        description = escapeHtml(label.trim());
      snippet =
        insert === "image"
          ? '<img src="' + src + '" alt="' + description + '">'
          : '<a href="' + src + '">' + (description || src) + "</a>";
      if (insert === "link" && description.includes("{")) {
        const fragment = document.createElement("div");
        showVariables(fragment, snippet);
        snippet = fragment.innerHTML;
      }
    }
    pendingInsert.current = snippet;
    setInsert(null);
  }
  function tool(name: string, Icon: LucideIcon, action: () => void) {
    return (
      <Tooltip key={name} title={name}>
        <IconButton
          size="small"
          aria-label={name}
          onMouseDown={(e) => e.preventDefault()}
          onClick={action}
        >
          <Icon size={17} strokeWidth={1.9} />
        </IconButton>
      </Tooltip>
    );
  }
  const select = (name: string, command: string, options: string[]) => (
    <select
      aria-label={name}
      value=""
      onChange={(e) => format(command, e.target.value)}
      style={{
        fontSize: 13,
        color: "inherit",
        background: "transparent",
        height: 32,
        borderRadius: 6,
        border: "1px solid var(--ip-border,#aaa)",
      }}
    >
      <option disabled value="">
        {name}
      </option>
      {options.map((opt, i) => (
        <option key={opt} value={command === "fontSize" ? String(i + 1) : opt}>
          {opt}
        </option>
      ))}
    </select>
  );
  return (
    <Stack gap={0.5} minWidth={0}>
      <Typography component="label" id={id} variant="subtitle2">
        Mensagem
      </Typography>
      <Box sx={{ ...panel, overflow: "hidden", "&:focus-within": { borderColor: "primary.main" } }}>
        {!disabled && (
          <Stack
            direction="row"
            flexWrap="wrap"
            role="group"
            aria-label="Formatação da mensagem"
            alignItems="center"
            gap={0.25}
            sx={{ p: 0.5, borderBottom: 1, borderColor: "divider" }}
          >
            {tools.map(([command, name, Icon]) => tool(name, Icon, () => format(command)))}
            {tool(insertTitle.link, Link2, () => openInsert("link"))}
            {tool(insertTitle.image, ImagePlus, () => openInsert("image"))}
            {tool("Mais opções de formatação", Ellipsis, () => setExpanded(!expanded))}
            {variables && (
              <Button
                size="small"
                sx={{ ml: "auto" }}
                startIcon={<Braces size={16} />}
                endIcon={<ChevronDown size={14} />}
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => setMenu(e.currentTarget)}
              >
                Variável
              </Button>
            )}
            {expanded && (
              <Stack
                direction="row"
                gap={1}
                sx={{ width: "100%", p: 0.5 }}
                flexWrap="wrap"
                alignItems="center"
              >
                {select("Fonte", "fontName", [
                  "Arial",
                  "Verdana",
                  "Georgia",
                  "Times New Roman",
                  "Tahoma",
                  "Courier New",
                ])}
                {select("Tamanho", "fontSize", [
                  "Mínimo",
                  "Pequeno",
                  "Normal",
                  "Grande",
                  "Muito grande",
                  "Título",
                  "Destaque",
                ])}
                <input
                  type="color"
                  aria-label="Cor do texto"
                  title="Cor do texto"
                  defaultValue="#68488d"
                  onChange={(e) => format("foreColor", e.target.value)}
                />
                {tool(insertTitle.table, Table2, () => openInsert("table"))}
                {tool("Remover link", Unlink, () => format("unlink"))}
                {tool("Remover formatação", RemoveFormatting, () => format("removeFormat"))}
              </Stack>
            )}
          </Stack>
        )}
        <Box
          ref={input}
          contentEditable={!disabled}
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-labelledby={id}
          aria-readonly={disabled}
          onInput={publish}
          onKeyUp={remember}
          onMouseUp={remember}
          onBlur={remember}
          onDrop={(e) => e.preventDefault()}
          onPaste={(e) => {
            e.preventDefault();
            remember();
            format("insertText", e.clipboardData.getData("text/plain"));
          }}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a")) e.preventDefault();
          }}
          sx={{
            p: 2,
            minHeight: 188,
            maxHeight: 420,
            overflow: "auto",
            bgcolor: "#fff",
            color: "#23232d",
            font: "15px/1.55 Arial, sans-serif",
            outline: 0,
            overflowWrap: "anywhere",
            "& p": { my: 1 },
            "& a": { color: "#0759ae", textDecoration: "underline" },
            "& img": { maxWidth: "100%" },
            "& table": { borderCollapse: "collapse", maxWidth: "100%" },
            "& td, & th": { p: 0.75, border: "1px solid #b9bdc4" },
            "& ul, & ol": { pl: 3 },
            "& ul": { listStyle: "disc" },
            "& ol": { listStyle: "decimal" },
            "& [data-variable]": {
              font: "500 13px/1.6 system-ui",
              color: "#543179",
              background: "#eee7f6",
              px: 0.5,
              py: 0.25,
              borderRadius: "5px",
            },
            "&:empty:before": {
              content: '"Escreva sua mensagem…"',
              color: "#76717b",
              pointerEvents: "none",
            },
          }}
        />
      </Box>
      <Menu open={!!menu} anchorEl={menu} onClose={() => setMenu(null)} disableRestoreFocus>
        {Object.entries(fields).map(([key, name]) => (
          <MenuItem
            key={key}
            onClick={() => {
              setMenu(null);
              format(
                "insertHTML",
                '<span contenteditable="false" data-variable="' + key + '">' + name + "</span>",
              );
            }}
          >
            {name}
          </MenuItem>
        ))}
      </Menu>
      <Dialog
        open={!!insert}
        onClose={() => setInsert(null)}
        disableRestoreFocus
        fullWidth
        maxWidth="xs"
        slotProps={{
          transition: {
            onExited: () => {
              // A janela contém campos de texto. Devolva o foco ao editor antes de inserir na seleção original.
              if (pendingInsert.current) format("insertHTML", pendingInsert.current);
              pendingInsert.current = "";
            },
          },
        }}
      >
        <DialogTitle>{insert && insertTitle[insert]}</DialogTitle>
        <DialogContent>
          <Stack gap={2} pt={1}>
            {insert === "table" ? (
              <>
                <TextField
                  size="small"
                  label="Linhas"
                  type="number"
                  value={rows}
                  onChange={(e) => setRows(Number(e.target.value))}
                />
                <TextField
                  size="small"
                  label="Colunas"
                  type="number"
                  value={columns}
                  onChange={(e) => setColumns(Number(e.target.value))}
                />
              </>
            ) : (
              <>
                <TextField
                  size="small"
                  autoFocus
                  label={insert === "link" ? "Endereço do link" : "Endereço HTTPS da imagem"}
                  placeholder="https://"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                />
                <TextField
                  size="small"
                  label={insert === "link" ? "Texto do link" : "Descrição da imagem"}
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
              </>
            )}
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setInsert(null)}>Cancelar</Button>
          <Button variant="contained" onClick={applyInsert}>
            Inserir
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
