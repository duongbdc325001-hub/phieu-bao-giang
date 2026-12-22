/* Web Worker chạy lõi chấm C++ (omr.wasm) – không làm đứng giao diện.
   Giao tiếp: postMessage({id, type, ...}) -> {id, ok, result | error}. */
/* global createOmr */
// Bình thường trang ghép omr.js + file này thành 1 Worker (blob) và gửi sẵn omr.wasm + mẫu phiếu,
// nên mọi thứ tải qua trang (dùng được cache khi mất mạng). Chạy riêng file này thì tự nạp omr.js.
if (typeof createOmr === "undefined") self.importScripts("./omr.js");
let M = null;
let ready = null;
let info = null;
let all = [];      // mọi mẫu đã nạp: {tid, json, ref} – để nạp lại khi đổi bộ mẫu dùng (only)
let cur = "*";     // bộ mẫu đang nạp trong lõi ("*" = tất cả)

function cstr(s) {
  const n = M.lengthBytesUTF8(s) + 1;
  const p = M._malloc(n);
  M.stringToUTF8(s, p, n);
  return p;
}
function copyIn(u8) {
  const p = M._malloc(Math.max(1, u8.length));
  M.HEAPU8.set(u8, p);
  return p;
}
function takeStr(p) {
  if (!p) return "";
  const s = M.UTF8ToString(p);
  M._omr_free(p);
  return s;
}
function takeBytes(pp, pl) {
  const ptr = M.HEAP32[pp >> 2], len = M.HEAP32[pl >> 2];
  if (!ptr || len <= 0) return null;
  const out = M.HEAPU8.slice(ptr, ptr + len);
  M._omr_free(ptr);
  return out;
}

/** wasm: ArrayBuffer của omr.wasm ; templates: [{id, json}] nội dung *_toado.json */
function addTpl(t) {
  const p = cstr(t.json);
  const r = t.ref ? copyIn(t.ref) : 0;
  const n = M._omr_add_template(p, r, t.ref ? t.ref.length : 0);
  M._free(p); if (r) M._free(r);
  if (n < 0) throw new Error("Không nạp được mẫu " + t.file);
}

async function init(msg) {
  M = await createOmr({ wasmBinary: msg.wasm, locateFile: (f) => msg.base + f });
  const names = [];
  const bad = [];     // mẫu thầy cô tự thêm mà lõi không nạp được -> bỏ qua, báo lại (không làm hỏng cả lõi)
  for (const { id: file, json, ref, custom } of msg.templates) {
    const tid = (/"template"\s*:\s*"([^"]+)"/.exec(json) || [])[1] || file;
    const t = { file, tid, json, ref: ref ? new Uint8Array(ref) : null };
    try { addTpl(t); } catch (e) { if (!custom) throw e; bad.push(tid); continue; }
    all.push(t);
    const m = /"name"\s*:\s*"([^"]+)"/.exec(json);
    names.push(m ? m[1] : file);
  }
  info = { version: M._omr_version(), templates: names, bad };
  return info;
}

/** Chỉ giữ trong lõi các mẫu có mã trong ids (lô đã khoá mẫu: camera dò nhanh hơn, không nhận nhầm mẫu khác).
 *  ids rỗng / không mẫu nào khớp -> nạp lại tất cả. Trả số mẫu đang dùng. */
function only(msg) {
  const ids = msg.ids || [];
  let use = all.filter((t) => ids.includes(t.tid));
  if (!use.length) use = all;
  const key = use === all ? "*" : use.map((t) => t.tid).join(",");
  if (key !== cur) {
    M._omr_clear_templates();
    for (const t of use) addTpl(t);
    cur = key;
  }
  return use.length;
}

/** Đọc phiếu: rgba (Uint8ClampedArray/ArrayBuffer) + w,h  hoặc  file (bytes JPG/PNG). */
function read(msg) {
  const pp = M._malloc(8), pl = pp + 4;
  M.HEAP32[pp >> 2] = 0; M.HEAP32[pl >> 2] = 0;
  const tid = msg.templateId ? cstr(msg.templateId) : 0;
  let res, data;
  try {
    if (msg.file) {
      const u8 = new Uint8Array(msg.file);
      data = copyIn(u8);
      res = M._omr_read2(data, u8.length, tid, msg.maxSide || 2600, pp, pl);
    } else {
      const u8 = new Uint8Array(msg.rgba);
      data = copyIn(u8);
      res = M._omrw_read_rgba(data, msg.w, msg.h, tid, msg.maxSide || 2600, pp, pl);
    }
    const json = JSON.parse(takeStr(res));
    const warped = takeBytes(pp, pl);
    return { json, warped };
  } finally {
    M._free(data); M._free(pp); if (tid) M._free(tid);
  }
}

function detect(msg) {
  const u8 = new Uint8Array(msg.rgba);
  const p = copyIn(u8);
  try { return JSON.parse(takeStr(M._omrw_detect_rgba(p, msg.w, msg.h, msg.maxSide || 900))); }
  finally { M._free(p); }
}

function annotate(msg) {
  const u8 = new Uint8Array(msg.jpg);
  const p = copyIn(u8), s = cstr(msg.spec), pl = M._malloc(4);
  M.HEAP32[pl >> 2] = 0;
  try {
    const out = M._omr_annotate(p, u8.length, s, pl);
    const len = M.HEAP32[pl >> 2];
    if (!out || len <= 0) return null;
    const r = M.HEAPU8.slice(out, out + len);
    M._omr_free(out);
    return r;
  } finally { M._free(p); M._free(s); M._free(pl); }
}

function qr(msg) {
  let p, res;
  if (msg.file) {
    const u8 = new Uint8Array(msg.file);
    p = copyIn(u8);
    res = M._omr_qr_decode_image(p, u8.length);
  } else {
    const u8 = new Uint8Array(msg.rgba);
    p = copyIn(u8);
    res = M._omrw_qr_rgba(p, msg.w, msg.h);
  }
  try { const j = JSON.parse(takeStr(res)); return j.found ? j.text : null; }
  finally { M._free(p); }
}

self.onmessage = async (e) => {
  const msg = e.data;
  try {
    if (msg.type === "init") {
      ready ??= init(msg);
      self.postMessage({ id: msg.id, ok: true, result: await ready });
      return;
    }
    await ready;
    let result, transfer = [];
    if (msg.type === "read") { result = read(msg); if (result.warped) transfer = [result.warped.buffer]; }
    else if (msg.type === "detect") result = detect(msg);
    else if (msg.type === "only") result = only(msg);
    else if (msg.type === "annotate") { result = annotate(msg); if (result) transfer = [result.buffer]; }
    else if (msg.type === "qr") result = qr(msg);
    else throw new Error("Lệnh lạ: " + msg.type);
    self.postMessage({ id: msg.id, ok: true, result }, transfer);
  } catch (err) {
    self.postMessage({ id: msg.id, ok: false, error: String((err && err.message) || err) });
  }
};
