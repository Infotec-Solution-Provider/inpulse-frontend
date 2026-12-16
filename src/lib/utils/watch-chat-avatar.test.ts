import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatAvatarRefresh } from "@/lib/sdk-local";
import { watchChatAvatar } from "./watch-chat-avatar";

describe("watchChatAvatar", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("uses a pending cached photo immediately and honors the retry delay", async () => {
    const refresh = vi.fn<(signal: AbortSignal) => Promise<ChatAvatarRefresh>>()
      .mockResolvedValueOnce({ status: "pending", avatarUrl: "https://crm.test/previous", retryAfterMs: 3_000 })
      .mockResolvedValueOnce({ status: "available", avatarUrl: "https://crm.test/latest" });
    const onAvatar = vi.fn();
    watchChatAvatar(refresh, onAvatar);

    await vi.advanceTimersByTimeAsync(150);
    expect(onAvatar).toHaveBeenLastCalledWith(expect.objectContaining({ avatarUrl: "https://crm.test/previous" }));
    await vi.advanceTimersByTimeAsync(2_999);
    expect(refresh).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(onAvatar).toHaveBeenLastCalledWith(expect.objectContaining({ avatarUrl: "https://crm.test/latest" }));
    await vi.runAllTimersAsync();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("limits pending checks without clearing the cached photo during a refresh", async () => {
    const refresh = vi.fn().mockResolvedValue({ status: "pending", avatarUrl: null });
    const onAvatarUrl = vi.fn();
    watchChatAvatar(refresh, onAvatarUrl);

    await vi.runAllTimersAsync();
    expect(refresh).toHaveBeenCalledTimes(4);
    expect(onAvatarUrl).not.toHaveBeenCalled();
  });

  it("shows the fallback when the server says the photo is unavailable", async () => {
    const refresh = vi.fn().mockResolvedValue({ status: "unavailable", avatarUrl: null });
    const onAvatarUrl = vi.fn();
    watchChatAvatar(refresh, onAvatarUrl);

    await vi.runAllTimersAsync();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(onAvatarUrl).toHaveBeenCalledWith({ status: "unavailable", avatarUrl: null });
  });

  it("reports original availability with no thumbnail while refreshing", async () => {
    const pending: ChatAvatarRefresh = {
      status: "pending",
      avatarUrl: null,
      avatarOriginalAvailable: true,
    };
    const refresh = vi.fn().mockResolvedValue(pending);
    const onAvatar = vi.fn();
    const stop = watchChatAvatar(refresh, onAvatar);

    await vi.advanceTimersByTimeAsync(150);
    expect(onAvatar).toHaveBeenCalledExactlyOnceWith(pending);
    stop();
  });

  it("skips a request when the user switches chats quickly", async () => {
    const refresh = vi.fn();
    const stop = watchChatAvatar(refresh, vi.fn());
    stop();

    await vi.runAllTimersAsync();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("ignores an old chat response even if it resolves after abort", async () => {
    let complete!: (result: ChatAvatarRefresh) => void;
    const request = new Promise<ChatAvatarRefresh>((resolve) => { complete = resolve; });
    const refresh = vi.fn((_signal: AbortSignal) => request);
    const onAvatarUrl = vi.fn();
    const stop = watchChatAvatar(refresh, onAvatarUrl);

    await vi.advanceTimersByTimeAsync(150);
    stop();
    expect(refresh.mock.calls[0][0].aborted).toBe(true);
    complete({ status: "pending", avatarUrl: "https://crm.test/old-chat" });
    await vi.runAllTimersAsync();
    expect(onAvatarUrl).not.toHaveBeenCalled();
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
