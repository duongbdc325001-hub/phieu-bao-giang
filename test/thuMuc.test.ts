// Chọn cả thư mục ảnh: chỉ lấy ảnh / PDF, xếp theo đường dẫn (số theo giá trị như Windows).
import { expect, test } from "vitest";
import { isSheetFile, sortFiles } from "@/lib/omr/sources";

const f = (path: string, type = "") => {
  const x = new File(["x"], path.split("/").pop()!, { type });
  Object.defineProperty(x, "webkitRelativePath", { value: path });
  return x;
};

test("lọc file và xếp thứ tự", () => {
  const fs = [f("lop/anh10.jpg", "image/jpeg"), f("lop/Thumbs.db"), f("lop/anh2.JPG"), f("lop/de.xlsx"), f("lop/a/scan.pdf", "application/pdf"), f("lop/anh1.heic")];
  const ok = sortFiles(fs.filter(isSheetFile)).map((x) => (x as File & { webkitRelativePath: string }).webkitRelativePath);
  expect(ok).toEqual(["lop/a/scan.pdf", "lop/anh1.heic", "lop/anh2.JPG", "lop/anh10.jpg"]);
});

test("file mất đuôi (app quét tài liệu đặt tên “12.su-25-12pdf”): nhận theo byte đầu", async () => {
  const { sheetFiles, sniffKind } = await import("@/lib/omr/sources");
  const pdf = new File(["%PDF-1.4\n%..."], "12.su-25-12pdf");
  const jpg = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10])], "anh_khong_duoi");
  const rac = new File(["PK\u0003\u0004 docx"], "bao_cao");
  expect(await sniffKind(pdf)).toBe("pdf");
  expect(await sniffKind(jpg)).toBe("image");
  expect(await sniffKind(rac)).toBe(null);
  expect((await sheetFiles([rac, pdf, jpg])).map((x) => x.name)).toEqual(["12.su-25-12pdf", "anh_khong_duoi"]);
});
