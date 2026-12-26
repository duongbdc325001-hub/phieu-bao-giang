"use client";
// Gọi lõi chấm C++ (WebAssembly) chạy trong Web Worker. Chỉ dùng phía trình duyệt.

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface ReadResult { json: any; warped: Uint8Array | null }
export interface DetectResult {
  found: boolean;
  corners?: [number, number][]; // TL,TR,BR,BL tỉ lệ 0..1
  template_id?: string; sharp?: number; markers?: number; markers_total?: number;
}

const BASE = "/omr/";
/** Mã mẫu cũ đã gộp: phiếu Cục QLCL có ô giám thị nay dùng bộ toạ độ "Bộ GD&ĐT 40 câu" của TN19 (cùng phiếu,
 *  có ảnh chữ số SBD / mã đề nên đọc mã đề chắc hơn). Bài chấm cũ khoá mẫu cũ vẫn chấm tiếp được. */
const ALIAS: Record<string, string> = { "PTN-40-8-6-GT": "BGD-QLCL-40-8-6" };
const tplId = (id?: string | null) => (id ? ALIAS[id] ?? id : undefined);
/** Các bộ toạ độ của CÙNG một phiếu (chỉ khác ô mốc dùng để nắn, ô tô trùng nhau) – như "họ mẫu" của TN19:
 *  lô đã khoá mẫu này thì phiếu nắn không được vẫn thử các bộ còn lại, không coi là khác mẫu. */
const FAMILIES = [["TNTL-40-8-6-M8", "A4-4MD-CO-PHACH"], ["PHU-THO-40-8-6", "PHU-THO-40-8-6-4G"]];
export function tplFamily(id: string): string[] {
  const i = ALIAS[id] ?? id;
  const f = FAMILIES.find((x) => x.includes(i));
  return f ? [i, ...f.filter((x) => x !== i)] : [i];
}
/** Tên hiển thị của mẫu (theo mã mẫu lõi trả về). */
/** Mẫu có trong danh sách đang dùng không (mẫu đã bỏ, vd 50-10-12 chung, -> coi như chưa khoá mẫu). */
export const tplKnown = (id: string) => allTemplateInfo().some((t) => t.id === (ALIAS[id] ?? id));
export const tplTitle = (id: string | null | undefined) => (id ? allTemplateInfo().find((t) => t.id === (ALIAS[id] ?? id))?.name ?? id : "");
// Mẫu phiếu tự nhận khi chấm (dùng chung bộ toạ độ với app máy tính TN19). Thêm mẫu: đặt file *_toado.json
// (và ảnh *_ref.png nếu toạ độ có "digit_ref") vào public/omr/templates/ rồi thêm tên vào đây (và sw.js).
export const TEMPLATES = [
  "phieu_32_6_12_v2",
  "phieu_40_8_6_m8",
  "phieu_40_8_6",
  "phieu_a4_4md_co_phach",
  "phieu_bo_gddt_40cau",
  "phieu_hsg_phu_tho_50_10_12",
  "phieu_ktck_phu_tho_8sbd",
  "phieu_ktck_phu_tho",
  "phieu_phu_tho_20_2_2",
  "phieu_phu_tho_28_2_4",
  "phieu_phu_tho_40_8_6_4goc",
  "phieu_phu_tho_40_8_6",
  "phieu_qm_2025",
  "phieu_tn_40_6sbd",
  "phieu_toan_12_4_6",
];
/** Mã mẫu (trường "template" trong *_toado.json, lõi trả về ở template_id) và tên hiển thị – dùng cho ô "Mẫu phiếu". */
export const TEMPLATE_INFO: { id: string; name: string }[] = [
  { id: "THPT-TOAN-12-4-6", name: "12-4-6 · Toán (thi THPT, không phách)" },
  { id: "PHU-THO-20-2-2", name: "20-2-2 · Phú Thọ (SBD 8 số, mã đề 4 số)" },
  { id: "KTCK-PHU-THO", name: "28-2-2 · KTCK-Phu Tho (SBD 6 số, mã đề 3 số)" },
  { id: "KTCK-PHU-THO-8SBD", name: "28-2-2 · KTCK-Phu Tho (SBD 8 số, mã đề 4 số)" },
  { id: "PHU-THO-28-2-4", name: "28-2-4 · Phú Thọ (SBD 8 số, mã đề 4 số)" },
  { id: "TNTL-32-6-12-v2", name: "32-6-12 · Phiếu v2" },
  { id: "TN-FORM40-6SBD", name: "40-0-0 · 40 câu TN Team (chỉ Phần I, SBD 6 số, mã đề 3 số)" },
  { id: "TNTL-40-8-6-M8", name: "40-8-6 · 8 ô mốc to" },
  { id: "TNTL-40-8-6", name: "40-8-6 · Cấu trúc Bộ, đen trắng" },
  { id: "A4-4MD-CO-PHACH", name: "40-8-6 · A4 4 mã đề có phách (SBD 8 số, mã đề 4 số)" },
  { id: "BGD-QLCL-40-8-6", name: "40-8-6 · Bộ GD&ĐT 40 câu" },
  { id: "PHU-THO-40-8-6", name: "40-8-6 · Phú Thọ (SBD 8 số, mã đề 4 số) – 3 ô góc" },
  { id: "PHU-THO-40-8-6-4G", name: "40-8-6 · Phú Thọ – 4 ô góc (SBD 8 số, mã đề 4 số)" },
  { id: "QM-2025-A4", name: "40-8-6 · QM 2025 – A4 (SBD 6 số, mã đề 3 số)" },
  { id: "HSG-PHU-THO-50-10-12", name: "50-10-12 · HSG Phú Thọ 2026 (SBD 8 số, mã đề 4 số)" },
];

