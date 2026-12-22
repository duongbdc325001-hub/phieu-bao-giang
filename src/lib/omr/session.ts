// Phiên chấm: soát lỗi + chấm điểm. Dịch sát lib/core/session.dart (app v1.5.3, = cham_core.py v14).
// Dữ liệu là object thuần (lưu thẳng vào IndexedDB / Supabase), các hàm bên dưới thao tác trên đó.
import { type KeyMap, type Part, newKey, PARTS } from "./keys";

export const reasonVi: Record<string, string> = {
  nghi_ngo: "Tô nhạt hoặc không rõ",
  nhieu_o: "Tô nhiều ô",
  net_la: "Có nét lạ (tẩy dở, gạch)",
  can_chinh_kem: "Vùng phiếu căn chỉnh kém",
  sai_dinh_dang: "Phần III: số không hợp lệ",
  o_trong_giua: "Phần III: có cột trống ở giữa",
  trong: "Cột để trống",
  trong_anh_1bit: "Trống trên ảnh đen trắng",
  so_anh_1bit: "Phần III trên ảnh đen trắng",
  vet_scan: "Vệt bụi máy scan",
  to_khong_kin: "Ô tô không kín / nét gạch",
  to_rat_nhat: "Tô rất nhạt",
  to_nhat: "Tô rất nhạt",
  hai_o_sat_nhau: "Hai ô tô gần bằng nhau",
};

/** Mức soát (độ nhạy, như app 1.6): 2 = Kỹ (mọi nghi ngờ) · 1 = Vừa · 0 = Nhanh. */
export const SOAT_TEN = ["Nhanh", "Vừa", "Kỹ"] as const;
export const SOAT_MO_TA = [
  "Nhanh: chỉ soát câu tô nhiều ô, hai ô đậm gần bằng nhau, số Phần III sai dạng, cột trống. Ô tô nhạt / lem máy tự chọn ô đậm nhất.",
  "Vừa: như Nhanh, thêm ô tô nhạt, rất nhạt, nghi ngờ. Bỏ qua cảnh báo nhẹ (căn chỉnh kém, nét lạ, tô không kín, vệt bụi).",
  "Kỹ: soát mọi chỗ máy nghi ngờ. Chậm nhất nhưng chắc nhất.",
];
/** Lý do luôn phải soát ở mọi mức (ảnh hưởng trực tiếp đến đáp án). */
const SOAT_LUON_CO = new Set(["nhieu_o", "hai_o_sat_nhau", "sai_dinh_dang", "o_trong_giua", "trong"]);
/** Mức Vừa bỏ qua thêm các cảnh báo nhẹ này. */
const SOAT_CHI_KY = new Set(["can_chinh_kem", "vet_scan", "net_la", "to_khong_kin"]);
/** Cảnh báo `why` có cần GV soát ở mức `level` không. */
export function canSoat(why: string, level: number): boolean {
  if (level >= 2 || SOAT_LUON_CO.has(why)) return true;
  if (level === 1) return !SOAT_CHI_KY.has(why);
  return false;
}
export const soatOf = (s: Session) => s.soat ?? 2;
/** Các cờ của phiếu cần soát ở mức hiện tại. */
export const soatFlags = (s: Session, sh: { flags: string[] }) => sh.flags.filter((f) => flagOn(s, f));
/** Cờ "key:why" có cần soát ở mức của bài chấm không. */
export const flagOn = (s: Session, f: string) => canSoat(f.slice(f.indexOf(":") + 1), soatOf(s));

/** Mẫu dùng để đọc phiếu tiếp theo (null = thử mọi mẫu).
 *  tpl_mode: "" = tự nhận ở phiếu đầu rồi khoá (mặc định) · "*" = luôn thử mọi mẫu · id = chỉ mẫu đó. */
