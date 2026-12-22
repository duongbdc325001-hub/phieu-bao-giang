// Lấy thẳng ảnh JPEG nhúng trong PDF scan (như TN19), không vẽ lại trang.
import { expect, test } from "vitest";
import { pdfJpegs } from "@/lib/omr/pdfJpeg";

const jpg = (w: number, h: number, fill: number) => new Uint8Array([
  0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, h >> 8, h & 255, w >> 8, w & 255, 0x03, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0,
  ...new Array(50).fill(fill), 0xff, 0xd9,
]);

function pdf(parts: (string | Uint8Array)[]): Uint8Array {
  const enc = new TextEncoder();
  const us = parts.map((p) => (typeof p === "string" ? enc.encode(p) : p));
  const out = new Uint8Array(us.reduce((a, u) => a + u.length, 0));
  let o = 0;
  for (const u of us) { out.set(u, o); o += u.length; }
  return out;
}

test("lấy đúng ảnh JPEG lớn theo thứ tự, bỏ ảnh nhỏ / ảnh lọc chồng / stream khác", () => {
  const a = jpg(1700, 2400, 0x11), b = jpg(1800, 2500, 0x22), small = jpg(200, 100, 0x33);
  const buf = pdf([
    "%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "3 0 obj\n<< /Length 10 >>\nstream\nq 1 0 0 1 cm\nendstream\nendobj\n",
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width 1700 /Height 2400 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${a.length} >>\nstream\n`, a, "\nendstream\nendobj\n",
    `5 0 obj\n<< /Subtype /Image /Width 200 /Height 100 /Filter /DCTDecode /Length ${small.length} >>\nstream\n`, small, "\nendstream\nendobj\n",
    `6 0 obj\n<< /Subtype /Image /Width 1700 /Height 2400 /Filter [/FlateDecode /DCTDecode] /Length 4 >>\nstream\nxxxx\nendstream\nendobj\n`,
    "7 0 obj\n<< /Subtype/Image/Width 1800/Height 2500/Filter/DCTDecode/Length 8 0 R >>\nstream\r\n", b, "\r\nendstream\nendobj\n8 0 obj\n71\nendobj\n",
  ]);
  const r = pdfJpegs(buf);
  expect(r.map((x) => [x.w, x.h])).toEqual([[1700, 2400], [1800, 2500]]);
  expect([...r[0].bytes]).toEqual([...a]);
  expect([...r[1].bytes]).toEqual([...b]);
});
