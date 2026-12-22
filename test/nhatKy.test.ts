// Nhật ký sửa có SBD, họ tên; gom ảnh các bài đã sửa vào 1 file PDF.
import { describe, expect, test } from "vitest";
import { dropSheet, newSession, newSheet, setAnswer, setId } from "@/lib/omr/session";
import { editedSheets, jpegSize, jpegsToPdf, logRows } from "@/lib/omr/export";

// JPEG nhỏ nhất đủ dùng cho kiểm tra: SOI + SOF0 (40x60, 3 kênh) + EOI
const jpg = (w: number, h: number) => new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00,
  0xff, 0xc0, 0x00, 0x11, 0x08, h >> 8, h & 255, w >> 8, w & 255, 0x03, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0,
  0xff, 0xd9,
]);

describe("Nhật ký sửa", () => {
  test("có SBD và họ tên theo danh sách lớp, bài đã sửa xếp theo SBD", () => {
    const s = newSession("t", "t");
    s.students = { "000002": "Nguyễn Văn B", "000001": "Trần Thị A" };
    const a = newSheet(s, "a.jpg"), b = newSheet(s, "b.jpg"), c = newSheet(s, "c.jpg");
    Object.assign(a, { ok: true, sbd: "000002", made: "0101", answers: { "I.1": "A" } });
    Object.assign(b, { ok: true, sbd: "000001", made: "0101", answers: { "I.1": "B" } });
    Object.assign(c, { ok: true, sbd: "000003", made: "0101", answers: { "I.1": "C" } });
    setAnswer(s, a, "I.1", "D");
    setAnswer(s, b, "I.1", "C");
    setId(s, c, { sbd: "000004" });
    dropSheet(s, c, "Ảnh mờ");
    const rows = logRows(s);
    expect(rows[0].slice(1)).toEqual(["000002", "Nguyễn Văn B", "a.jpg", "I.1", "A", "D", "GV"]);
    expect(rows[1].slice(1, 3)).toEqual(["000001", "Trần Thị A"]);
    for (const sh of [a, b]) sh.grade = { p1: 0, p2: 0, p3: 0, tong: 0, detail: {} };
    // bài đã bỏ không vào file PDF; xếp theo SBD
    expect(editedSheets(s).map((x) => x.name)).toEqual(["b.jpg", "a.jpg"]);
  });
});

describe("Ghép ảnh JPEG thành PDF", () => {
  test("đọc kích thước JPEG", () => {
    expect(jpegSize(jpg(40, 60))).toEqual({ w: 40, h: 60, c: 3 });
    expect(jpegSize(new Uint8Array([1, 2, 3]))).toBeNull();
  });
  test("mỗi ảnh 1 trang, bảng xref đúng vị trí", () => {
    const pdf = jpegsToPdf([jpg(40, 60), jpg(80, 50)]);
    const t = new TextDecoder("latin1").decode(pdf);
    expect(t.startsWith("%PDF-1.4")).toBe(true);
    expect(t).toContain("/Count 2");
    expect((t.match(/\/Type \/Page /g) ?? []).length).toBe(2);
    const xref = parseInt(t.slice(t.lastIndexOf("startxref") + 10));
    expect(t.slice(xref, xref + 4)).toBe("xref");
    const offs = [...t.slice(xref).matchAll(/^(\d{10}) 00000 n/gm)].map((m) => parseInt(m[1]));
    offs.forEach((o, k) => expect(t.slice(o).startsWith(`${k + 1} 0 obj\n`)).toBe(true));
  });
});