export function tplLock(s: Session): string | null {
  const m = s.tpl_mode ?? "";
  return m === "*" ? null : m === "" ? (s.tpl_auto ?? null) : m;
}
export function setTplMode(s: Session, mode: string) {
  s.tpl_mode = mode;
  s.tpl_auto = null;
  if (mode === "") s.tpl_auto = s.sheets.find((sh) => sh.ok && !sh.dropped && sh.tpl)?.tpl ?? null;
}

export function nowStr(): string {
  const t = new Date();
  const two = (x: number) => `${x}`.padStart(2, "0");
  return `${t.getFullYear()}-${two(t.getMonth() + 1)}-${two(t.getDate())} ${two(t.getHours())}:${two(t.getMinutes())}:${two(t.getSeconds())}`;
}

/** round() của Python (nửa về số chẵn trên giá trị nhị phân thật). */
export function pyRound(x: number, nd: number): number {
  const p = nd === 1 ? 10 : nd === 2 ? 100 : 1000;
  const y = x * p;
  const f = Math.floor(y);
  if (y - f === 0.5 && (f + 0.5) / p === x) return (f % 2 === 0 ? f : f + 1) / p;
  return parseFloat(x.toFixed(nd));
}
export const pyRound2 = (x: number) => pyRound(x, 2);

// ====================================================================== kiểu dữ liệu
export interface TplInfo {
  id: string; name: string;
  key: string[]; value: string[]; r: number[];
  warp_w: number; warp_h: number;
}

/** [đáp án HS, đáp án đúng, đúng?] */
export type QDetail = [string, string, boolean];
export interface Grade { p1: number; p2: number; p3: number; tong: number; detail: Record<string, QDetail> }

export interface SheetRec {
  id: number;
  name: string;           // tên hiển thị (vd Anh_093012_120.jpg)
  ok: boolean; dropped: boolean; id_done: boolean;
  q_done: Record<string, boolean>;
  edits: Record<string, string>;
  error: string | null; tpl: string | null; tpl_name: string | null; mode: string | null;
  drop_reason: string | null;
  rotation: number;
  sbd: string; made: string;
  answers: Record<string, string>;
  flags: string[];
  p3bad: Record<string, number[]>;
  thresholds: [number, number];
  pos: [number, number][];
  scores: number[];
  canh_bao: string[];
  p3cols_all: Record<string, string[]>;
  grade: Grade | null;
  added: string;
  /** đã có ảnh nắn trong kho ảnh (IndexedDB / Storage) */
  has_warped: boolean;
  /** mã đề / SBD máy đọc (có "?") khi máy tự nhận theo đáp án / danh sách lớp (khớp duy nhất) */
  made_raw?: string;
  sbd_auto?: string;
  /** SBD máy đọc khi học sinh chỉ tô vài số ở cuối / đầu cột (vd "????28" -> SBD 28) */
  sbd_short?: string;
}

export interface LogEntry { time: string; file: string; muc: string; cu: string; moi: string; nguoi: string }

export interface Scale {
  p1: number;
  p2: "bgd" | "deu";
  p3: number;
  /** số câu tối đa mỗi phần (null = theo đáp án) */
  n: [number | null, number | null, number | null];
  /** điểm cả phần (null = theo điểm mỗi câu) */
  t: [number | null, number | null, number | null];
}

export interface Session {
  version: number;
  id: string; name: string; created: string; updated: string;
  keys: Record<string, KeyMap>;
  key_source: Record<string, string>;
  key_errors: string[];
  students: Record<string, string>;
  class_file: string | null;
  scale: Scale;
  sheets: SheetRec[];
  log: LogEntry[];
  graded: boolean; graded_at: string | null;
  tpls: Record<string, TplInfo>;
  next_id: number;
  /** bỏ qua soát SBD: chỉ soát mã đề. Mặc định bật (bài mới); tắt khi thầy cô tích "Soát số báo danh". */
  skip_sbd?: boolean;
  /** mức soát 0..2 (mặc định 2 = Kỹ), xem canSoat() */
  soat?: number;
  /** khoá mẫu phiếu, xem tplLock() */
  tpl_mode?: string;
  tpl_auto?: string | null;
}

