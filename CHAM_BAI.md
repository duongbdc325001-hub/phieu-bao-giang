# Chấm bài trắc nghiệm (menu “Chấm bài”)

Chấm phiếu trắc nghiệm bằng camera điện thoại, ngay trong web. Dùng **nguyên lõi C++ của app Android chấm trắc nghiệm v1.5.3**
(biên dịch sang WebAssembly), nên kết quả **giống hệt app**. Chạy trên Android Chrome, iPhone Safari (iOS 15.2+) và máy tính.
Ảnh phiếu xử lý trên máy người dùng, không gửi lên server, không tốn tài nguyên Vercel.

## Dùng
1. Menu **Chấm bài** → **Bài chấm mới**. Hoặc ở **Đảo đề**, tạo mã đề xong bấm **✅ Chấm bài này** để vào thẳng với đáp án sẵn.
2. 3 bước (xem "Giao diện web gọn – 3 bước" bên dưới). Trước 12/2026 là 5 bước giống app:
   - ① Đáp án: **nhập tay** (chạm chọn A/B/C/D, Đ/S, gõ số phần III; sửa / chép sang mã khác), dán chữ / Excel / QR, danh sách lớp, thang điểm.
   - ② Chụp: camera tự chụp khi phiếu đứng yên, hoặc chọn ảnh có sẵn.
   - ③ Soát SBD / mã đề.
   - ④ Soát câu lỗi.
   - ⑤ Điểm: xuất Excel 6 trang và ảnh đã chấm.
3. Mẫu phiếu tự nhận khi chấm (`public/omr/templates/`):
   - **Phiếu 40 câu Cục QLCL** (40-8-6, có ô Giám thị 1, 2; nay dùng mẫu `phieu_bo_gddt_40cau` của TN19): đọc được cả bản in màu hồng gốc
     (`print/phieu_40_8_6_cuc_qlcl.pdf`) lẫn bản photo đen trắng. Toạ độ đo từ phiếu quét thật, khớp PDF gốc (lệch < 1,6pt).
   - **Phiếu Toán 12-4-6 thi THPT không phách** (`phieu_toan_12_4_6`, `print/phieu_toan_12_4_6.pdf`): SBD 3 số, mã đề 3 số.
     Mã đề 3 số trên phiếu tự khớp với đáp án dù đáp án ghi 101 hay 0101.
   - 40-8-6 và 32-6-12 của app (PDF để in: `public/omr/print/`).

## Các phần đã thêm
| Đường dẫn | Nội dung |
|---|---|
| `src/app/dashboard/cham-bai/` | Trang danh sách bài chấm và trang chấm `[id]` |
| `src/components/cham-bai/` | Giao diện: camera, soát lỗi, kết quả |
| `src/lib/omr/` | Đọc đáp án, chấm điểm, xuất Excel (dịch sát `session.dart`, `keys.dart`, `export.dart`), gọi lõi, lưu IndexedDB, nối đảo đề |
| `public/omr/` | Lõi `omr.wasm` + `omr.js`, worker, service worker (chấm khi mất mạng), mẫu phiếu, PDF in phiếu, file mẫu |
| `public/dao-de.html` | Thêm nút “✅ Chấm bài này” |
| `src/app/dashboard/layout.tsx` | Thêm mục menu “Chấm bài” |
| `next.config.ts` | Header cho service worker và bộ nhớ đệm lõi |
| `wasm/` | Mã nguồn C++ để build lại lõi (xem `wasm/README_WASM.md`) |
| `test/` | 40 kiểm thử (port từ `core_test.dart` + nối đảo đề): `npm test` |
| `supabase/migrations/` | (tuỳ chọn) bảng `cham_bai` để đồng bộ điểm |

## Giao diện web gọn – 3 bước (12/2026)
Bản web tinh gọn hơn app máy tính TN19: chỉ giữ đường chính "có đáp án → chụp → xem điểm".
- ① **Đáp án**: THANG ĐIỂM ở trên; 2 nút to **Quét QR đáp án** / **File Excel**; "Cách khác…" (Nhập tay, Dán, Ảnh có QR).
  **Nâng cao** chỉ còn: danh sách lớp, bỏ qua soát SBD. Mẫu phiếu tự nhận rồi khoá; mức soát cố định "Vừa" cho bài mới.
