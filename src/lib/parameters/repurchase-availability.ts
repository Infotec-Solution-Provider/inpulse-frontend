import { createContext } from "react";

// null while checking the current session. Only an explicit false enables the legacy toggle.
export const RepurchaseAvailability = createContext<boolean | null>(null);
