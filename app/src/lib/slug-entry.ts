import type { ChatMessage } from "@/components/chat-console";

export function parsePlayerSlug(slug: string): string | null {
  let decoded = slug;
  try { decoded = decodeURIComponent(slug); } catch { /* keep raw */ }
  const name = decoded
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
  return name || null;
}

export function randomSeed(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return (buf[0] & 0x7fffffff) || 1;
}

export function randomPassphrase(): string {
  const buf = new Uint32Array(4);
  crypto.getRandomValues(buf);
  return Array.from(buf, (n) => n.toString(16).padStart(8, "0")).join("");
}

export function slugGreeting(code: string): ChatMessage {
  return {
    role: "god",
    text:
      `A new town is yours. To let the Fetch.ai agent command this town, tell @syndinerd on ASI:One:\n\n` +
      `\`@syndinerd join ${code}\`\n\n` +
      `Share that command (it contains your town code).`,
  };
}
