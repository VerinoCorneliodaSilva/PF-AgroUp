export const kz = (n: number | undefined | null) =>
  n == null ? "—" : `${Math.round(n).toLocaleString("pt-PT")} Kz`;

export const kzShort = (n: number) => {
  if (Math.abs(n) >= 1_000_000)
    return `${(n / 1_000_000).toLocaleString("pt-PT", { maximumFractionDigits: 2 })} M Kz`;
  if (Math.abs(n) >= 10_000) return `${Math.round(n / 1000).toLocaleString("pt-PT")} mil Kz`;
  return kz(n);
};

export const num = (n: number) => n.toLocaleString("pt-PT");

export const dateShort = (ts: number | string) =>
  new Date(ts).toLocaleDateString("pt-PT", { day: "2-digit", month: "short" });
export const dateFull = (ts: number | string) =>
  new Date(ts).toLocaleDateString("pt-PT", { day: "2-digit", month: "short", year: "numeric" });
export const time = (ts: number) =>
  new Date(ts).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" });
export const dateTime = (ts: number) => `${dateShort(ts)}, ${time(ts)}`;

export function ago(ts: number) {
  const diff = Date.now() - ts;
  const abs = Math.abs(diff);
  const future = diff < 0;
  const m = Math.round(abs / 60_000);
  let s: string;
  if (m < 1) s = "agora";
  else if (m < 60) s = `${m} min`;
  else if (m < 60 * 24) s = `${Math.round(m / 60)} h`;
  else if (m < 60 * 24 * 30) s = `${Math.round(m / 1440)} d`;
  else return dateFull(ts);
  if (s === "agora") return s;
  return future ? `em ${s}` : `há ${s}`;
}

export const todayISO = (offsetDays = 0) =>
  new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((w) => w.length > 2 || /^[A-Z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

export const plural = (n: number, one: string, many: string) => `${num(n)} ${n === 1 ? one : many}`;

export function downloadCSV(filename: string, rows: (string | number)[][]) {
  const csv = rows
    .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";"))
    .join("\n");
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function compressImage(file: File | Blob, max = 960, quality = 0.72): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Center-crops an image (file or data URL) to a square JPEG — used for profile photos.
export async function cropSquare(
  src: File | Blob | string,
  size = 512,
  quality = 0.8,
): Promise<string> {
  const url = typeof src === "string" ? src : URL.createObjectURL(src);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const side = Math.min(img.width, img.height);
    const out = Math.min(size, side);
    const canvas = document.createElement("canvas");
    canvas.width = out;
    canvas.height = out;
    canvas
      .getContext("2d")!
      .drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, out, out);
    return canvas.toDataURL("image/jpeg", quality);
  } finally {
    if (typeof src !== "string") URL.revokeObjectURL(url);
  }
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

export function fileToDataURL(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

// Opens a data URL in a new tab via a Blob URL (browsers block top-level data: navigation).
export async function openDataUrl(data: string) {
  const win = window.open("", "_blank");
  try {
    const blob = await (await fetch(data)).blob();
    const url = URL.createObjectURL(blob);
    if (win) win.location.href = url;
    else window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch {
    win?.close();
  }
}

export function downloadDataUrl(data: string, name: string) {
  const a = document.createElement("a");
  a.href = data;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function duration(secs: number) {
  const s = Math.max(0, Math.round(secs));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
