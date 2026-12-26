"use client";
// Biến file người dùng chọn thành danh sách "phiếu" để chấm.
// - Ảnh (JPG, PNG, WebP, HEIC trên iPhone…): trình duyệt tự giải mã (đúng hướng xoay EXIF), thu nhỏ còn cạnh dài 2600 px.
// - PDF scan nhiều trang: mỗi trang 1 phiếu (pdf.js).
// - TIFF nhiều trang (máy scan hay lưu kiểu này): mỗi trang 1 phiếu (UTIF).
// Mỗi phiếu chỉ được giải mã khi tới lượt chấm, để file scan hàng chục trang không làm tràn bộ nhớ điện thoại.

import { readSide } from "./engine";
import { pdfJpegs } from "./pdfJpeg";

export const MAX_SIDE = 2600;
/** Máy đọc ảnh đủ cỡ (máy tính, điện thoại nhiều RAM): ảnh phải vẽ lại (HEIC, TIFF, PDF không phải bản scan) giữ tới
 *  3300 px như TN19; máy khác 2600 px. */
const sideMax = () => (readSide() === 0 ? 3300 : MAX_SIDE);
export type Loaded = { img: ImageData } | { file: ArrayBuffer };
export interface Source { name: string; load: () => Promise<Loaded> }

/** Các đuôi file nhận được (dùng cho thuộc tính accept của ô chọn file). */
// application/octet-stream: file mất đuôi (vd "…12pdf") điện thoại không cho chọn nếu chỉ có loại ảnh/PDF; lọc lại bằng byte đầu
export const ACCEPT = "image/*,application/pdf,.pdf,.tif,.tiff,.heic,.heif,application/octet-stream";

function toImageData(src: CanvasImageSource, w: number, h: number): ImageData {
  const k = Math.min(1, sideMax() / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
  const cv = document.createElement("canvas");
  cv.width = cw; cv.height = ch;
  const ctx = cv.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, cw, ch);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, cw, ch);
  return ctx.getImageData(0, 0, cw, ch);
}

const ext = (f: File) => (f.name.split(".").pop() ?? "").toLowerCase();
const isPdf = (f: File) => f.type === "application/pdf" || ext(f) === "pdf";
const isTiff = (f: File) => /tiff?/.test(f.type) || ext(f) === "tif" || ext(f) === "tiff";
const stem = (f: File) => f.name.replace(/\.[^.]+$/, "");

/** Ảnh thường: trình duyệt giải mã; trình duyệt không đọc được thì để lõi C++ thử (JPG/PNG/BMP).
 *  Máy đọc ảnh đủ cỡ: JPG/PNG đưa thẳng file vào lõi (lõi tự xoay theo EXIF, tự thu nhỏ như TN19) -> trùng TN19. */
function imageSource(f: File): Source {
  return {
    name: f.name,
    load: async () => {
      if (readSide() === 0 && /^(jpe?g|png)$/.test(ext(f))) return { file: await f.arrayBuffer() };
      try {
        const bmp = await createImageBitmap(f);
        try { return { img: toImageData(bmp, bmp.width, bmp.height) }; } finally { bmp.close(); }
      } catch {
        return { file: await f.arrayBuffer() };
      }
    },
  };
}

// pdf.js 3.11 bản "legacy" (chạy được cả Safari cũ), đặt sẵn ở public/omr/ và nạp khi cần:
// không cho qua bộ đóng gói vì bản này có nhánh Node đòi gói "canvas".
/* eslint-disable @typescript-eslint/no-explicit-any */
let pdfjsP: Promise<any> | null = null;
function loadPdfjs(): Promise<any> {
  pdfjsP ??= new Promise((res, rej) => {
    const w = window as any;
    if (w.pdfjsLib) { res(w.pdfjsLib); return; }
    const el = document.createElement("script");
    el.src = "/omr/pdf.min.js";
    el.onload = () => {
      const lib = w.pdfjsLib;
      if (!lib) { rej(new Error("không nạp được thư viện PDF")); return; }
      lib.GlobalWorkerOptions.workerSrc = "/omr/pdf.worker.min.js";
      res(lib);
    };
    el.onerror = () => { pdfjsP = null; rej(new Error("không tải được thư viện PDF")); };
    document.head.appendChild(el);
  });
  return pdfjsP;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

async function pdfSources(f: File): Promise<Source[]> {
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await f.arrayBuffer());
  // PDF scan (mỗi trang 1 ảnh JPEG): lấy thẳng ảnh như TN19 – nhanh, đủ nét. Máy yếu (điện thoại) vẫn vẽ lại 2600 px.
  const jpgs = readSide() === 0 ? pdfJpegs(data) : [];
  const doc = await pdfjs.getDocument({ data }).promise;
  const n = doc.numPages;
  if (jpgs.length === n && n > 0) {
    doc.destroy();
    return jpgs.map((j, i) => ({
      name: n > 1 ? `${stem(f)} (trang ${i + 1}).pdf` : f.name,
      load: async () => ({ file: j.bytes.slice().buffer as ArrayBuffer }),
    }));
  }
  return Array.from({ length: n }, (_, i) => ({
    name: n > 1 ? `${stem(f)} (trang ${i + 1}).pdf` : f.name,
    load: async () => {
      const page = await doc.getPage(i + 1);
      const v1 = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: sideMax() / Math.max(v1.width, v1.height) });
      const cv = document.createElement("canvas");
      cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      const ctx = cv.getContext("2d", { willReadFrequently: true })!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, cv.width, cv.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      page.cleanup();
      return { img: ctx.getImageData(0, 0, cv.width, cv.height) };
    },
  }));
}


