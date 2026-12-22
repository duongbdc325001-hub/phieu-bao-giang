// Lấy thẳng ảnh scan (JPEG, bộ lọc DCTDecode) nhúng trong file PDF – như TN19 (pdf_to_images): không vẽ lại trang,
// giữ nguyên độ nét, nhanh hơn nhiều. Đối tượng có "stream" luôn nằm ngoài object stream nên chỉ cần dò từ khoá
// "stream" trong file. Trả về các ảnh lớn theo thứ tự trong file (null nếu không phải kiểu PDF scan 1 ảnh/trang).

const MIN_SIDE = 800;   // bỏ ảnh nhỏ (logo, ảnh thu nhỏ)

export interface PdfJpeg { bytes: Uint8Array; w: number; h: number }

export function pdfJpegs(buf: Uint8Array): PdfJpeg[] {
  // windows-1252/latin1: mỗi byte thành đúng 1 ký tự -> vị trí trong chuỗi = vị trí byte
  const t = new TextDecoder("latin1").decode(buf);
  const out: PdfJpeg[] = [];
  let i = 0;
  for (;;) {
    const k = t.indexOf("stream", i);
    if (k < 0) break;
    i = k + 6;
    if (t.startsWith("end", k - 3)) continue;
    const o = t.lastIndexOf(" obj", k);
    const o2 = t.lastIndexOf("endobj", k);
    if (o < 0 || o2 > o) continue;
    const dict = t.slice(o + 4, k);
    if (!/\/Subtype\s*\/Image/.test(dict) || !/\/DCTDecode/.test(dict)) continue;
    const filt = /\/Filter\s*(\[[^\]]*\]|\/\w+)/.exec(dict)?.[1] ?? "";
    if ((filt.match(/\/\w+/g) ?? []).length !== 1) continue;            // chỉ DCTDecode, không lọc chồng
    if (/\/SMask|\/Mask\s*\[/.test(dict)) continue;
    const w = +(/\/Width\s+(\d+)/.exec(dict)?.[1] ?? 0), h = +(/\/Height\s+(\d+)/.exec(dict)?.[1] ?? 0);
    let s = k + 6;
    if (t[s] === "\r") s++;
    if (t[s] === "\n") s++;
    const lenM = /\/Length\s+(\d+)(\s+\d+\s+R)?/.exec(dict);
    let e = lenM && !lenM[2] ? s + +lenM[1] : -1;
    if (e < 0 || !t.startsWith("endstream", t.slice(e, e + 20).search(/\S/) + e)) {
      const es = t.indexOf("endstream", s);
      if (es < 0) break;
      e = es;
    }
    i = e;
    if (Math.min(w, h) < MIN_SIDE) continue;
    let end = e;
    while (end > s + 2 && !(buf[end - 2] === 0xff && buf[end - 1] === 0xd9)) end--;   // tới hết mã EOI
    if (buf[s] !== 0xff || buf[s + 1] !== 0xd8 || end <= s + 2) continue;
    out.push({ bytes: buf.slice(s, end), w, h });
  }
  return out;
}