- ② **Chấm**: 1 nút rất to **CHỤP PHIẾU** (camera chấm xong mới chuyển phiếu), dòng nhỏ "hoặc chọn ảnh / PDF scan";
  danh sách phiếu ngay dưới – chấm xanh ổn, vàng / đỏ cần xem (ghi rõ lý do), bấm phiếu là soát luôn phiếu đó.
- ③ **Kết quả**: còn chỗ cần xem thì hiện 1 danh sách chung (phiếu / mã đề trước, câu sau, "Soát lần lượt"); xong thì
  Xuất Excel, ảnh đã chấm, bảng điểm có ô **Tra bài (phúc khảo)**; phổ điểm, câu nhiều HS sai thu vào "Thống kê".
- **Mỗi lô chỉ 1 mẫu phiếu**: khoá theo phiếu đầu. Phiếu nắn không được thì chỉ thử các bộ toạ độ khác của CÙNG phiếu
  (8 ô mốc to ↔ A4 có phách; Phú Thọ 3 ↔ 4 ô góc); vẫn không được thì báo "Không khớp mẫu phiếu của lô" ở Cần xem.

## Chấm trên máy tính: nhanh hơn, đủ nét như TN19 (22/12/2026)
- PDF scan: `pdfJpeg.ts` lấy thẳng ảnh JPEG nhúng (mỗi trang 1 ảnh, như `pdf_to_images` của TN19), không vẽ lại trang
  bằng pdf.js -> nhanh, ảnh đủ cỡ. Trên 2 PDF thật (51 + 24 trang): ảnh lấy ra trùng từng byte với `pdfimages -j`.
  Không phải PDF scan (số ảnh ≠ số trang) thì vẫn vẽ lại (3300 px trên máy tính).
- Ảnh JPG/PNG trên máy tính: đưa thẳng file vào lõi (lõi xoay EXIF, thu nhỏ > 3600 px về 3300 px như TN19).
- Máy tính chấm tới 6 phiếu cùng lúc (1 nửa số luồng CPU, vd 12 luồng -> 6; RAM từ 8 GB).

## Giảm soát SBD / mã đề tô nhạt (= TN19 v63, 22/12/2026)
- Lõi: cột SBD / mã đề tô rất nhạt nhưng ô đó nổi hẳn cả cột (>= 0.04 và >= 3 lần ô thứ hai) -> nhận chữ số, cờ
  `to_nhat`; **chỉ khi nhờ vậy cả trường đủ số** (cột bỏ trống có vết tẩy vẫn là trống).
- `autoIds` (gọi trong `mutate`): mã đề tô thiếu cột khớp duy nhất đáp án -> nhận; SBD tô thiếu cột (>= 3 chữ số đã
  đọc) khớp duy nhất danh sách lớp -> nhận. Ghi nhật ký "Máy"; đáp án / danh sách đổi thì tính lại; GV sửa tay thì thôi.
- Chỉ có cờ `to_nhat` mà khớp danh sách lớp / đáp án -> không hỏi "tô nhạt, cần xác nhận".
- Lô "Đề 2" (51 phiếu tô rất nhạt): phiếu phải soát SBD/mã đề 26 -> 18. 310 phiếu thật: lõi web = TN19 v63 native.

## Nhập toạ độ phiếu (22/12/2026)
- Bước ① → **Nâng cao** → **Nhập toạ độ phiếu**: chọn file `*_toado.json` (tạo bằng "Định phiếu" của TN19, kèm ảnh
  `*_ref.png` nếu toạ độ có `digit_ref`). Kiểm tra như TN19 (`add_template_files`): phải có `bubbles`, `corner_markers`,
  `layout`; trùng mã mẫu có sẵn thì báo; cùng mã mẫu tự thêm thì thay bản cũ.
- Lưu trong trình duyệt của máy đó (localStorage `omr_mau_phieu_them`), dùng được khi mất mạng; máy khác phải nhập lại.
  Thêm/xoá mẫu thì lõi tự khởi động lại để nạp. Mẫu lõi không nạp được thì bỏ ra và báo, không làm hỏng các mẫu khác.

