"use client";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  Box,
  Button,
  IconButton,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
} from "@mui/material";
import {
  ArrowDown,
  ArrowUp,
  ChevronsDown,
  ChevronsUp,
  GripVertical,
  Search,
  X,
} from "lucide-react";
import { useRef, useState } from "react";

export interface VisualOrderItem {
  id: number | string;
  name: string | null;
  uf?: string | null;
  paused?: boolean;
  validUf?: boolean;
  showId?: boolean;
}
export function moveOrder<T>(items: T[], from: number, to: number): T[] {
  if (from < 0 || from >= items.length || to < 0 || to >= items.length || from === to) return items;
  const result = [...items];
  const [item] = result.splice(from, 1);
  result.splice(to, 0, item);
  return result;
}
const viewport = 432;
const searchable = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .trim();
function OrderRow({
  item,
  index,
  count,
  rowHeight,
  disabled,
  highlighted,
  move,
  remove,
}: {
  item: VisualOrderItem;
  index: number;
  count: number;
  rowHeight: number;
  disabled: boolean;
  highlighted: boolean;
  move: (from: number, to: number) => void;
  remove?: (id: VisualOrderItem["id"]) => void;
}) {
  const id = String(item.id);
  const drag = useDraggable({ id, disabled: disabled || count < 2 }),
    drop = useDroppable({ id, disabled: disabled || count < 2 });
  const label = `${item.name ?? "Sem nome"}${item.uf !== undefined ? ` — ${item.uf ?? "Sem UF"}` : ""}`;
  return (
    <Box
      role="listitem"
      aria-posinset={index + 1}
      aria-setsize={count}
      ref={(node: HTMLDivElement | null) => {
        drag.setNodeRef(node);
        drop.setNodeRef(node);
      }}
      sx={{
        position: "absolute",
        top: index * rowHeight,
        height: rowHeight - 4,
        left: 0,
        right: 0,
        border: "1px solid",
        borderColor: highlighted || drop.isOver ? "primary.main" : "divider",
        borderRadius: 2,
        bgcolor: highlighted ? "action.selected" : "background.paper",
        opacity: drag.isDragging ? 0.4 : 1,
        px: { xs: 0.25, sm: 1 },
        display: "flex",
        alignItems: "center",
        gap: 0.5,
      }}
    >
      {count > 1 && (
        <IconButton
          {...drag.listeners}
          {...drag.attributes}
          ref={drag.setActivatorNodeRef}
          disabled={disabled}
          size="small"
          aria-label={`Mover ${label}. Alt mais setas para ordenar`}
          title="Arraste ou use Alt + ↑ ou ↓. Alt + Home ou End move para o início ou o fim."
          data-order-handle={id}
          sx={{
            touchAction: "none",
            cursor: "grab",
            minWidth: 32,
            minHeight: 44,
            color: "text.secondary",
          }}
          onKeyDown={(event) => {
            if (!event.altKey || !["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key))
              return;
            event.preventDefault();
            move(
              index,
              event.key === "Home"
                ? 0
                : event.key === "End"
                  ? count - 1
                  : index + (event.key === "ArrowUp" ? -1 : 1),
            );
          }}
        >
          <GripVertical size={18} />
        </IconButton>
      )}
      <Typography
        variant="body2"
        color="text.secondary"
        fontWeight={600}
        sx={{ minWidth: "2ch", textAlign: "center", fontVariantNumeric: "tabular-nums", mr: 0.5 }}
      >
        {index + 1}
      </Typography>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography
          variant="body2"
          fontWeight={600}
          title={label}
          sx={{
            overflow: "hidden",
            overflowWrap: "anywhere",
            display: "-webkit-box",
            WebkitBoxOrient: "vertical",
            WebkitLineClamp: rowHeight > 64 ? 2 : 1,
          }}
        >
          {label}
        </Typography>
        {(item.showId !== false || item.paused || item.validUf === false) && (
          <Typography component="div" variant="caption" noWrap color="text.secondary">
            {[
              item.showId !== false && `#${item.id}`,
              item.paused && "Pausada",
              item.validUf === false && "UF inválida",
            ]
              .filter(Boolean)
              .join(" · ")}
          </Typography>
        )}
      </Box>
      {count > 1 && (
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: rowHeight > 64 ? "repeat(2, 34px)" : "repeat(4, 36px)",
          }}
        >
          {[
            ["Início", 0, ChevronsUp],
            ["Subir", index - 1, ArrowUp],
            ["Fim", count - 1, ChevronsDown],
            ["Descer", index + 1, ArrowDown],
          ].map(([action, target, Icon]) => {
            const Component = Icon as typeof ArrowUp;
            return (
              <IconButton
                key={String(action)}
                size="small"
                aria-label={`${action} ${label}`}
                title={String(action)}
                disabled={
                  disabled ||
                  Number(target) < 0 ||
                  Number(target) >= count ||
                  Number(target) === index
                }
                onClick={() => move(index, Number(target))}
                sx={{ minHeight: 36 }}
              >
                <Component size={17} />
              </IconButton>
            );
          })}
        </Box>
      )}
      {remove && (
        <IconButton
          size="small"
          title="Retirar da lista"
          aria-label={`Retirar prioridade de ${label}`}
          disabled={disabled}
          onClick={() => remove(item.id)}
        >
          <X size={18} />
        </IconButton>
      )}
    </Box>
  );
}
export function VisualOrderList({
  items,
  onChange,
  disabled = false,
  onRemove,
  criteria = false,
}: {
  items: VisualOrderItem[];
  onChange: (items: VisualOrderItem[]) => void;
  disabled?: boolean;
  onRemove?: (id: VisualOrderItem["id"]) => void;
  criteria?: boolean;
}) {
  const rowHeight = useMediaQuery("(max-width: 699px)") ? 80 : 60;
  const scroller = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState(0),
    [search, setSearch] = useState(""),
    [highlight, setHighlight] = useState<number | string | null>(null),
    [announcement, announce] = useState(""),
    [dragged, setDragged] = useState<string | null>(null);
  const [announcedPosition, setAnnouncedPosition] = useState(-1);
  const currentAnnouncement = highlight === null || items[announcedPosition]?.id === highlight;
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 5 } }),
  );
  const start = Math.max(0, Math.floor(scroll / rowHeight) - 4),
    end = Math.min(items.length, Math.ceil((scroll + viewport) / rowHeight) + 4);
  function reveal(index: number) {
    scroller.current?.scrollTo({
      top: Math.max(0, index * rowHeight - rowHeight),
      behavior: "instant",
    });
  }
  function move(from: number, to: number) {
    const result = moveOrder(items, from, to);
    if (result === items || disabled) return;
    const item = items[from];
    onChange(result);
    setAnnouncedPosition(to);
    setHighlight(item.id);
    reveal(to);
    announce(`${item.name ?? item.id}: posição ${to + 1} de ${items.length}.`);
    requestAnimationFrame(() =>
      scroller.current
        ?.querySelector<HTMLButtonElement>(`[data-order-handle="${CSS.escape(String(item.id))}"]`)
        ?.focus({ preventScroll: true }),
    );
  }
  function locate() {
    const query = searchable(search);
    const matches = items
      .map((item, index) => ({ item, index }))
      .filter(({ item }) =>
        searchable(`${item.name ?? ""} ${item.id} ${item.uf ?? ""}`).includes(query),
      );
    const current = matches.findIndex((match) => match.item.id === highlight),
      next = matches[(current + 1) % matches.length];
    if (!query || !next) {
      setHighlight(null);
      announce("Nenhum item encontrado.");
      return;
    }
    setAnnouncedPosition(next.index);
    setHighlight(next.item.id);
    reveal(next.index);
    announce(
      `Ocorrência ${((current + 1) % matches.length) + 1} de ${matches.length} · Posição ${next.index + 1}`,
    );
  }
  return (
    <Stack gap={1} minWidth={0}>
      {!criteria && items.length > 1 && (
        <Stack
          component="form"
          direction="row"
          alignItems="center"
          gap={1}
          onSubmit={(event) => {
            event.preventDefault();
            locate();
          }}
        >
          <TextField
            size="small"
            label="Localizar na sequência"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setHighlight(null);
              announce("");
            }}
            sx={{ flex: 1, minWidth: 0, maxWidth: 420 }}
          />
          <Button
            aria-label="Localizar próximo"
            title="Localizar próximo"
            type="submit"
            disabled={!search.trim()}
            sx={{ minWidth: { xs: 38, sm: 64 }, gap: 1 }}
          >
            <Search size={16} />
            <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
              Localizar próximo
            </Box>
          </Button>
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ ml: "auto", whiteSpace: "nowrap" }}
          >
            {items.length} itens
          </Typography>
        </Stack>
      )}
      <Typography
        role="status"
        aria-live="polite"
        variant="caption"
        sx={{ color: currentAnnouncement && announcement ? "text.primary" : "text.secondary" }}
      >
        {(currentAnnouncement && announcement) ||
          (items.length > 1 ? "Arraste pela alça ou use as setas para mudar a posição." : "")}
      </Typography>
      {!items.length && (
        <Typography color="text.secondary">
          {criteria ? "Adicione pelo menos um critério para salvar." : "Nenhum item nesta lista."}
        </Typography>
      )}
      <DndContext
        sensors={sensors}
        onDragStart={(event) => setDragged(String(event.active.id))}
        onDragCancel={() => setDragged(null)}
        onDragEnd={(event) => {
          setDragged(null);
          if (!event.over) return;
          move(
            items.findIndex((item) => String(item.id) === String(event.active.id)),
            items.findIndex((item) => String(item.id) === String(event.over!.id)),
          );
        }}
      >
        <Box
          ref={scroller}
          onScroll={(event) => setScroll(event.currentTarget.scrollTop)}
          role="list"
          aria-label="Sequência completa de prioridades"
          sx={{
            height: criteria
              ? items.length * rowHeight
              : Math.min(viewport, items.length * rowHeight),
            overflow: "auto",
            position: "relative",
            borderRadius: 1,
          }}
        >
          <Box sx={{ height: items.length * rowHeight, position: "relative" }}>
            {items.slice(start, end).map((item, offset) => (
              <OrderRow
                key={item.id}
                item={item}
                index={start + offset}
                count={items.length}
                rowHeight={rowHeight}
                disabled={disabled}
                highlighted={currentAnnouncement && highlight === item.id}
                move={move}
                remove={onRemove}
              />
            ))}
          </Box>
        </Box>
        <DragOverlay>
          {dragged !== null && (
            <Box sx={{ p: 2, bgcolor: "background.paper", boxShadow: 3 }}>
              {items.find((item) => String(item.id) === dragged)?.name ?? dragged}
            </Box>
          )}
        </DragOverlay>
      </DndContext>
    </Stack>
  );
}
