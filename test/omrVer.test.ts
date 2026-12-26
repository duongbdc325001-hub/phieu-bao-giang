// Lõi lấy kèm ?v=OMR_VER: phải trùng tên cache của service worker để bản mới đưa lên được tải ngay.
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { OMR_VER } from "@/lib/omr/engine";

test("OMR_VER trùng CACHE của sw.js", () => {
  const sw = readFileSync("public/omr/sw.js", "utf8");
  expect(/const CACHE = "([^"]+)"/.exec(sw)?.[1]).toBe(OMR_VER);
});
