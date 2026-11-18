import { createContext, useContext } from "react";
import type { User } from "../../src/lib/sdk-local";

export const InternalChatContext = createContext<{ users: User[] }>({ users: [] });

export default function useInternalChatContext() {
  return useContext(InternalChatContext);
}