// ---------------------------------------------------------------- mẫu phiếu thầy cô tự thêm (như "Thêm toạ độ phiếu" của TN19)
/** Lưu trong trình duyệt (localStorage) của máy này: file *_toado.json (+ ảnh *_ref.png nếu toạ độ có "digit_ref"). */
export interface CustomTpl { file: string; id: string; name: string; json: string; ref?: string; refFile?: string }
const CUSTOM_KEY = "omr_mau_phieu_them";

export function customTemplates(): CustomTpl[] {
  try {
    const v = JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}
function saveCustom(list: CustomTpl[]) {
  localStorage.setItem(CUSTOM_KEY, JSON.stringify(list));
}
/** Mọi mẫu: có sẵn + tự thêm (tên mẫu tự thêm ghi rõ "tự thêm"). */
export function allTemplateInfo(): { id: string; name: string }[] {
  return [...TEMPLATE_INFO, ...customTemplates().map((t) => ({ id: t.id, name: t.name }))];
}

const toB64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** Kiểm tra file toạ độ giống TN19 (add_template_files) -> danh sách mẫu sẽ thêm. Ném lỗi (tiếng Việt) nếu file không hợp lệ. */
export function parseCustomTemplates(files: { name: string; bytes: Uint8Array }[]): CustomTpl[] {
  const jsons = files.filter((f) => f.name.toLowerCase().endsWith(".json"));
  if (!jsons.length) throw new Error("Chưa chọn file toạ độ (.json).");
  const out: CustomTpl[] = [];
  for (const f of jsons) {
    const text = new TextDecoder().decode(f.bytes).replace(/^\uFEFF/, "");
    let d: Record<string, unknown>;
    try { d = JSON.parse(text); } catch (e) { throw new Error(`${f.name}: không đọc được file JSON (${(e as Error).message}).`); }
    const miss = ["bubbles", "corner_markers", "layout"].filter((k) => !(k in d));
    if (miss.length || !Array.isArray(d.bubbles) || !d.bubbles.length)
      throw new Error(`${f.name}: không phải file toạ độ phiếu (thiếu ${miss.join(", ") || "bubbles"}).`);
    let file = f.name.replace(/\.json$/i, "");
    if (!file.endsWith("_toado")) file += "_toado";
    file = file.slice(0, -"_toado".length);
    const id = typeof d.template === "string" && d.template ? d.template : file;
    if (TEMPLATE_INFO.some((t) => t.id === id) || ALIAS[id])
      throw new Error(`${f.name}: trùng mã mẫu có sẵn "${id}" – mẫu này web đã có, không cần thêm.`);
    const refName = (d.digit_ref as { file?: string } | undefined)?.file;
    let ref: string | undefined;
    if (refName) {
      const png = files.find((x) => x.name === refName || x.name.toLowerCase() === refName.toLowerCase());
      if (!png) throw new Error(`${f.name} cần thêm ảnh “${refName}” (chọn cùng lúc với file .json).`);
      ref = toB64(png.bytes);
    }
    const L = d.layout as { part1?: number; part2?: number; part3?: number } | undefined;
    const struct = L ? `${L.part1 ?? 0}-${L.part2 ?? 0}-${L.part3 ?? 0} · ` : "";
    const name = `${struct}${typeof d.name === "string" && d.name ? d.name : file} (tự thêm)`;
    out.push({ file, id, name, json: text, ref, refFile: refName });
  }
  return out;
}

/** Thêm mẫu (cùng mã thì thay bản cũ), khởi động lại lõi để nạp mẫu mới. Mẫu lõi không nạp được thì bỏ ra và báo lỗi. */
export async function addCustomTemplates(list: CustomTpl[]): Promise<{ added: string[]; bad: string[] }> {
  const old = customTemplates();
  const ids = new Set(list.map((t) => t.id));
  saveCustom([...old.filter((t) => !ids.has(t.id)), ...list]);
  resetEngines();
  let bad: string[] = [];
  try {
    bad = (await omr().init()).bad ?? [];
  } catch (e) {
    saveCustom(old); resetEngines();
    throw e;
  }
  if (bad.length) { saveCustom(customTemplates().filter((t) => !bad.includes(t.id))); resetEngines(); }
  return { added: list.filter((t) => !bad.includes(t.id)).map((t) => t.name), bad: list.filter((t) => bad.includes(t.id)).map((t) => t.name) };
}

export function removeCustomTemplate(id: string) {
  saveCustom(customTemplates().filter((t) => t.id !== id));
  resetEngines();
}

/** Trình duyệt có WebAssembly SIMD (Chrome 91+, Safari 16.4+) -> dùng lõi omr-simd.wasm (nhanh ~2 lần), không thì omr.wasm. */
export const hasWasmSimd = (() => {
  try {
    return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
  } catch { return false; }
})();
const WASM = hasWasmSimd ? "omr-simd.wasm" : "omr.wasm";
/** Phiên bản lõi: PHẢI trùng CACHE trong public/omr/sw.js (test kiểm). Lõi lấy kèm ?v=… nên bản mới đưa lên là
 *  máy tải lõi mới ngay lần mở đầu – không còn dùng lõi cũ trong cache thêm 1 lần mở (khung chụp cũ, lỗi đã sửa vẫn còn). */
export const OMR_VER = "cham-bai-v18";

async function get(path: string, kind: "text"): Promise<string>;
async function get(path: string, kind: "buf"): Promise<ArrayBuffer>;
async function get(path: string, kind: "text" | "buf") {
  const r = await fetch(`${BASE}${path}?v=${OMR_VER}`);
  if (!r.ok) throw new Error(`Không tải được ${path} (${r.status})`);
  return kind === "text" ? r.text() : r.arrayBuffer();
}

class OmrEngine {
  private w: Worker | null = null;
  private seq = 0;
  private pending = new Map<number, { res: (v: any) => void; rej: (e: Error) => void }>();
  private initP: Promise<{ version: number; templates: string[]; bad?: string[] }> | null = null;

  private call<T>(type: string, payload: Record<string, unknown> = {}, transfer: Transferable[] = []): Promise<T> {
    if (!this.w) throw new Error("Lõi chấm chưa khởi động");
    const id = ++this.seq;
    return new Promise<T>((res, rej) => {
      this.pending.set(id, { res, rej });
      this.w!.postMessage({ id, type, ...payload }, transfer);
    });
  }

  /** Tải lõi (omr.js + omr-simd.wasm ~5,5 MB hoặc omr.wasm ~4,3 MB) + mẫu phiếu qua trang rồi khởi động Worker – chỉ 1 lần. */
  init() {
    this.initP ??= (async () => {
      const [glue, worker, wasm, ...tpls] = await Promise.all([
        get("omr.js", "text"), get("omr-worker.js", "text"), get(WASM, "buf"),
        ...TEMPLATES.map((t) => get(`templates/${t}_toado.json`, "text")),
      ]);
      // ảnh chữ số in sẵn của SBD / mã đề (toạ độ có "digit_ref"): giúp căn chỉnh SBD, mã đề như app máy tính
      const refs = await Promise.all(tpls.map((js) => {
        const f = /"digit_ref"\s*:\s*\{[^}]*"file"\s*:\s*"([^"]+)"/.exec(js)?.[1];
        return f ? get(`templates/${f}`, "buf") : Promise.resolve(null);
      }));
      const url = URL.createObjectURL(new Blob([glue, "\n;\n", worker], { type: "text/javascript" }));
      this.w = new Worker(url);
      this.w.onmessage = (e) => {
        const { id, ok, result, error } = e.data;
        const p = this.pending.get(id);
        if (!p) return;
        this.pending.delete(id);
        if (ok) p.res(result); else p.rej(new Error(error));
      };
      this.w.onerror = (e) => {
        for (const p of this.pending.values()) p.rej(new Error(e.message || "Lõi chấm bị lỗi"));
        this.pending.clear();
      };
      const custom = customTemplates().map((t) => ({
        id: t.file, json: t.json, ref: t.ref ? (fromB64(t.ref).buffer as ArrayBuffer) : null, custom: true,
      }));
      return this.call<{ version: number; templates: string[]; bad?: string[] }>("init", {
        base: new URL(BASE, location.href).href, wasm,
        templates: [...TEMPLATES.map((t, i) => ({ id: t, json: tpls[i], ref: refs[i] })), ...custom],
      }, [wasm as ArrayBuffer, ...refs.filter((r): r is ArrayBuffer => !!r), ...custom.flatMap((c) => (c.ref ? [c.ref] : []))]);
    })();
    this.initP.catch(() => { this.initP = null; }); // lỗi mạng: lần sau thử lại
    return this.initP;
  }

  /** Tắt Worker, trả bộ nhớ (~330 MB) cho máy. Gọi lại init() sẽ khởi động lại. */
  close() {
    this.w?.terminate();
    this.w = null;
    this.initP = null;
    for (const p of this.pending.values()) p.rej(new Error("Lõi chấm đã tắt"));
    this.pending.clear();
  }

  /** Chấm file ảnh (JPG/PNG, tự xoay theo EXIF). templateId: chỉ đọc theo mẫu này (khoá mẫu). */
  async readFile(bytes: ArrayBuffer, maxSide = 2600, templateId?: string | null): Promise<ReadResult> {
    await this.init();
    return this.call("read", { file: bytes, maxSide, templateId: tplId(templateId) }, [bytes]);
  }

  /** Chấm khung hình RGBA lấy từ canvas. */
  async readRgba(img: ImageData, maxSide = 2600, templateId?: string | null): Promise<ReadResult> {
    await this.init();
    const buf = img.data.buffer as ArrayBuffer;
    return this.call("read", { rgba: buf, w: img.width, h: img.height, maxSide, templateId: tplId(templateId) }, [buf]);
  }

  async detect(img: ImageData, maxSide = 900): Promise<DetectResult> {
    await this.init();
    const buf = img.data.buffer as ArrayBuffer;
    return this.call("detect", { rgba: buf, w: img.width, h: img.height, maxSide }, [buf]);
  }

  /** Chỉ dùng các mẫu có mã trong ids (rỗng = tất cả). Dùng cho lõi camera omrLive() khi lô đã khoá mẫu. */
  async only(ids: string[]): Promise<number> {
    await this.init();
    // lõi cũ còn trong cache chưa có lệnh "only" -> bỏ qua, dò theo mọi mẫu như trước
    return this.call<number>("only", { ids: ids.map((i) => ALIAS[i] ?? i) }).catch(() => 0);
  }

  async annotate(jpg: Uint8Array, spec: string): Promise<Uint8Array | null> {
    await this.init();
    const copy = jpg.slice();
    return this.call("annotate", { jpg: copy.buffer, spec }, [copy.buffer]);
  }

  async qrFromRgba(img: ImageData): Promise<string | null> {
    await this.init();
    const buf = img.data.buffer as ArrayBuffer;
    return this.call("qr", { rgba: buf, w: img.width, h: img.height }, [buf]);
  }

  async qrFromFile(bytes: ArrayBuffer): Promise<string | null> {
    await this.init();
    return this.call("qr", { file: bytes }, [bytes]);
  }
}

