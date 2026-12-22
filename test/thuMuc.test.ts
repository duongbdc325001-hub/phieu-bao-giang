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
