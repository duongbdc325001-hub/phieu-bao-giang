# Build lại lõi chấm C++ sang WebAssembly

Chỉ cần làm khi **sửa `omr_core.cpp`** (lõi dùng chung với app Android / bản máy tính).
File đã build sẵn nằm ở `public/omr/omr.js` + `public/omr/omr.wasm`. Web chỉ cần hai file này, không cần build lại.

`omr_core.cpp` và `omr_api.h` là lõi của **app máy tính TN19** (`loi_cpp/src/`, 12/2026) + phần cuối file
"bổ sung cho app điện thoại" (API v2/v3: `omr_read2`, `omr_detect`, `omr_annotate`, QR) giữ từ lõi app Android 1.7.2.
Sửa lõi ở TN19 thì chép đè phần đầu, giữ nguyên phần cuối đó.
`omr_web.cpp` chỉ thêm 3 hàm nhận ảnh RGBA từ canvas (`omrw_read_rgba`, `omrw_detect_rgba`, `omrw_qr_rgba`).
Sửa lõi ở app rồi chép đè 2 file đó vào đây, build lại là web chấm giống app.

## Cần (trên Linux / macOS / WSL)
1. emsdk bản **3.1.50**:
   ```bash
   git clone https://github.com/emscripten-core/emsdk && cd emsdk
   ./emsdk install 3.1.50 && ./emsdk activate 3.1.50 && source ./emsdk_env.sh
   ```
2. OpenCV **4.10** build cho wasm (một lần, ~20–40 phút):
   ```bash
   git clone -b 4.10.0 --depth 1 https://github.com/opencv/opencv && mkdir ocv-build && cd ocv-build
   emcmake cmake ../opencv -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX=$HOME/ocv-wasm \
     -DBUILD_SHARED_LIBS=OFF -DBUILD_LIST=core,imgproc,imgcodecs,calib3d,objdetect \
     -DCPU_BASELINE= -DCPU_DISPATCH= -DCV_ENABLE_INTRINSICS=OFF -DCV_TRACE=OFF -DWITH_PTHREADS_PF=OFF \
     -DWITH_OPENCL=OFF -DWITH_IPP=OFF -DWITH_ITT=OFF -DWITH_TBB=OFF -DWITH_EIGEN=OFF -DWITH_LAPACK=OFF \
     -DWITH_JPEG=ON -DBUILD_JPEG=ON -DENABLE_LIBJPEG_TURBO_SIMD=OFF -DWITH_PNG=ON -DBUILD_PNG=ON -DBUILD_ZLIB=ON \
     -DWITH_TIFF=OFF -DWITH_WEBP=OFF -DWITH_OPENJPEG=OFF -DWITH_JASPER=OFF -DWITH_OPENEXR=OFF -DWITH_AVIF=OFF \
     -DWITH_IMGCODEC_HDR=OFF -DWITH_IMGCODEC_SUNRASTER=OFF -DWITH_IMGCODEC_PXM=OFF -DWITH_IMGCODEC_PFM=OFF \
     -DWITH_FFMPEG=OFF -DWITH_GSTREAMER=OFF -DWITH_V4L=OFF -DWITH_GTK=OFF -DWITH_QT=OFF -DWITH_PROTOBUF=OFF \
     -DWITH_ADE=OFF -DWITH_QUIRC=ON -DWITH_FLATBUFFERS=OFF -DBUILD_TESTS=OFF -DBUILD_PERF_TESTS=OFF \
     -DBUILD_EXAMPLES=OFF -DBUILD_opencv_apps=OFF -DBUILD_JAVA=OFF -DBUILD_opencv_python3=OFF \
     -DCMAKE_C_FLAGS=-fwasm-exceptions -DCMAKE_CXX_FLAGS=-fwasm-exceptions
   make -j8 && make install
   ```
3. OpenCV **4.10** bản **SIMD** (cho `omr-simd.wasm`): chạy lại bước 2 vào thư mục khác (ví dụ `ocv-build-simd`,
   cài vào `$HOME/ocv-wasm-simd`), chỉ đổi 3 cờ:
   `-DCV_ENABLE_INTRINSICS=ON -DCMAKE_C_FLAGS="-fwasm-exceptions -msimd128" -DCMAKE_CXX_FLAGS="-fwasm-exceptions -msimd128"`

## Build
```bash
OCV=$HOME/ocv-wasm OCV_SIMD=$HOME/ocv-wasm-simd ./wasm/build.sh
# ra public/omr/omr.js + omr.wasm (~4,3 MB, máy cũ) + omr-simd.wasm (~5,6 MB, nhanh ~2 lần)
```

## Ghi chú kỹ thuật
- Bản 22/12/2026 (lõi TN19 v60): máy build cloud vẫn bị chặn tải bộ emsdk (403) -> dùng emscripten 3.1.50 clone
  từ GitHub (`python3 bootstrap.py`), LLVM 18 của Ubuntu (`apt install clang-18 lld-18 llvm-18`), binaryen 116 tự build
  (`git clone -b version_116 --depth 1`, cmake + ninja ~15 phút), file `.emscripten` đặt `LLVM_ROOT`, `BINARYEN_ROOT`,
  `NODE_JS`. OpenCV wasm 2 bản build theo các cờ ở trên (~25 phút mỗi bản với 2 lõi CPU).
- Bản 12/2026 build bằng emscripten 3.1.50 + LLVM 18.1 của hệ điều hành (Ubuntu 24.04, `LLVM_ROOT=/usr/lib/llvm-18/bin`)
  + binaryen 116 tự build (máy build không tải được bộ emsdk). Kết quả trên 179 phiếu thật trùng bản native TN19.
- `-fwasm-exceptions`: lõi dùng try/catch nhiều. Cần Safari 15.2+ / Chrome 95+ (iPhone iOS 15.2 trở lên).
- Có 2 bản lõi: `omr-simd.wasm` (WebAssembly SIMD: Chrome 91+, Safari 16.4+) và `omr.wasm` (máy cũ).
  `engine.ts` và `sw.js` tự chọn bản theo trình duyệt. Hai bản cho kết quả chấm giống nhau.
- Không bật đa luồng để không cần header COOP/COEP.
- Tối ưu v1.5.4 (so với v1.5.3): lọc min/max O(1) (van Herk) thay cho phép đóng hình thái 27×27 trong `measure`
  và `open_line` trong `scan_streaks`; bỏ bước lọc bề dày khi không có vạch quét. Kết quả trùng khít bản cũ
  (đối chiếu 38 phiếu thật: giống hệt từng điểm ô).
- Đã đối chiếu với bản native (OpenCV 4.6): 2 ảnh mẫu `vi_du_anh/` ra **giống hệt** từng câu, SBD, mã đề, cờ lỗi.
