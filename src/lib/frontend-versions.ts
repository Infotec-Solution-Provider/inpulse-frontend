/** Absolute document links cross applications; Next Link would retain this app's basePath. */
export function frontendVersionHref(instance: string, version: "legacy" | "new"): string {
  const tenant = encodeURIComponent(instance);
  return `${version === "new" ? "/nova" : ""}/${tenant}`;
}

export const frontendBasePath = process.env.NEXT_PUBLIC_FRONTEND_BASE_PATH || "";

export const newFrontendAvailable = frontendBasePath === "/nova" ||
  process.env.NEXT_PUBLIC_NEW_FRONTEND_ENABLED === "true";

export function frontendRecordHref(path: string): string {
  return newFrontendAvailable ? "/nova" + path : path;
}

export function frontendAssetPath(path: string): string {
  return `${frontendBasePath}${path}`;
}

export function frontendNavigationPath(path: string): string {
  return frontendBasePath && path.startsWith(`${frontendBasePath}/`) ? path.slice(frontendBasePath.length) : path;
}