let inst: OmrEngine | null = null;
let live: OmrEngine | null = null;
/** Tắt mọi lõi đang chạy: lần dùng sau tự khởi động lại và nạp lại danh sách mẫu (sau khi thêm / xoá mẫu tự thêm). */
export function resetEngines() {
  inst?.close(); live?.close();
  for (const e of extra) e?.close();
}
/** Lõi dùng để chấm phiếu (mỗi phiếu vài giây). */
export const omr = () => (inst ??= new OmrEngine());
/** Lõi riêng cho camera (dò phiếu / QR mỗi khung hình): không phải xếp hàng chờ phiếu đang chấm. */
export const omrLive = () => (live ??= new OmrEngine());

/** Máy tính (Windows, Mac, Linux – mọi trình duyệt), không phải điện thoại / máy tính bảng. iPad báo là Mac nhưng có cảm ứng. */
export function isDesktop(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return false;
  return !(/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

/** Số luồng chấm song song. Mỗi luồng giữ ~330 MB bộ nhớ.
 *  Máy tính: tới 6 luồng theo số luồng CPU và RAM.
 *  Điện thoại: 2 luồng chỉ khi Chrome báo từ 8 GB RAM và từ 6 nhân; iPhone / máy yếu 1 luồng. */
export function readerCount(): number {
  if (typeof navigator === "undefined") return 1;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const cpu = navigator.hardwareConcurrency || 1;
  if (isDesktop()) {
    // máy tính: tới 6 luồng – theo số luồng CPU (dùng 1 nửa, chừa cho máy: 12 luồng -> 6) và RAM (mỗi luồng
    // ~330-450 MB; Chrome báo tối đa 8 GB, Safari / Firefox không báo -> coi như từ 8 GB). 6 luồng ~2,5 GB.
    const byMem = mem == null || mem >= 8 ? 6 : mem >= 4 ? 2 : 1;
    return Math.max(1, Math.min(6, Math.floor(cpu / 2), byMem));
  }
  return mem != null && mem >= 8 && cpu >= 6 ? 2 : 1;
}
/** Cạnh dài tối đa của ảnh đưa vào lõi. 0 = để lõi tự thu nhỏ như app máy tính TN19 (ảnh > 3600 px về 3300 px)
 *  -> kết quả trùng TN19. Dùng cho mọi máy tính (kể cả Mac Safari) và điện thoại từ 4 GB RAM.
 *  iPhone / điện thoại không báo RAM hoặc ít RAM: 2600 px cho nhẹ bộ nhớ. */
export function readSide(): number {
  if (typeof navigator === "undefined") return 2600;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  if (isDesktop()) return mem == null || mem >= 4 ? 0 : 2600;
  return mem != null && mem >= 4 ? 0 : 2600;
}
const extra: OmrEngine[] = [];
const idleT: (ReturnType<typeof setTimeout> | undefined)[] = [];
/** Lõi chấm của luồng i (0 = lõi chính omr()). Luồng phụ chỉ khởi động khi có từ 2 phiếu chờ. */
export function omrReader(i: number): OmrEngine {
  if (i === 0) return omr();
  clearTimeout(idleT[i]);
  return (extra[i] ??= new OmrEngine());
}
/** Luồng phụ rảnh 60 giây thì tắt để trả bộ nhớ. */
export function idleReader(i: number) {
  if (i === 0 || !extra[i]) return;
  clearTimeout(idleT[i]);
  idleT[i] = setTimeout(() => extra[i]?.close(), 60_000);
}
