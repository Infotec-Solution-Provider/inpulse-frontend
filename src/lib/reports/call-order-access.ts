export function canAccessCallOrder(instance: string): boolean {
  return process.env.NEXT_PUBLIC_HOMOLOG_LEGACY_FEATURE_ACCESS !== "true" ||
    ["homolog", "suprimaxxi", "infotec"].includes(instance);
}
