export type Lang = "en" | "ja";

export const EXPLORER = "https://testnet.xrpl.org";

export function txUrl(hash: string): string {
  return `${EXPLORER}/transactions/${hash}`;
}

export function accountUrl(address: string): string {
  return `${EXPLORER}/accounts/${address}`;
}

export function short(value: string, head = 6, tail = 4): string {
  return value.length <= head + tail + 1 ? value : `${value.slice(0, head)}…${value.slice(-tail)}`;
}

export function clock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

export function amount(value: number | string, code: string): string {
  const number = Number(value);
  const text = Number.isFinite(number) ? number.toLocaleString("en-US", { maximumFractionDigits: 2 }) : String(value);
  return `${text} ${code}`;
}

const RIPPLE_EPOCH_OFFSET = 946_684_800;

export function rippleClock(rippleTime: number, lang: Lang): string {
  return new Date((rippleTime + RIPPLE_EPOCH_OFFSET) * 1000).toLocaleTimeString(lang === "ja" ? "ja-JP" : "en-GB", {
    timeZone: "Asia/Tokyo",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function isoClock(iso: string, lang: Lang): string {
  return new Date(iso).toLocaleTimeString(lang === "ja" ? "ja-JP" : "en-GB", {
    timeZone: "Asia/Tokyo",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}