export interface Problem { code: string; msg: string; blocking: boolean }
export interface QItem { sh: SheetRec; key: string; why: string }

export const defaultScale = (): Scale => ({ p1: 0.25, p2: "bgd", p3: 0.5, n: [null, null, null], t: [null, null, null] });

export function newSession(id: string, name: string): Session {
  const t = nowStr();
  return {
    version: 1, id, name, created: t, updated: t,
    keys: {}, key_source: {}, key_errors: [], students: {}, class_file: null,
    scale: defaultScale(), sheets: [], log: [], graded: false, graded_at: null, tpls: {}, next_id: 0,
    skip_sbd: true,   // mặc định không soát SBD; tích "Soát số báo danh" (Nâng cao) mới soát
  };
}

const P2_BGD: Record<number, number> = { 0: 0, 1: 0.1, 2: 0.25, 3: 0.5, 4: 1.0 };

export const tplOf = (s: Session, sh: SheetRec) => (sh.tpl ? s.tpls[sh.tpl] : undefined);
export const active = (s: Session) => s.sheets.filter((x) => !x.dropped);

export function tplGroups(t: TplInfo): Record<string, number[]> {
  const g: Record<string, number[]> = {};
  t.key.forEach((k, i) => (g[k] ??= []).push(i));
  return g;
}
export const sbdDigits = (t: TplInfo) => Object.keys(tplGroups(t)).filter((k) => k.startsWith("sbd_")).length;
export const madeDigits = (t: TplInfo) => Object.keys(tplGroups(t)).filter((k) => k.startsWith("made_")).length;

export function studentName(s: Session, sbd: string): string | null {
  if (sbd in s.students) return s.students[sbd];
  const z = sbd.replace(/^0+/, "");
  for (const [k, v] of Object.entries(s.students)) if (k.replace(/^0+/, "") === z) return v;
  return null;
}

