import { forwardRef, useEffect, useState, type ComponentProps } from "react";

const routeEvent = "monitor-test:navigate";
let currentPath = sessionStorage.getItem("monitor-test:path") || "/tenant-a/monitor";
history.replaceState({ monitorPath: currentPath }, "", location.href);
function changePath(path: string, replace = false) {
  currentPath = path;
  sessionStorage.setItem("monitor-test:path", path);
  history[replace ? "replaceState" : "pushState"]({ monitorPath: path }, "", location.href);
  window.dispatchEvent(new Event(routeEvent));
}
export function navigate(path: string) { changePath(path); }
window.addEventListener("popstate", (event) => {
  currentPath = event.state?.monitorPath || "/tenant-a/monitor";
  sessionStorage.setItem("monitor-test:path", currentPath);
  window.dispatchEvent(new Event(routeEvent));
});
const router = { replace: (path: string) => changePath(path, true), push: navigate };
export function useRouter() { return router; }
export function usePathname() {
  const [pathname, setPathname] = useState(currentPath);
  useEffect(() => {
    const sync = () => setPathname(currentPath);
    window.addEventListener(routeEvent, sync);
    return () => window.removeEventListener(routeEvent, sync);
  }, []);
  return pathname.split("?")[0];
}
export const TestLink = forwardRef<
  HTMLAnchorElement,
  ComponentProps<"a"> & { href: string; prefetch?: boolean }
>(function TestLink({ href, onClick, prefetch: _prefetch, ...props }, ref) {
  return (
    <a
      {...props}
      href={href}
      ref={ref}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented && !event.ctrlKey && !event.metaKey) {
          event.preventDefault();
          navigate(href);
        }
      }}
    />
  );
});
export function TestImage({
  src,
  alt,
  priority: _priority,
  ...props
}: Omit<ComponentProps<"img">, "src"> & { src: string | { src: string }; priority?: boolean }) {
  return <img {...props} src={typeof src === "string" ? src : src.src} alt={alt} />;
}

export function useSearchParams() {
  usePathname();
  return new URLSearchParams(currentPath.split("?")[1] ?? "");
}