## Theo TN19 v60–v62 (22/12/2026)
- Lõi = TN19 v60: **chỉnh từng ô theo viền in** (`refine_bubbles`). Giấy cong (scan/chụp điện thoại) làm các hàng trong
  1 cột lệch khác nhau -> vòng đo đè viền ô/khung, Phần III đọc thừa số 9 (2,1 -> 2,19). Nay mỗi khối trả lời khớp
  mặt cong theo viền in thật. Không đổi ngưỡng. Đối chiếu 259 phiếu thật (lô HSG Địa + lô A4 có phách): chỉ phiếu
  bị cong thay đổi, và đổi đúng.
- Kết quả: sheet **"Nhat ky sua"** thêm cột **SBD**, **Họ tên**; nút **"Ảnh N bài đã sửa (1 file PDF)"** gom ảnh đã
  chấm của các bài giáo viên sửa tay (xếp theo SBD, mỗi bài 1 trang A4; tạo PDF ngay trên máy, không thêm thư viện).

## Dùng chung lõi với app máy tính TN19 (12/2026)
- `wasm/omr_core.cpp` nay là lõi của **TN19** (bản máy tính, v56) + giữ nguyên phần riêng của web/điện thoại
  (dò phiếu trên camera `omr_detect`, đo độ nét, QR đáp án, vẽ ảnh đã chấm). Cùng ảnh -> web và TN19 cho kết quả
  **giống nhau**: đối chiếu 179 phiếu thật (9 lô, 6 loại phiếu) giống từng câu, SBD, mã đề, cờ lỗi (178/179;
  phiếu còn lại là phiếu chụp sai mẫu, cả hai đều không đọc được SBD/mã đề).
- Có các sửa của TN19: bớt báo nét lạ / tô 2 ô oan (vết tẩy, viền ô), bớt báo "mã đề tô nhạt" ở mẫu tự tạo,
  vết bẩn mờ coi là trống, Phần III ô tẩy chưa sạch, dò 3 ô góc khi mất 1 góc, ảnh điện thoại quá lớn tự thu nhỏ.
- **Mẫu phiếu dùng chung với TN19** (15 mẫu; bỏ mẫu 50-10-12 chung 12/2026, `public/omr/templates/`): thêm Phú Thọ 20-2-2, 28-2-4, 40-8-6 (3 và 4 ô góc),
  KTCK Phú Thọ 28-2-2, HSG Phú Thọ 50-10-12, A4 4 mã đề có phách, 40-8-6 8 ô mốc to, Bộ GD&ĐT 40 câu, 40 câu TN Team.
  Mẫu nào có `digit_ref` thì web tải kèm ảnh `*_ref.png` (chữ số in sẵn của SBD / mã đề) để căn SBD, mã đề như TN19.
- Mẫu cũ "Phiếu 40 câu Cục QLCL" (`phieu_40_8_6_gt`) gộp vào "Bộ GD&ĐT 40 câu" (cùng phiếu, đọc mã đề chắc hơn);
  bài chấm cũ khoá mẫu cũ vẫn chấm tiếp (tự đổi mã mẫu).
- Camera mặc định **chấm xong phiếu mới chuyển** (biểu tượng ✓ xanh): chụp -> kiểm tra nhanh ảnh (~0,2 s, mờ / thiếu ô mốc
  thì kêu 2 tiếng và tự chụp lại) -> chờ chấm xong -> hiện khung kết quả "SBD · Mã đề · điểm" (xanh: ổn, vàng: có chỗ cần
  soát, đỏ: SBD / mã đề chưa rõ hoặc không có trong đáp án; xanh dương: phiếu vừa chấm rồi) và bíp theo kết quả,
  rồi mới cho đặt phiếu tiếp. Bấm ⚡ để chụp nhanh, đọc ngầm như trước.
- Máy từ 8 GB RAM đưa ảnh vào lõi như TN19 (ảnh > 3600 px thu về 3300 px); máy ít RAM / iPhone giữ 2600 px cho nhẹ.
- Sửa lõi: sửa ở TN19 (`loi_cpp/src/omr_core.cpp`) rồi chép sang `wasm/omr_core.cpp`, giữ phần cuối file
  ("bổ sung cho app điện thoại") – xem `wasm/README_WASM.md`.

