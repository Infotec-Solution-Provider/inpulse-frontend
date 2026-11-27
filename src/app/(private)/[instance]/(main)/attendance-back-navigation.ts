import { useEffect, useRef } from "react";

export function useAttendanceBackNavigation(
  workspaceOpen: boolean,
  closeWorkspace: () => void,
) {
  const ownsBackEntry = useRef(false);

  useEffect(() => {
    const workspaceEntry = window.history.state?.attendanceWorkspace === true;
    if (!workspaceOpen) {
      // Consume the same history entry whether the operator closes the chat or presses Back.
      if (ownsBackEntry.current && workspaceEntry) window.history.back();
      ownsBackEntry.current = false;
      return;
    }

    if (!workspaceEntry) {
      window.history.pushState({ attendanceWorkspace: true }, "");
    }
    ownsBackEntry.current = true;
    window.addEventListener("popstate", closeWorkspace);
    return () => window.removeEventListener("popstate", closeWorkspace);
  }, [workspaceOpen, closeWorkspace]);
}
