// Nhập toạ độ phiếu tự thêm (như "Thêm toạ độ phiếu" của TN19).
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { parseCustomTemplates } from "@/lib/omr/engine";

const tpl = (over: Record<string, unknown>) => {
  const d = JSON.parse(readFileSync("public/omr/templates/phieu_phu_tho_20_2_2_toado.json", "utf8"));
  return new TextEncoder().encode(JSON.stringify({ ...d, ...over }));
};

describe("Nhập toạ độ phiếu", () => {
  test("file hợp lệ: lấy mã mẫu, tên có cấu trúc và chữ (tự thêm)", () => {
    const [t] = parseCustomTemplates([{ name: "phieu_truong_toi_toado.json", bytes: tpl({ template: "TRUONG-TOI", name: "Phiếu trường tôi" }) }]);
    expect(t.id).toBe("TRUONG-TOI");
    expect(t.file).toBe("phieu_truong_toi");
    expect(t.name).toBe("20-2-2 · Phiếu trường tôi (tự thêm)");
  });
  test("không phải file toạ độ / trùng mẫu có sẵn / thiếu ảnh ref -> báo lỗi", () => {
    expect(() => parseCustomTemplates([{ name: "a.json", bytes: new TextEncoder().encode('{"x":1}') }])).toThrow(/không phải file toạ độ/);
    expect(() => parseCustomTemplates([{ name: "a.json", bytes: tpl({}) }])).toThrow(/trùng mã mẫu có sẵn/);
    expect(() => parseCustomTemplates([{ name: "a.json", bytes: tpl({ template: "X", digit_ref: { file: "x_ref.png" } }) }])).toThrow(/x_ref\.png/);
    const ok = parseCustomTemplates([
      { name: "a.json", bytes: tpl({ template: "X", digit_ref: { file: "x_ref.png" } }) },
      { name: "x_ref.png", bytes: new Uint8Array([137, 80, 78, 71]) },
    ]);
    expect(ok[0].ref).toBe(btoa(String.fromCharCode(137, 80, 78, 71)));
    expect(() => parseCustomTemplates([{ name: "a.png", bytes: new Uint8Array([1]) }])).toThrow(/Chưa chọn file toạ độ/);
  });
});
