# Bàn giao cho Claude – Phần mềm chấm trắc nghiệm TN19 + web chấm bài

> Cập nhật: 18/12/2026. Khi mở cuộc trò chuyện mới, đọc file này trước rồi mới làm.
> Chủ dự án: **thầy Dương**, giáo viên Toán THPT (Phú Thọ), điện thoại 0989532111.

## 1. Cách làm việc với thầy
- Thầy viết tiếng Việt ngắn, hay không dấu hoặc gõ sai. Trả lời **ngắn gọn**, bằng tiếng Việt.
- Câu có "chưa làm gì" / "trả lời ngắn gọn" / "bàn" -> chỉ phân tích, đề xuất, **không sửa gì**.
- Việc lớn, nhiều phương án -> đưa phương án ngắn gọn để thầy chọn, rồi mới làm.
- Thầy thích làm xong ngay, có bản để thử (zip TN19 / link web).
- **Ràng buộc cố định:**
  - Không gửi mã nguồn và thư mục `cong_cu_rieng_KHONG_GUI` (có khoá tạo mã gia hạn) cho người khác; chỉ gửi bộ cài.
  - Xoá file trên máy thầy phải xin phép; nếu không thì chuyển vào thư mục con `_to_delete\`.
  - **Không đổi ngưỡng đọc khi chưa kiểm tra hồi quy trên ảnh thật.**
  - Mọi thay đổi lõi phải sửa **cả** `omr_engine.py` **và** `loi_cpp/src/omr_core.cpp`, rồi so 2 bản.
  - Thầy KHÔNG muốn soát theo lưới, KHÔNG muốn thanh chỉnh độ nhạy.

## 2. App máy tính TN19 (Windows)
- Tên: **TN19**, tiêu đề "TN19-Dương-0989532111". Tkinter + PyInstaller + lõi C++ `omr.dll` (OpenCV 4.10).
- **Bản mới nhất: v56.** Mã nguồn: `D:\0.phan mem cham thi+Đảo đề\ap laptopC++\cham_trac_nghiem_v56.zip`
  (thầy giải nén, chạy `tao_bo_cai.bat` -> `CaiDat_ChamTracNghiem_v56.exe`). Bản cài ở
  `C:\Users\Admin\AppData\Local\Programs\ChamTracNghiem\` (mẫu thêm: `mau_phieu_them\`).
- Tăng phiên bản: `VERSION='vNN'` trong `app_cham.py`, `"vNN"` trong `bo_cai/ChamTracNghiem.iss`,
  `_vNN.exe` trong `tao_bo_cai.bat`, thêm mục "## Mới vNN" ở đầu `HUONG_DAN.md`.
- File chính: `app_cham.py` (cửa sổ chính, Nâng cao, Tra bài), `cham_nhanh.py` (màn Chấm nhanh: thang điểm + 3 thẻ
  Đáp án / Phiếu bài thi / Danh sách lớp + nút CHẤM), `cham_core.py` (đọc lô, soát, xuất Excel, thư mục kết quả),
  `omr_engine.py` (lõi Python), `loi_cpp/src/omr_core.cpp` (lõi C++), `mau_tool*.py` ("Định phiếu" – tạo toạ độ),
  `file_mau.py`, `cai_dat.py`, `mau_phieu/*.json` (toạ độ phiếu, `*_ref.png` = ảnh chữ số SBD/mã đề).
- Kết quả lưu: `D:\TN19_KetQua\<Năm học>\<Kì>\<Tên lần chấm>\` (chép ảnh gốc vào `Anh goc\`, có Tra bài phúc khảo).
- Build `omr.dll` (cross-compile từ Linux, MinGW + OpenCV 4.10 tĩnh):
  `x86_64-w64-mingw32-g++-posix -O3 -std=c++17 -shared -DOMR_BUILD -I$I/include/opencv4 -Iloi_cpp/src loi_cpp/src/omr_core.cpp -o omr.dll -L$I/lib -L$I/lib/opencv4/3rdparty -lopencv_calib3d4100 -lopencv_features2d4100 -lopencv_flann4100 -lopencv_imgcodecs4100 -lopencv_imgproc4100 -lopencv_core4100 -llibjpeg-turbo -llibpng -lzlib -static -static-libgcc -static-libstdc++ -lole32 -luuid -lcomdlg32 -lgdi32 -luser32`
  (`$I` = thư mục cài OpenCV cho MinGW; phải tự build lại nếu môi trường mới), rồi `strip`.

### Thông số lõi (giống nhau ở Python và C++)
- `SECOND_REL=0.5` (ô thứ hai ≥ 50% ô đậm nhất mới tính tô thêm), `NETLA_MIN=0.025`, `NETLA_REL=0.15`
  (nét lạ: ô bị phủ phải có điểm ≥ max(0.025, 0.15×ink) và cover − cover_base > 0.08), `SMUDGE=0.25`
  (vết bẩn < 0.25×ink coi là trống), cover_r 0.78 viền đen / 0.92 viền đỏ.
- v53: khối **SBD / mã đề luôn xét riêng** khi tính "căn chỉnh kém" (kể cả mẫu tự tạo không có `digit_groups`)
  -> hết báo "Mã đề tô nhạt" oan.
- v55: JSON lõi có thêm `page_in`, `page_vis` (khung trang mẫu nằm trong ảnh) – hiện chưa dùng để chọn mẫu.

### Mẫu phiếu (15 mẫu có sẵn)
40-8-6 Bộ GD&ĐT (có ref) · 40-8-6 8 ô mốc to (M8) · **A4 4 mã đề có phách** (cùng phiếu với M8 nhưng khung bao cả
phần phách – v55) · 40-8-6 cấu trúc Bộ · Phú Thọ 20-2-2, 28-2-4, 40-8-6 (3 ô góc và 4 ô góc) · KTCK Phú Thọ 28-2-2
(SBD 6 và 8 số) · HSG Phú Thọ 50-10-12 (có ref) · 50-10-12 (có ref) · 32-6-12 v2 · QM 2025 · 40 câu TN Team (có ref).

### Quy tắc "mỗi lô 1 mẫu phiếu" (v54–v55)
- Tự nhận mẫu trên 5 bài rải đều trong lô, lấy mẫu nhiều phiếu nhất, **khoá cho cả lô**; bài không khớp -> Cần xem
  "Không khớp mẫu phiếu của lô", không tự đổi mẫu. Có cảnh báo nếu 5 bài thử ra 2 loại phiếu.
- Các bộ toạ độ **cùng một phiếu** (cùng layout, mọi ô trùng sau co giãn: `cham_core._same_form`, `tpl_family`) là
  một họ: dùng mẫu chính trước, bộ khác chỉ khi bài đó không nắn được (vd Phú Thọ 3 ↔ 4 ô góc; M8 ↔ A4 có phách).

### Lịch sử gần đây
- v51: bớt báo nét lạ / tô nhiều ô (SECOND_REL, NETLA). v52: giao diện gọn, Thêm toạ độ phiếu, Định phiếu,
  thư mục `D:\TN19_KetQua`, Tra bài, tuỳ chọn không tạo ảnh/PDF. v53: sửa báo "Mã đề tô nhạt" oan (mẫu tự tạo).
  v54: mỗi lô 1 mẫu phiếu. v55: thêm mẫu A4 có phách, ảnh kết quả đủ cả phiếu. v56: ô kéo thả chỉ còn chữ
  "Kéo thả vào đây", Nâng cao hiện đầy đủ (Đáp án → Phiếu bài thi → Danh sách lớp → Thư mục), không reset mẫu phiếu.
- Đã xoá khỏi máy thầy (chuyển vào `mau_phieu_them\_to_delete\`): `phieu_moi_toado.json` (44 câu, lỗi lấy hàng chữ
  A B C D làm câu) và bản A4 cũ.

### Việc còn treo (TN19)
- Thầy chưa thử v52–v56 trên Windows (kéo thả, tạo `D:\TN19_KetQua`, Tra bài, Thêm toạ độ, cảnh báo mẫu).
- Đề xuất chưa làm: bỏ hẳn chữ "Kéo thả vào đây"; chặn thêm toạ độ trùng mẫu đã có; Định phiếu tự ghi
  `digit_groups` cho SBD/mã đề; bảng "chấm thử 5 bài" có nút xác nhận; dùng ô mốc khác khi mất 1 góc;
  chép cả file PDF vào "Anh goc".
- Hướng "Scan từ điện thoại -> ảnh bay về máy chấm": thầy chọn dùng web app (mục 3). Bước 2 (gửi ảnh + điểm từ
  điện thoại về TN19 qua Wi‑Fi/QR) **chưa làm**.

## 3. Web chấm bài (Next.js, Vercel)
- Repo GitHub: `duongbdc325001-hub/phieu-bao-giang` (nhánh `main`, Vercel tự deploy).
  Trang: https://phieu-bao-giang.vercel.app/dashboard/cham-bai . Đọc `CHAM_BAI.md`, `wasm/README_WASM.md`.
- Lõi chấm chạy **trên điện thoại** (WebAssembly, ~5 MB, tải 1 lần, chấm được khi mất mạng); ảnh không gửi lên
  máy chủ; bài chấm + ảnh phiếu đã nắn lưu IndexedDB của trình duyệt (không lưu ảnh gốc). iPhone: Safari iOS 15.2+.
- **PR #13 (đã gộp):** `wasm/omr_core.cpp` = lõi TN19 + phần riêng của web (omr_detect, QR, annotate);
  16 mẫu = 15 mẫu TN19 + Toán 12-4-6; mẫu "Cục QLCL có ô giám thị" gộp vào Bộ GD&ĐT 40 câu (ALIAS trong
  `src/lib/omr/engine.ts`); máy ≥ 8 GB RAM đưa ảnh vào lõi như TN19, máy khác 2600 px. Đối chiếu 179 phiếu thật:
  178 giống hệt TN19. Camera: chấm xong mới chuyển phiếu, hiện "SBD · Mã · điểm".
- **PR #14 (đã gộp):** giao diện gọn 3 bước: ① Đáp án (THANG ĐIỂM + Quét QR / File Excel, "Cách khác…", Nâng cao =
  danh sách lớp + bỏ soát SBD) ② Chấm (nút CHỤP PHIẾU to, danh sách phiếu, bấm phiếu cần xem là soát)
  ③ Kết quả (soát chỗ cần xem trước, rồi bảng điểm + Tra bài + Xuất Excel, Thống kê thu gọn).
  Mỗi lô 1 mẫu (khoá ở phiếu đầu, họ mẫu `tplFamily` trong engine.ts). Mức soát cố định "Vừa" cho bài mới.
- File chính: `src/components/cham-bai/{SessionView,StartTab,ScanTab,ReviewTabs,ResultsTab,CameraScan}.tsx`,
  `src/lib/omr/{engine,controller,session,keys,export}.ts`, `public/omr/{omr.js,omr.wasm,omr-simd.wasm,omr-worker.js,sw.js,templates/}`.
- **Build lõi wasm** (khi sửa `omr_core.cpp`): emscripten 3.1.50 + OpenCV 4.10 wasm (2 bản: thường và SIMD),
  `OCV=… OCV_SIMD=… ./wasm/build.sh`. Máy build cloud bị chặn tải emsdk -> đã dùng emscripten 3.1.50 clone từ
  GitHub + LLVM 18 của Ubuntu (`LLVM_ROOT=/usr/lib/llvm-18/bin`) + binaryen 116 tự build.
  Sửa lõi: sửa ở TN19 rồi chép đè phần đầu `wasm/omr_core.cpp`, **giữ phần cuối "bổ sung cho app điện thoại"**.
- Kiểm tra trước khi đẩy: `npx tsc --noEmit`, `npm test` (37 test), `npx eslint src/components/cham-bai src/lib/omr`
  (88 lỗi eslint ở các trang khác có từ trước, không phải của phần chấm bài). `next build` cục bộ lỗi vì không tải
  được Google Fonts – bình thường, Vercel build được.
- Đẩy: tạo nhánh -> PR -> thầy xem bản thử Vercel -> thầy nói "gộp" / "đưa lên trang chính" mới gộp.
- Việc web còn có thể làm: kiểu SBD "chỉ tô vài số" như TN19 (hiện phiếu tô 6/8 số báo "SBD tô thiếu" nếu không
  bật "Bỏ qua soát SBD"); camera dò phiếu dùng mẫu đầu tiên khớp (chỉ để chụp/QC, không ảnh hưởng điểm).

## 4. Bộ ảnh thật để kiểm tra hồi quy
Ảnh thật nằm trong máy làm việc cũ của Claude (không còn ở cuộc trò chuyện mới). Muốn kiểm tra lại thì xin thầy
gửi lại ảnh. Các bộ đã dùng: real1 (32-6-12, 15 tờ), real2 (40-8-6 M8, 16), real3 (6), real4 (Bộ GD 40 câu, 15),
real5 (50-10-12, 3), t12 (Phú Thọ 40, 15), de1 (HSG, 51), q2 (HSG Địa, 47), k12 (A4 có phách, 11 – lô "bai-KT-Quy").
Kết quả chuẩn v56: không lô nào đổi đáp án so với v51.
