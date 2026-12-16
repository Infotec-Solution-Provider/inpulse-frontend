import type { ChatAvatarRefresh } from "@/lib/sdk-local";

const OPEN_DEBOUNCE_MS = 150;
const FIRST_RETRY_MS = 1_000;
const MAX_RETRY_DELAY_MS = 15_000;
const MAX_ATTEMPTS = 4;

export function watchChatAvatar(
  refresh: (signal: AbortSignal) => Promise<ChatAvatarRefresh>,
  onAvatar: (result: ChatAvatarRefresh) => void,
) {
  const controller = new AbortController();
  let attempts = 0;
  let timer = setTimeout(() => void check(), OPEN_DEBOUNCE_MS);

  async function check() {
    attempts++;
    try {
      const result = await refresh(controller.signal);
      if (controller.signal.aborted) return;

      if (result.status !== "pending" || result.avatarUrl || result.avatarOriginalAvailable !== undefined) {
        onAvatar(result);
      }
      if (result.status !== "pending" || attempts >= MAX_ATTEMPTS) return;

      const delay = Math.max(FIRST_RETRY_MS * 2 ** (attempts - 1), result.retryAfterMs ?? 0);
      if (delay <= MAX_RETRY_DELAY_MS) timer = setTimeout(() => void check(), delay);
    } catch {
      // The fallback stays visible if the optional refresh fails.
    }
  }

  return () => {
    clearTimeout(timer);
    controller.abort();
  };
}