interface UtifIfd { width: number; height: number; [k: string]: unknown }
interface Utif {
  decode(b: ArrayBuffer): UtifIfd[];
  decodeImage(b: ArrayBuffer, ifd: UtifIfd): void;
  toRGBA8(ifd: UtifIfd): Uint8Array;
}

async function tiffSources(f: File): Promise<Source[]> {
  const UTIF = ((await import("utif")) as unknown as { default: Utif }).default;
  const buf = await f.arrayBuffer();
  // chỉ lấy các trang ảnh thật (bỏ ảnh thu nhỏ đi kèm)
  const pages = UTIF.decode(buf).filter((d) => d["t256"] && d["t257"]);
  return pages.map((ifd, i) => ({
    name: pages.length > 1 ? `${stem(f)} (trang ${i + 1}).tif` : f.name,
    load: async () => {
      UTIF.decodeImage(buf, ifd);
      const rgba = UTIF.toRGBA8(ifd);
      const px = new Uint8ClampedArray(rgba.byteLength);
      px.set(rgba);
      const full = new ImageData(px, ifd.width, ifd.height);
      if (Math.max(ifd.width, ifd.height) <= sideMax()) return { img: full };
      const cv = document.createElement("canvas");
      cv.width = ifd.width; cv.height = ifd.height;
      cv.getContext("2d")!.putImageData(full, 0, 0);
      return { img: toImageData(cv, ifd.width, ifd.height) };
    },
  }));
}

/** 1 file -> các phiếu (PDF/TIFF nhiều trang thành nhiều phiếu). Ném lỗi nếu file hỏng / không hỗ trợ. */
export async function sourcesFromFile(f: File): Promise<Source[]> {
  if (isPdf(f) || (!isSheetFile(f) && (await sniffKind(f)) === "pdf")) return pdfSources(f);
  if (isTiff(f)) return tiffSources(f);
  return [imageSource(f)];
}

/** Đuôi file chấm được (khi chọn cả thư mục: bỏ qua file khác như Thumbs.db, .xlsx, .docx…). */
const OK_EXT = /^(jpe?g|png|webp|bmp|gif|heic|heif|tiff?|pdf)$/;
export const isSheetFile = (f: File) => f.type.startsWith("image/") || f.type === "application/pdf" || OK_EXT.test(ext(f));

/** Nhận loại file theo mấy byte đầu – cho file mất đuôi / đặt tên sai (vd "12.su-25-12pdf" thiếu dấu chấm từ app
 *  quét tài liệu của điện thoại): trình duyệt không biết loại, lọc theo đuôi sẽ bỏ mất. */
export async function sniffKind(f: File): Promise<"pdf" | "image" | null> {
  const b = new Uint8Array(await f.slice(0, 1024).arrayBuffer());
  const at = (i: number, ...v: number[]) => v.every((x, k) => b[i + k] === x);
  for (let i = 0; i + 4 < b.length; i++) if (at(i, 0x25, 0x50, 0x44, 0x46, 0x2d)) return "pdf";   // %PDF- (có thể có rác đầu file)
  if (at(0, 0xff, 0xd8, 0xff) || at(0, 0x89, 0x50, 0x4e, 0x47) || at(0, 0x49, 0x49, 0x2a, 0) || at(0, 0x4d, 0x4d, 0, 0x2a)
    || at(0, 0x42, 0x4d) || (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50))) return "image";
  return null;
}
/** Lọc file chấm được: theo loại / đuôi, file không rõ loại thì xem byte đầu. */
export async function sheetFiles(fs: File[]): Promise<File[]> {
  const ok = await Promise.all(fs.map(async (f) => isSheetFile(f) || (await sniffKind(f).catch(() => null)) !== null));
  return fs.filter((_, i) => ok[i]);
}

/** Đường dẫn tương đối trong thư mục (khi chọn / kéo thả thư mục), không có thì tên file. */
export const relPath = (f: File) => (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;

/** Xếp file theo đường dẫn, số theo giá trị (anh2 trước anh10) như Windows Explorer. */
export function sortFiles(fs: File[]): File[] {
  const col = new Intl.Collator("vi", { numeric: true, sensitivity: "base" });
  return [...fs].sort((a, b) => col.compare(relPath(a), relPath(b)));
}

/** Lấy mọi file trong các mục kéo thả (file hoặc thư mục, kể cả thư mục con). */
export async function filesFromDrop(dt: DataTransfer): Promise<File[]> {
  const entries = [...dt.items].map((it) => it.webkitGetAsEntry?.() ?? null).filter((e): e is FileSystemEntry => !!e);
  if (!entries.length) return [...dt.files];
  const out: File[] = [];
  const walk = async (e: FileSystemEntry): Promise<void> => {
    if (e.isFile) {
      const f = await new Promise<File>((ok, err) => (e as FileSystemFileEntry).file(ok, err));
      Object.defineProperty(f, "webkitRelativePath", { value: e.fullPath.replace(/^\//, "") });
      out.push(f);
    } else if (e.isDirectory) {
      const rd = (e as FileSystemDirectoryEntry).createReader();
      for (;;) {   // readEntries trả từng đợt (~100 mục) cho tới khi rỗng
        const batch = await new Promise<FileSystemEntry[]>((ok, err) => rd.readEntries(ok, err));
        if (!batch.length) break;
        for (const c of batch) await walk(c);
      }
    }
  };
  for (const e of entries) await walk(e);
  return out;
}
