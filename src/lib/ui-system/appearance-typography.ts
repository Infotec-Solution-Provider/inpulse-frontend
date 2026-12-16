export const DEFAULT_UI_FONT = "default";

export const UI_FONTS = {
  default: { label: "Padrão do CRM", family: null },
  "plus-jakarta-sans": { label: "Plus Jakarta Sans", family: '"Plus Jakarta Sans", system-ui, sans-serif' },
  "dm-sans": { label: "DM Sans", family: '"DM Sans", system-ui, sans-serif' },
  geist: { label: "Geist", family: '"Geist", system-ui, sans-serif' },
  "source-sans-3": { label: "Source Sans 3", family: '"Source Sans 3", system-ui, sans-serif' },
  "atkinson-hyperlegible-next": {
    label: "Atkinson Hyperlegible Next",
    family: '"Atkinson Hyperlegible Next", system-ui, sans-serif',
  },
  system: { label: "Fonte do sistema", family: "system-ui, sans-serif", legacy: true },
  arial: { label: "Arial", family: "Arial, Helvetica, sans-serif", legacy: true },
  verdana: { label: "Verdana", family: "Verdana, Geneva, sans-serif", legacy: true },
  georgia: { label: "Georgia", family: 'Georgia, "Times New Roman", serif', legacy: true },
  monospace: { label: "Monoespaçada", family: 'ui-monospace, Consolas, "Liberation Mono", monospace', legacy: true },
} as const;

export type UiFont = keyof typeof UI_FONTS;
export const SELECTABLE_UI_FONTS = (Object.keys(UI_FONTS) as UiFont[]).filter(
  (font) => !("legacy" in UI_FONTS[font]),
);

export interface AppearanceTypography {
  font: UiFont;
  textColor: string | null;
}

export function readUiFont(value: string | null): UiFont {
  return value !== null && Object.hasOwn(UI_FONTS, value) ? (value as UiFont) : DEFAULT_UI_FONT;
}

export function getUiFontFamily(font: UiFont, fallback: string): string {
  return UI_FONTS[font].family ?? fallback;
}
