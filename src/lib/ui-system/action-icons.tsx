import type { ActionTone } from "./actions";
import { actionGlyphs } from "./action-glyphs";
import { UiIcon, type UiIconScale } from "./icons";

export type ActionIconName = keyof typeof actionGlyphs;

type ActionIconProps = {
  name: ActionIconName;
  scale?: UiIconScale;
  tone?: ActionTone;
};

/** The control supplies the accessible name and can also supply the action tone. */
export function ActionIcon({ name, scale = "row", tone }: ActionIconProps) {
  return (
    <UiIcon
      icon={actionGlyphs[name]}
      scale={scale}
      className="ip-action-glyph"
      data-action-glyph={name}
      data-action-tone={tone}
    />
  );
}
