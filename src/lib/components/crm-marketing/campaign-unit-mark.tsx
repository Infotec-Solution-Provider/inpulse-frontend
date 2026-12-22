import { Box } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { CircleDot, Hexagon, Layers, Mountain, Waves, Blocks } from "lucide-react";

const marks = [
  [Mountain, "#8059b5"],
  [Layers, "#16837a"],
  [Waves, "#4267af"],
  [Blocks, "#b75b2e"],
  [Hexagon, "#ac4b7b"],
  [CircleDot, "#627e1f"],
] as const;

export function UnitMark({ code, size = 32 }: { code: number; size?: number }) {
  const [Icon, color] = marks[Math.abs(code - 1) % marks.length] ?? marks[0];
  return (
    <Box
      aria-hidden="true"
      component="span"
      sx={(theme) => ({
        width: size,
        height: size,
        display: "inline-grid",
        placeItems: "center",
        borderRadius: "28%",
        flexShrink: 0,
        bgcolor: alpha(color, 0.14),
        color: theme.palette.mode === "dark" ? `color-mix(in srgb, ${color} 52%, white)` : color,
      })}
    >
      <Icon size={Math.round(size * 0.63)} strokeWidth={2.1} />
    </Box>
  );
}
