import { forwardRef, type ComponentProps } from "react";

type LinkProps = ComponentProps<"a"> & { onNavigate?: () => void };

export default forwardRef<HTMLAnchorElement, LinkProps>(function Link(
  { onNavigate, onClick, ...props },
  ref,
) {
  return (
    <a
      {...props}
      ref={ref}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented && !event.ctrlKey && !event.metaKey) onNavigate?.();
      }}
    />
  );
});
