export function formatDuration(ms: number | undefined): string {
  if (ms === undefined || Number.isNaN(ms)) {
    return "—";
  }
  if (ms < 0) {
    return "0 ms";
  }
  if (ms < 1) {
    return "<1 ms";
  }
  if (ms < 1000) {
    return `${Math.round(ms)} ms`;
  }
  if (ms < 60000) {
    return `${(ms / 1000).toFixed(ms < 10000 ? 2 : 1)} s`;
  }
  const minutes = Math.floor(ms / 60000);
  const seconds = (ms % 60000) / 1000;
  return `${minutes}m ${seconds.toFixed(1)}s`;
}

export function formatRelative(ms: number | undefined): string {
  if (ms === undefined) {
    return "—";
  }
  if (ms < 1000) {
    return `+${Math.round(ms)} ms`;
  }
  return `+${(ms / 1000).toFixed(3)} s`;
}

export function formatClock(epochMs: number | undefined): string {
  if (!epochMs || !Number.isFinite(epochMs)) {
    return "—";
  }
  const date = new Date(epochMs);
  const pad = (value: number, size = 2) => String(value).padStart(size, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(
    date.getSeconds(),
  )}.${pad(date.getMilliseconds(), 3)}`;
}

export function formatDateTime(epochMs: number | undefined): string {
  if (!epochMs || !Number.isFinite(epochMs)) {
    return "—";
  }
  try {
    return new Date(epochMs).toLocaleString();
  } catch {
    return new Date(epochMs).toISOString();
  }
}

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }
  return `${value.slice(0, Math.max(0, maxLength - 1))}…`;
}

/** Build a filename-safe timestamp for report files. */
export function timestampForFilename(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    "-",
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join("");
}
