import { create } from "zustand";
import { API_BASE_URL, CHAT_TIMEOUT_MS } from "@/constants/api";
import { COLOR_SEASONS } from "@/data/colorSeasons";
import { isOwned } from "@/data/wardrobe";
import { authHeaders } from "./authToken";
import { useWardrobe } from "./useWardrobe";

/**
 * The conversation with the stylist (POST /chat, see service/chat.py).
 *
 * Kept in memory only: it is not saved on the phone or synced, so it is gone
 * when the app closes. The wardrobe goes up as words with every message, never
 * as photographs.
 */

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  /** Wardrobe pieces an answer recommends. */
  itemIds?: string[];
}

interface ChatState {
  messages: ChatMessage[];
  sending: boolean;
  /** Why the last question has no answer. */
  error: string | null;
  send: (text: string) => Promise<void>;
  /** Ask again after a failure, without retyping. */
  retry: () => Promise<void>;
  reset: () => void;
}

export const MAX_QUESTION = 500;
// The service refuses more than these (see service/models.py).
const HISTORY = 12;
const MAX_PIECES = 300;

/** Counts resets, so an answer asked for by one account cannot reach the next. */
let session = 0;
let sequence = 0;

const nextId = () => `message-${(sequence += 1)}`;
const clip = (text: string, length = 80) => text.slice(0, length);

/** A failure with something useful to tell the person. */
class ChatError extends Error {}

/** The short technical cause, for a message someone may need to report. */
const reason = (err: unknown) => clip(err instanceof Error ? err.message : String(err), 120);

function explain(status: number): string {
  if (status === 401) return "Your sign-in was not accepted. Sign out, sign in again and retry.";
  if (status === 429) return "The stylist is busy right now. Wait a moment and try again.";
  if (status === 503) return "The stylist is not set up yet. Check the keys in service/.env.";
  return "The stylist could not answer that. Try again.";
}

async function ask(messages: ChatMessage[]): Promise<{ reply: string; itemIds: string[] }> {
  if (!API_BASE_URL) throw new ChatError("No service address is configured.");

  const { items, profile } = useWardrobe.getState();
  const season = profile.colorSeason ? COLOR_SEASONS[profile.colorSeason] : undefined;

  // Built before the request, so that a fault in here is not mistaken for a
  // network one.
  const headers = { "Content-Type": "application/json", ...(await authHeaders()) };
  const body = JSON.stringify({
    messages: messages.slice(-HISTORY).map(({ role, text }) => ({ role, text })),
    wardrobe: items.filter(isOwned).slice(0, MAX_PIECES).map((item) => ({
      id: item.id,
      name: clip(item.name),
      brand: item.brand ? clip(item.brand) : undefined,
      category: item.category,
      colorName: clip(item.colorName, 40),
      occasions: item.occasions,
      favorite: item.favorite,
    })),
    season: season ? { name: season.name, suits: season.compatibleColorNames } : undefined,
    styleTags: profile.styleTags.slice(0, 30),
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE_URL}/chat`, {
      method: "POST",
      headers,
      body,
      signal: controller.signal,
    }).catch((err) => {
      if (controller.signal.aborted) throw new ChatError("The stylist took too long to answer. Try again.");
      throw new ChatError(
        `Could not reach the stylist. Check the service is running and your phone is on the same Wi-Fi. (${reason(err)})`
      );
    });

    if (!response.ok) throw new ChatError(explain(response.status));

    const data = await response.json();
    if (typeof data?.reply !== "string" || !data.reply) throw new ChatError(explain(502));

    return {
      reply: data.reply,
      itemIds: Array.isArray(data.itemIds)
        ? data.itemIds.filter((id: unknown): id is string => typeof id === "string")
        : [],
    };
  } finally {
    clearTimeout(timeout);
  }
}

export const useChat = create<ChatState>()((set, get) => {
  /** Get an answer to whatever is at the end of the conversation. */
  const answer = async () => {
    const startedIn = session;
    set({ sending: true, error: null });

    try {
      const { reply, itemIds } = await ask(get().messages);
      if (session !== startedIn) return;
      set((state) => ({
        sending: false,
        messages: [...state.messages, { id: nextId(), role: "assistant", text: reply, itemIds }],
      }));
    } catch (err) {
      if (session !== startedIn) return;
      console.warn("[stylist] the chat did not answer:", err);
      set({
        sending: false,
        error: err instanceof ChatError ? err.message : `Something went wrong in the app: ${reason(err)}`,
      });
    }
  };

  return {
    messages: [],
    sending: false,
    error: null,
    send: async (text) => {
      const question = text.trim().slice(0, MAX_QUESTION);
      if (!question || get().sending) return;
      set((state) => ({ messages: [...state.messages, { id: nextId(), role: "user", text: question }] }));
      await answer();
    },
    retry: async () => {
      const last = get().messages.at(-1);
      if (get().sending || last?.role !== "user") return;
      await answer();
    },
    reset: () => {
      session += 1;
      set({ messages: [], sending: false, error: null });
    },
  };
});

// A conversation names one person's clothes, so it ends with their session.
useWardrobe.subscribe((state, previous) => {
  if (previous.ownerId && state.ownerId !== previous.ownerId) useChat.getState().reset();
});