## Theo app v1.7.2
- Lõi C++ 1.7.2 (đã gắn phần tăng tốc, kết quả trùng khít lõi app trên 61 ảnh): tìm ô mốc bị máy scan làm rỗ hạt,
  phiếu mất 1 góc, SBD / mã đề tô nhạt. Đọc thêm được 4 ảnh scan mà lõi cũ không đọc được.
- Mẫu phiếu **50-10-12** (`phieu_50_10_12`): SBD 8 số, mã đề 4 số.
- Mẫu phiếu **QM 2025 – A4** (`phieu_qm_2025`): 40-8-6, SBD 6 số, mã đề 3 số. In bằng `public/omr/print/phieu_qm_2025.pdf`.
- ① Đáp án → **Mẫu phiếu**: tự nhận ở phiếu đầu rồi khoá (mặc định) / chỉ 1 mẫu / thử tất cả. Phiếu khác mẫu đang khoá
  tự được đọc lại với mọi mẫu (web không giữ ảnh gốc nên không có nút "Đọc lại" như app).
- ① Đáp án → **Mức soát** Nhanh / Vừa / Kỹ (như app 1.6). Bài chấm mới dùng mức chọn gần nhất.
- Xem đáp án: sửa / xoá từng mã đề.
- Camera **kiểm tra ảnh rồi mới chuyển phiếu** (mặc định bật, biểu tượng ✓ xanh; bấm để chuyển sang ⚡ chụp nhanh).
  Khác app 1.7.1 (đọc hết phiếu mới bíp, máy yếu mất vài giây): chụp xong kiểm tra nhanh ảnh ~1200px trên luồng camera
  (độ nét >= 40, khớp >= 75% ô mốc; ~0,2 s), đạt thì bíp 1 tiếng, phần đọc đáp án chạy ngầm. Không đạt thì kêu 2 tiếng trầm,
  bỏ ảnh, tự chụp lại; 3 lần liền không đạt thì giữ ảnh và thôi tự chụp tới khi phiếu được lấy ra.
  Ngưỡng đo trên ảnh thật: ảnh còn đọc được có độ nét >= 70 (ảnh nét 2000-5000), ảnh mờ hỏng <= 5.

## Tốc độ
- Lõi bản SIMD (Chrome 91+, Safari 16.4+) nhanh ~2 lần bản thường; trình duyệt tự chọn.
- Máy mạnh (Chrome báo từ 8 GB RAM, từ 6 nhân) chấm **2 phiếu song song** khi có phiếu chờ; luồng phụ rảnh 60 giây thì tắt
  để trả bộ nhớ. Máy 4 GB và iPhone giữ 1 luồng (mỗi luồng ~330 MB bộ nhớ).

## Lưu trữ
Mặc định bài chấm lưu trong trình duyệt (IndexedDB) của máy đã chấm. Chấm được khi mất mạng, nhưng máy khác không thấy.
Muốn đồng bộ lên tài khoản:
1. Chạy `supabase/migrations/20261103_cham_bai.sql` trong Supabase SQL Editor. Bảng có RLS, mỗi giáo viên chỉ thấy bài của mình.
2. Trong `src/app/dashboard/cham-bai/[id]/page.tsx`, đổi thành:
   ```tsx
   import { createClient } from "@/lib/supabase/client";
   import { pushSession } from "@/lib/omr/cloud";
   // ...
   return <SessionView id={id} onSaved={(s) => pushSession(createClient(), s)} />;
   ```
Chỉ gửi kết quả (vài chục KB/bài), không gửi ảnh.

## Lưu ý
- Camera cần **https** (Vercel có sẵn). Thử trên điện thoại khi dev: `next dev --webpack --experimental-https`.
- Lần đầu mở trang tải lõi khoảng 1,4 MB (đã nén), sau đó trình duyệt giữ lại.
- iPhone không bật được đèn flash từ web.
- Safari có thể xoá dữ liệu web lâu không mở, nên chấm xong hãy xuất Excel.
- Sửa lõi C++ ở app thì chép `omr_core.cpp`, `omr_api.h` vào `wasm/` rồi chạy `wasm/build.sh`.
