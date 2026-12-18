# Bàn giao cho Claude – Web chấm bài trắc nghiệm

> Cập nhật: 18/12/2026. Khi làm việc với phần chấm bài của repo này, đọc file này trước.
> Chủ dự án: **thầy Dương**, giáo viên Toán THPT (Phú Thọ).

## 1. Cách làm việc với thầy
- Thầy viết tiếng Việt ngắn, hay không dấu hoặc gõ sai. Trả lời **ngắn gọn**, bằng tiếng Việt.
- Câu có "chưa làm gì" / "trả lời ngắn gọn" / "bàn" -> chỉ phân tích, đề xuất, **không sửa gì**.
- Việc lớn, nhiều phương án -> đưa phương án ngắn gọn để thầy chọn, rồi mới làm.
- Bản web phải **tinh gọn hơn** app máy tính TN19: chỉ giữ đường chính "có đáp án → chụp → xem điểm".
- **Không đổi ngưỡng đọc của lõi khi chưa kiểm tra hồi quy trên ảnh thật.**
- Đẩy: tạo nhánh -> PR -> thầy xem bản thử Vercel -> thầy nói "gộp" / "đưa lên trang chính" mới gộp vào `main`.

## 2. Tổng quan
- Trang: https://phieu-bao-giang.vercel.app/dashboard/cham-bai (Vercel tự deploy từ `main`).
  Tài liệu chi tiết: `CHAM_BAI.md`, `wasm/README_WASM.md`.
- Lõi chấm C++ chạy **trên điện thoại** bằng WebAssembly (~5 MB, tải 1 lần, chấm được khi mất mạng).
  Ảnh không gửi lên máy chủ; bài chấm + ảnh phiếu đã nắn lưu IndexedDB của trình duyệt (không lưu ảnh gốc).
  iPhone: Safari iOS 15.2+ (16.4+ dùng bản SIMD nhanh gấp ~2).
- **Lõi dùng chung với app máy tính TN19** (`wasm/omr_core.cpp` = lõi TN19 + phần cuối "bổ sung cho app điện thoại":
  `omr_read2`, `omr_detect`, `omr_annotate`, QR). Sửa lõi: sửa ở TN19 rồi chép đè phần đầu, giữ nguyên phần cuối.
  Đối chiếu 179 phiếu thật: 178 giống hệt TN19 (phiếu còn lại chụp sai mẫu).

## 3. Giao diện (3 bước, PR #14)
- ① **Đáp án**: THANG ĐIỂM ở trên; 2 nút to **Quét QR đáp án** / **File Excel**; "Cách khác…" (Nhập tay, Dán, Ảnh có QR);
  **Nâng cao** chỉ còn danh sách lớp + bỏ qua soát SBD.
- ② **Chấm**: nút to **CHỤP PHIẾU** (camera chấm xong mới chuyển phiếu, hiện "SBD · Mã · điểm"), dòng nhỏ chọn ảnh / PDF;
  danh sách phiếu ngay dưới (xanh ổn, vàng/đỏ cần xem có ghi lý do), bấm phiếu cần xem là soát.
- ③ **Kết quả**: còn chỗ cần xem thì soát trước (1 danh sách chung: phiếu / mã đề trước, câu sau);
  xong thì bảng điểm + ô **Tra bài (phúc khảo)** + Xuất Excel + ảnh đã chấm (.zip); Thống kê thu gọn.
- Không hiện: chọn mẫu phiếu (tự nhận ở phiếu đầu rồi khoá), mức soát (cố định "Vừa" cho bài mới), số câu từng phần.

## 4. Mẫu phiếu và quy tắc
- 16 mẫu trong `public/omr/templates/` (15 mẫu của TN19 + Toán 12-4-6). Mẫu có `digit_ref` tải kèm `*_ref.png`
  (ảnh chữ số SBD / mã đề). Danh sách + tên hiển thị: `TEMPLATES`, `TEMPLATE_INFO` trong `src/lib/omr/engine.ts`;
  thêm mẫu thì sửa cả `public/omr/sw.js` (danh sách cache).
- Mẫu cũ "Cục QLCL có ô giám thị" (`PTN-40-8-6-GT`) gộp vào "Bộ GD&ĐT 40 câu" qua `ALIAS` trong engine.ts.
- **Mỗi lô 1 mẫu phiếu**: khoá ở phiếu đầu; phiếu nắn không được chỉ thử bộ toạ độ cùng phiếu (`tplFamily`:
  8 ô mốc to ↔ A4 có phách; Phú Thọ 3 ↔ 4 ô góc), vẫn không được -> "Không khớp mẫu phiếu của lô" (controller.ts).
- Máy ≥ 8 GB RAM đưa ảnh vào lõi như TN19 (ảnh > 3600 px thu về 3300 px); máy khác / iPhone 2600 px (`readSide`).

## 5. File chính
`src/components/cham-bai/{SessionView,StartTab,ScanTab,ReviewTabs,ResultsTab,CameraScan,BubbleView}.tsx`,
`src/lib/omr/{engine,controller,session,keys,export,daoDe,store}.ts`,
`public/omr/{omr.js,omr.wasm,omr-simd.wasm,omr-worker.js,sw.js,templates/}`, `wasm/{omr_core.cpp,omr_web.cpp,build.sh}`.

## 6. Build và kiểm tra
- Lõi wasm (khi sửa `omr_core.cpp`): emscripten 3.1.50 + OpenCV 4.10 wasm (bản thường và SIMD),
  `OCV=… OCV_SIMD=… ./wasm/build.sh`. Máy build cloud bị chặn tải emsdk -> dùng emscripten 3.1.50 clone từ GitHub
  + LLVM 18 của Ubuntu (`LLVM_ROOT=/usr/lib/llvm-18/bin`) + binaryen 116 tự build.
- Trước khi đẩy: `npx tsc --noEmit`, `npm test` (37 test), `npx eslint src/components/cham-bai src/lib/omr`
  (88 lỗi eslint ở các trang khác có từ trước). `next build` cục bộ lỗi vì không tải được Google Fonts – Vercel build được.
- Thử giao diện cục bộ: tạm bỏ `next/font/google` trong `src/app/layout.tsx`, tạo trang tạm ngoài `/dashboard`
  (dashboard cần đăng nhập Supabase) render `<SessionView id=…/>`, chạy `next dev --webpack`, chụp bằng Chrome headless;
  xong thì hoàn nguyên, không commit trang tạm.
- Ảnh thật để kiểm tra hồi quy không có trong repo: xin thầy gửi lại khi cần.

## 7. Việc có thể làm tiếp
- Kiểu SBD "chỉ tô vài số" như TN19 (hiện phiếu tô 6/8 số báo "SBD tô thiếu" nếu không bật "Bỏ qua soát SBD").
- Gửi ảnh + điểm từ điện thoại về app TN19 trên máy tính (qua Wi‑Fi / QR) – chưa làm.
- Camera dò phiếu dùng mẫu đầu tiên khớp (chỉ để chụp/QC, không ảnh hưởng điểm).
- Chưa thử camera trên điện thoại thật – chờ thầy báo thời gian chấm mỗi phiếu và lỗi.