// ====================================================================== nạp kết quả lõi C++
export function newSheet(s: Session, name: string): SheetRec {
  const sh: SheetRec = {
    id: s.next_id++, name, ok: false, dropped: false, id_done: false, q_done: {}, edits: {},
    error: null, tpl: null, tpl_name: null, mode: null, drop_reason: null, rotation: 0,
    sbd: "", made: "", answers: {}, flags: [], p3bad: {}, thresholds: [0, 0], pos: [], scores: [],
    canh_bao: [], p3cols_all: {}, grade: null, added: nowStr(), has_warped: false,
  };
  s.sheets.push(sh);
  s.graded = false;
  return sh;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
/** js: JSON trả về từ omr_read. */
export function applyRead(s: Session, sh: SheetRec, js: any, hasWarped: boolean) {
  sh.q_done = {}; sh.edits = {}; sh.id_done = false; sh.grade = null;
  if (js.ok !== true) {
    sh.ok = false;
    sh.error = js.error ?? "Không đọc được phiếu";
    s.graded = false;
    return;
  }
  const tid: string = js.template_id;
  if (!s.tpl_mode) s.tpl_auto ??= tid;
  if (!s.tpls[tid]) {
    const bs = js.bubbles as any[];
    const ws = js.warped_size ?? [0, 0];
    s.tpls[tid] = {
      id: tid, name: js.template_name ?? tid,
      key: bs.map((b) => b.key), value: bs.map((b) => b.value), r: bs.map((b) => +b.r),
      warp_w: ws[0] | 0, warp_h: ws[1] | 0,
    };
  }
  const bs = js.bubbles as any[];
  Object.assign(sh, {
    ok: true, error: null, tpl: tid, tpl_name: js.template_name ?? tid, mode: js.mode ?? null,
    rotation: js.rotation ?? 0, sbd: js.sbd, made: js.made, answers: { ...js.answers },
    flags: [...js.flag_codes],
    p3bad: Object.fromEntries(Object.entries(js.p3bad ?? {}).map(([k, v]) => [`${k}`, (v as number[]).map((x) => x | 0)])),
    thresholds: [+js.thresholds.lo, +js.thresholds.hi],
    has_warped: hasWarped,
    pos: bs.map((b) => [+b.x, +b.y]),
    scores: bs.map((b) => +b.score),
    canh_bao: js.canh_bao ?? [],
  } satisfies Partial<SheetRec>);
  // cột Phần III gốc (để bấm chọn đúng cột kể cả khi có cột trống ở giữa)
  sh.p3cols_all = {};
  const t = s.tpls[tid];
  const groups = tplGroups(t);
  for (const [key, val] of Object.entries(sh.answers)) {
    if (!key.startsWith("III.")) continue;
    const cols: string[] = [];
    for (const g of groupsOf(key)) {
      const ids = groups[g];
      if (!ids?.length) { cols.push(""); continue; }
      let top = ids[0];
      for (const i of ids) if (sh.scores[i] > sh.scores[top]) top = i;
      const v = t.value[top];
      cols.push(val.includes(v) && sh.scores[top] >= sh.thresholds[1] ? v : "");
    }
    if (cols.join("") === val) sh.p3cols_all[key] = cols;
  }
  s.graded = false;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ====================================================================== soát SBD / mã đề
/** Mẫu có "?" (cột tô thiếu): các mã trong `list` khớp với các chữ số đã tô (cùng số chữ số). */
function matchCodes(code: string, list: string[], minDigits: number): string[] {
  if (code.includes("*") || !code.includes("?") || (code.match(/\d/g) ?? []).length < minDigits) return [];
  return list.filter((k) => {
    const kz = k.padStart(code.length, "0");
    return kz.length === code.length && [...code].every((c, i) => c === "?" || c === kz[i]);
  });
}

/** Như tidy_ids của TN19: mã đề tô thiếu cột mà chỉ khớp đúng 1 mã đề trong đáp án -> nhận mã đó; SBD tô thiếu cột
 *  mà chỉ khớp đúng 1 học sinh trong danh sách lớp -> nhận SBD đó. Ghi nhật ký ("Máy"), đáp án / danh sách đổi thì tính lại. */
export function autoIds(s: Session) {
  const keys = Object.keys(s.keys), studs = Object.keys(s.students);
  for (const sh of s.sheets) {
    if (!sh.ok || sh.dropped) continue;
    const m0 = sh.made_raw ?? sh.made;
    if (m0.includes("?") && (!sh.id_done || sh.made_raw != null)) {
      const c = matchCodes(m0, keys, 1);
      if (c.length === 1) {
        if (sh.made !== c[0]) {
          sh.made_raw = m0; log(s, sh, "MADE", m0, c[0], "Máy"); sh.made = c[0]; s.graded = false;
          sh.canh_bao = [...sh.canh_bao.filter((x) => !x.startsWith("Mã đề tô thiếu")), `Mã đề tô thiếu (${m0}), máy nhận là ${c[0]} (mã duy nhất khớp)`];
        }
      } else if (sh.made_raw != null) {
        sh.made = sh.made_raw; delete sh.made_raw; s.graded = false;
        sh.canh_bao = sh.canh_bao.filter((x) => !x.startsWith("Mã đề tô thiếu"));
      }
    }
    if (s.skip_sbd) continue;
    // SBD chỉ tô vài số liền nhau ở cuối hoặc đầu (số thứ tự trong lớp…): "????28" -> 28, "023?????" -> 023
    const bs = sh.sbd_short ?? sh.sbd;
    const sm = /^\?+(\d{1,4})$/.exec(bs) ?? /^(\d{1,4})\?+$/.exec(bs);
    if (sm && (!sh.id_done || sh.sbd_short != null)) {
      if (sh.sbd !== sm[1]) { sh.sbd_short = bs; sh.sbd = sm[1]; s.graded = false; }
    } else if (sh.sbd_short != null && !sm) { sh.sbd = sh.sbd_short; delete sh.sbd_short; }
    const b0 = sh.sbd_auto ?? sh.sbd;
    if (b0.includes("?") && (!sh.id_done || sh.sbd_auto != null)) {
      const c = matchCodes(b0, studs, Math.max(3, Math.floor(b0.length / 3)));
      if (c.length === 1) {
        if (sh.sbd !== c[0]) {
          sh.sbd_auto = b0; log(s, sh, "SBD", b0, c[0], "Máy"); sh.sbd = c[0]; s.graded = false;
          sh.canh_bao = [...sh.canh_bao.filter((x) => !x.startsWith("SBD tô thiếu")), `SBD tô thiếu (${b0}), máy nhận là ${c[0]} (khớp duy nhất danh sách lớp)`];
        }
      } else if (sh.sbd_auto != null) {
        sh.sbd = sh.sbd_auto; delete sh.sbd_auto; s.graded = false;
        sh.canh_bao = sh.canh_bao.filter((x) => !x.startsWith("SBD tô thiếu"));
      }
    }
  }
}

/** Cột SBD / mã đề chỉ có cờ "to_nhat" (lõi nhận chữ số tô rất nhạt) mà đã khớp danh sách lớp / đáp án -> không cần xác nhận. */
function faintOk(sh: SheetRec, pre: string, matched: boolean): boolean {
  const fl = sh.flags.filter((f) => f.startsWith(pre)).map((f) => f.split(":")[1]);
  return matched && fl.length > 0 && fl.every((x) => x === "to_nhat");
}

export function idProblems(s: Session, sh: SheetRec): Problem[] {
  if (!sh.ok && sh.error == null) return [{ code: "dang_doc", msg: "Đang đọc phiếu…", blocking: true }];
  if (!sh.ok) return [{ code: "loi", msg: `Không đọc được phiếu: ${sh.error}`, blocking: true }];
  const out: Problem[] = [];
  const { sbd, made } = sh;
  const bad = (x: string) => x.includes("?") || x.includes("*");
  const skip = !!s.skip_sbd;
  if (!skip) {
    if (bad(sbd)) out.push({ code: "sbd", msg: "SBD tô thiếu / tô 2 ô", blocking: true });
    else if (sh.flags.some((f) => f.startsWith("sbd_") && !f.endsWith(":trong") && flagOn(s, f)) && !sh.id_done && sh.sbd_auto == null
      && !faintOk(sh, "sbd_", Object.keys(s.students).length > 0 && studentName(s, sbd) != null))
      out.push({ code: "sbd_mo", msg: "SBD tô nhạt, cần xác nhận", blocking: false });
  }
  if (bad(made)) out.push({ code: "made", msg: "Mã đề tô thiếu / tô 2 ô", blocking: true });
  else if (sh.flags.some((f) => f.startsWith("made_") && flagOn(s, f)) && !sh.id_done && sh.made_raw == null
    && !faintOk(sh, "made_", madeKey(s, made) !== undefined))
    out.push({ code: "made_mo", msg: "Mã đề tô nhạt, cần xác nhận", blocking: false });
  if (Object.keys(s.keys).length && madeKey(s, made) === undefined && !bad(made))
    out.push({ code: "made_lech", msg: `Mã đề ${made} không có trong đáp án`, blocking: true });
  // bỏ qua SBD: chỉ cảnh báo (không chặn) khi SBD đọc rõ mà trùng – thường là chụp lại cùng một phiếu
  const dup = active(s).filter((o) => o !== sh && o.ok && o.sbd === sbd && o.made === made);
  if (dup.length && (skip ? /^\d+$/.test(sbd) : !sbd.includes("?")))
    out.push({ code: "trung", msg: `Trùng SBD + mã đề với ${dup.map((o) => o.name).join(", ")}`, blocking: !skip });
  if (!skip && Object.keys(s.students).length && !sbd.includes("?") && studentName(s, sbd) == null)
    out.push({ code: "ngoai_ds", msg: "SBD không có trong danh sách lớp", blocking: false });
  return out;
}

/** SBD để hiển thị / xuất file: đang bỏ qua soát SBD mà SBD đọc không rõ thì để trống. */
export const sbdShown = (s: Session, sh: SheetRec) => (s.skip_sbd && /[^\d]/.test(sh.sbd) ? "" : sh.sbd);

export function idQueue(s: Session): [SheetRec, Problem[]][] {
  const q: [SheetRec, Problem[]][] = [];
  for (const sh of active(s)) {
    const pr = idProblems(s, sh);
    if (pr.length && (!sh.id_done || pr.some((p) => p.blocking))) q.push([sh, pr]);
  }
  return q;
}

function log(s: Session, sh: SheetRec, muc: string, cu: string, moi: string, nguoi = "GV") {
  s.log.push({ time: nowStr(), file: sh.name, muc, cu, moi, nguoi });
}

export function setId(s: Session, sh: SheetRec, v: { sbd?: string; made?: string }) {
  if (v.sbd != null) { delete sh.sbd_auto; delete sh.sbd_short; }   // thầy cô sửa tay: máy không tự nhận lại nữa
  if (v.made != null) delete sh.made_raw;
  if (v.sbd != null && v.sbd !== sh.sbd) { log(s, sh, "SBD", sh.sbd, v.sbd); sh.sbd = v.sbd; }
  if (v.made != null && v.made !== sh.made) { log(s, sh, "MADE", sh.made, v.made); sh.made = v.made; }
  s.graded = false;
}

/** Trả về các lỗi chặn (rỗng = đã xác nhận). */
export function confirmId(s: Session, sh: SheetRec): string[] {
  const blocking = idProblems(s, sh).filter((p) => p.blocking).map((p) => p.msg);
  if (blocking.length) return blocking;
  sh.id_done = true;
  return [];
}

export function dropSheet(s: Session, sh: SheetRec, reason = "Bỏ phiếu") {
  sh.dropped = true; sh.drop_reason = reason;
  log(s, sh, "PHIEU", "", reason);
  s.graded = false;
}

export function restoreSheet(s: Session, sh: SheetRec) {
  sh.dropped = false; sh.drop_reason = null;
  log(s, sh, "PHIEU", "Bỏ phiếu", "Khôi phục");
  s.graded = false;
}

// ====================================================================== soát câu
/** Tên mã đề trong đáp án khớp với mã đề đọc từ phiếu. Đáp án lưu mã số đệm 4 chữ số ("0101"),
 *  phiếu có 3 ô mã đề (mẫu Toán 12-4-6) đọc ra "101": so sau khi bỏ số 0 ở đầu. */
export function madeKey(s: Session, made: string): string | undefined {
  if (made in s.keys) return made;
  if (!/^\d+$/.test(made)) return undefined;
  const z = made.replace(/^0+/, "");
  return Object.keys(s.keys).find((k) => /^\d+$/.test(k) && k.replace(/^0+/, "") === z);
}

export function keyFor(s: Session, made: string): KeyMap | undefined {
  const mk = madeKey(s, made);
  const k = mk === undefined ? undefined : s.keys[mk];
  if (!k || !s.scale.n.some((x) => x != null)) return k;
  const out = newKey();
  PARTS.forEach((p, i) => {
    const lim = s.scale.n[i];
    for (const [q, v] of Object.entries(k[p])) if (lim == null || +q <= lim) out[p][+q] = v;
  });
  return out;
}

export function partCount(s: Session, made: string, part: number): number {
  const lim = s.scale.n[part];
  if (lim != null) return lim;
  const k = keyFor(s, made);
  return k ? Object.keys(k[PARTS[part]]).length : 0;
}

export function perQuestion(s: Session, made: string, part: number): number {
  const tot = s.scale.t[part];
  if (tot != null) {
    const c = partCount(s, made, part);
    return c === 0 ? 0 : tot / c;
  }
  return part === 0 ? s.scale.p1 : part === 1 ? 1.0 : s.scale.p3;
}

export function maxScore(s: Session, made: string): number {
  let m = 0;
  for (let p = 0; p < 3; p++) m += partCount(s, made, p) * perQuestion(s, made, p);
  return pyRound2(m);
}

export function configWarnings(s: Session): string[] {
  const out: string[] = [];
  for (const made of Object.keys(s.keys).sort()) {
    PARTS.forEach((p, i) => {
      const lim = s.scale.n[i];
      if (lim == null) return;
      const miss: number[] = [];
      for (let q = 1; q <= lim; q++) if (!(q in s.keys[made][p])) miss.push(q);
      if (miss.length)
        out.push(`Mã đề ${made} thiếu đáp án Phần ${p} câu ${miss.length > 6 ? `${miss.slice(0, 6).join(", ")}…` : miss.join(", ")}`);
    });
  }
  return out;
}

export function inKey(s: Session, sh: SheetRec, key: string): boolean {
  const k = keyFor(s, sh.made);
  if (!k) return true;
  const dot = key.indexOf(".");
  const part = key.slice(0, dot) as Part;
  let q = key.slice(dot + 1);
  if (part === "II") q = q.slice(0, -1);
  return parseInt(q) in k[part];
}

const isQ = (key: string) => key.startsWith("I.") || key.startsWith("II.") || key.startsWith("III.");

export function qItems(s: Session): QItem[] {
  const out: QItem[] = [];
  for (const sh of active(s)) {
    if (!sh.ok) continue;
    for (const f of sh.flags) {
      const i = f.indexOf(":");
      const key = f.slice(0, i), why = f.slice(i + 1);
      if (isQ(key) && inKey(s, sh, key) && canSoat(why, soatOf(s))) out.push({ sh, key, why: reasonVi[why] ?? why });
    }
  }
  return out;
}

export const qQueue = (s: Session) => qItems(s).filter((it) => it.sh.q_done[it.key] !== true);

export function setAnswer(s: Session, sh: SheetRec, key: string, value: string) {
  const old = sh.answers[key] ?? "";
  if (value !== old) {
    log(s, sh, key, old, value);
    sh.answers[key] = value;
    sh.edits[key] = value;
  }
  sh.q_done[key] = true;
  s.graded = false;
}

export const readyToGrade = (s: Session) => idQueue(s).length === 0 && qQueue(s).length === 0;

// ====================================================================== chấm điểm
const sortedQs = (m: Record<number, string>) => Object.keys(m).map(Number).sort((a, b) => a - b);

export function gradeSheet(s: Session, sh: SheetRec): Grade {
  const key = keyFor(s, sh.made)!;
  const ans = sh.answers;
  const q1 = perQuestion(s, sh.made, 0), q2 = perQuestion(s, sh.made, 1), q3 = perQuestion(s, sh.made, 2);
  let p1 = 0, p2 = 0, p3 = 0;
  const detail: Record<string, QDetail> = {};
  for (const q of sortedQs(key.I)) {
    const k = key.I[q];
    const a = ans[`I.${q}`] ?? "";
    const ok = a === k;
    if (ok) p1 += q1;
    detail[`I.${q}`] = [a, k, ok];
  }
  for (const q of sortedQs(key.II)) {
    const k = key.II[q];
    let right = 0;
    for (let j = 0; j < 4; j++) {
      const lt = "abcd"[j];
      const a = ans[`II.${q}${lt}`] ?? "";
      const ok = j < k.length && a === k[j];
      if (ok) right++;
      detail[`II.${q}${lt}`] = [a, j < k.length ? k[j] : "", ok];
    }
    p2 += s.scale.p2 === "bgd" ? P2_BGD[right] * q2 : (q2 / 4) * right;
  }
  for (const q of sortedQs(key.III)) {
    const k = key.III[q];
    const a = ans[`III.${q}`] ?? "";
    const ok = p3Equal(a, k);
    if (ok) p3 += q3;
    detail[`III.${q}`] = [a, k, ok];
  }
  p1 = pyRound2(p1); p2 = pyRound2(p2); p3 = pyRound2(p3);
  return { p1, p2, p3, tong: pyRound2(p1 + p2 + p3), detail };
}

export function gradeAll(s: Session) {
  if (!readyToGrade(s)) throw new Error("Còn phiếu / câu chưa soát xong");
  for (const sh of active(s)) sh.grade = gradeSheet(s, sh);
  s.graded = true;
  s.graded_at = nowStr();
}

// ====================================================================== tiện ích nhóm ô
/** 'I.5' -> ['p1_q5'] ; 'II.3c' -> ['p2_q3_c'] ; 'III.4' -> ['p3_q4_c1'..'c4'] */
export function groupsOf(key: string): string[] {
  if (key.startsWith("III.")) return [1, 2, 3, 4].map((c) => `p3_q${key.slice(4)}_c${c}`);
  if (key.startsWith("II.")) {
    const r = key.slice(3);
    return [`p2_q${r.slice(0, -1)}_${r.slice(-1)}`];
  }
  if (key.startsWith("I.")) return [`p1_q${key.slice(2)}`];
  return [];
}

export function answerFromGroups(key: string, sel: Record<string, string>): string {
  const gs = groupsOf(key);
  if (key.startsWith("III.")) return gs.map((g) => sel[g] ?? "").join("");
  return sel[gs[0]] ?? "";
}

export function groupsFromAnswer(key: string, value: string, sh?: SheetRec): Record<string, string> {
  const gs = groupsOf(key);
  if (key.startsWith("III.")) {
    let cols: string[] | undefined;
    if (sh && !(key in sh.edits)) cols = sh.p3cols_all[key];
    cols ??= [...value.split(""), ...Array(Math.max(0, 4 - value.length)).fill("")];
    return Object.fromEntries(gs.map((g, i) => [g, cols![i] ?? ""]));
  }
  return { [gs[0]]: value };
}

const num = (v: string) => {
  const t = v.replaceAll(",", ".").trim();
  return /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t) ? parseFloat(t) : null;
};

export function p3Equal(a: string, k: string): boolean {
  if (!a || a.includes("*")) return false;
  const x = num(a), y = num(k);
  if (x != null && y != null) return Math.abs(x - y) < 1e-9;
  return a.replaceAll(",", ".") === k.replaceAll(",", ".");
}

export function dispAnswer(key: string, v: string): string {
  if (v === "*") return "Không chấm";
  if (key.startsWith("II.")) return v === "D" ? "Đ" : v || "—";
  return v || "—";
}

export function normInput(key: string, v: string): string | null {
  v = v.trim().toUpperCase();
  if (key.startsWith("II.")) {
    v = v.replaceAll("Đ", "D");
    return ["D", "S", ""].includes(v) ? v : null;
  }
  if (key.startsWith("I.")) return ["A", "B", "C", "D", ""].includes(v) ? v : null;
  v = v.replaceAll(".", ",");
  return v.length <= 4 && [...v].every((c) => "-,0123456789".includes(c)) ? v : null;
}

export const validP3 = (v: string) => v === "" || /^-?\d+(,\d+)?$/.test(v);
export const validSbd = (s: string, maxDigits: number) => /^\d+$/.test(s) && s.length >= 4 && s.length <= maxDigits;
export const validMade = (s: string, digits: number) => /^\d+$/.test(s) && s.length === digits;

/** Đáp án Phần III gõ tay: chấp nhận chấm/phẩy, tối đa 4 ký tự. Trả giá trị chuẩn (dấu phẩy) hoặc null. */
export function normKeyP3(v: string): string | null {
  const x = normInput("III.1", v.replaceAll(" ", ""));
  if (x == null || x === "" || !validP3(x)) return null;
  return x;
}
