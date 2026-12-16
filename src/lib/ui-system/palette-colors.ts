function rgb(hex: string): [number, number, number] {
  const color = Number.parseInt(hex.slice(1), 16);
  return [color >> 16, (color >> 8) & 255, color & 255];
}

export function mix(first: string, second: string, weight: number): string {
  const next = rgb(second);
  const blended = rgb(first).map((channel, index) =>
    Math.round(channel + (next[index] - channel) * weight).toString(16).padStart(2, "0"),
  );
  return `#${blended.join("")}`;
}

export function luminance(color: string): number {
  const [red, green, blue] = rgb(color).map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return red * 0.2126 + green * 0.7152 + blue * 0.0722;
}
