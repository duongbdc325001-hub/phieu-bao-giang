// Mã đề / SBD tô thiếu cột mà khớp duy nhất đáp án / danh sách lớp -> máy tự nhận (như tidy_ids của TN19 v63).
import { describe, expect, test } from "vitest";
import { autoIds, idProblems, newSession, newSheet, setId } from "@/lib/omr/session";
import { newKey } from "@/lib/omr/keys";

const mk = () => {
  const s = newSession("t", "t");
  s.keys = { "1201": newKey(), "1202": newKey(), "1203": newKey() };
  s.students = { "11120701": "A", "11120702": "B", "11120713": "C" };
  return s;
};

describe("Tự nhận mã đề / SBD tô thiếu", () => {
  test("mã đề khớp duy nhất đáp án, SBD khớp duy nhất danh sách lớp", () => {
    const s = mk();
    const a = newSheet(s, "a.jpg");
    Object.assign(a, { ok: true, sbd: "1????713", made: "??03", flags: ["sbd_2:trong", "made_1:trong"] });
    autoIds(s);
    expect(a.made).toBe("1203");
    expect(a.sbd).toBe("11120713");
    expect(s.log.map((l) => [l.muc, l.cu, l.moi, l.nguoi])).toEqual([["MADE", "??03", "1203", "Máy"], ["SBD", "1????713", "11120713", "Máy"]]);
    expect(idProblems(s, a).filter((p) => p.blocking)).toEqual([]);
  });
  test("không duy nhất / quá ít chữ số -> vẫn hỏi; thầy cô sửa tay thì máy không đè lại", () => {
    const s = mk();
    const b = newSheet(s, "b.jpg");
    Object.assign(b, { ok: true, sbd: "1112070?", made: "120?", flags: [] });
    autoIds(s);
    expect(b.made).toBe("120?");
    expect(b.sbd).toBe("1112070?");
    const c = newSheet(s, "c.jpg");
    Object.assign(c, { ok: true, sbd: "??????13", made: "1201", flags: [] });
    autoIds(s);
    expect(c.sbd).toBe("??????13");          // 2 chữ số: chưa đủ để đoán
    s.keys = { "1201": newKey(), "1202": newKey() };
    const d = newSheet(s, "d.jpg");
    Object.assign(d, { ok: true, sbd: "11120701", made: "?202", flags: [] });
    autoIds(s);
    expect(d.made).toBe("1202");
    setId(s, d, { made: "1201" });
    autoIds(s);
    expect(d.made).toBe("1201");
  });
  test("SBD / mã đề chỉ tô rất nhạt (to_nhat) mà khớp -> không hỏi xác nhận", () => {
    const s = mk();
    const e = newSheet(s, "e.jpg");
    Object.assign(e, { ok: true, sbd: "11120702", made: "1202", flags: ["sbd_3:to_nhat", "made_2:to_nhat"] });
    expect(idProblems(s, e)).toEqual([]);
    e.flags = ["sbd_3:nghi_ngo"];
    expect(idProblems(s, e).map((p) => p.code)).toEqual(["sbd_mo"]);
  });
});
