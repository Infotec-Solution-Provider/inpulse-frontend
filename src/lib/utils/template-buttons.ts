import type { MessageTemplate } from "@/app/(private)/[instance]/whatsapp-context";

export interface TemplateButton {
  index: number;
  label: string;
  destination: string;
  dynamic: boolean;
}

export function templateButtons(template: MessageTemplate | null): TemplateButton[] {
  return componentButtons(template?.source === "waba" && template.raw?.components);
}

function componentButtons(components: unknown): TemplateButton[] {
  if (!Array.isArray(components)) return [];
  const buttons: unknown = components.find((item) => item?.type === "BUTTONS")?.buttons;
  if (!Array.isArray(buttons)) return [];
  return buttons.flatMap((button, index) => {
    if (typeof button?.text !== "string") return [];
    const url = button.type === "URL" && typeof button.url === "string" ? button.url : "";
    const phone = button.type === "PHONE_NUMBER" ? String(button.phone_number || "") : "";
    return [{ index, label: button.text, destination: url || phone, dynamic: url.includes("{{") }];
  });
}

export function templateCards(template: MessageTemplate | null) {
  const components: unknown = template?.source === "waba" && template.raw?.components;
  const cards: unknown = Array.isArray(components) && components.find((item) => item?.type === "CAROUSEL")?.cards;
  if (!Array.isArray(cards)) return [];
  return cards.map((card, index) => {
    const parts = Array.isArray(card?.components) ? card.components as Array<{ type: string; format?: string; text?: string }> : [];
    const body = parts.find((item) => item.type === "BODY")?.text ?? "";
    const format = parts.find((item) => item.type === "HEADER")?.format;
    const positions = [...new Set(Array.from(body.matchAll(/\{\{([1-9]\d*)\}\}/g), (match) => Number(match[1])))].sort((a, b) => a - b);
    return { index, body, format, positions, buttons: componentButtons(parts) };
  });
}

type Cards = ReturnType<typeof templateCards>;

export function cardSendValues(cards: Cards, values: Record<string, string>) {
  return cards.map(({ index, positions, buttons }) => ({
    mediaId: values[`card:${index}:media`]?.trim() ?? "",
    bodyValues: positions.map((position) => values[`card:${index}:body:${position}`]?.trim() ?? ""),
    urlValues: Object.fromEntries(buttons.filter((item) => item.dynamic)
      .map((button) => [button.index, values[`card:${index}:url:${button.index}`]?.trim() ?? ""])),
  }));
}

export function completeCards(cards: Cards, values: Record<string, string>) {
  if (!cards.length) return true;
  return cards.length >= 2 && cards.length <= 10 && cardSendValues(cards, values).every((input, i) =>
    /^[1-9]\d{0,31}$/.test(input.mediaId) && input.bodyValues.every(Boolean) &&
    cards[i].buttons.every((button) => !button.dynamic || previewButtonDestination(button, input.urlValues[button.index])),
  );
}

export function previewButtonDestination(button: TemplateButton, value?: string) {
  if (!button.dynamic) return button.destination;
  const suffix = value?.trim();
  if (!suffix || suffix === "." || suffix === "..") return "";
  const base = button.destination.replace(/\{\{1\}\}$/, "");
  if (base.includes("{{")) return "";
  try {
    const url = new URL(base + encodeURIComponent(suffix));
    return ["http:", "https:"].includes(url.protocol) && url.origin === new URL(base).origin && url.href.length <= 2000
      ? url.href : "";
  } catch {
    return "";
  }
}
