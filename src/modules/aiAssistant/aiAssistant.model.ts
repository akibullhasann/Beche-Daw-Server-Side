// One message in the chat window.
export interface ChatMessage {
  role: "user" | "assistant";
  text: string;
}

// Safe listing details for the cards under a reply (no seller details).
export interface ChatListing {
  id: string;
  title: string;
  price: number;
  condition: string;
  location: string;
  image: string | null;
}

export type ChatResult =
  | { ok: true; reply: string; listings: ChatListing[] }
  | { ok: false; status: 400 | 429; error: string };
