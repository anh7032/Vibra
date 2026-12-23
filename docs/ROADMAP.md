# Vibra — Lộ trình 12/2026 → 11/2027

Lập ngày 01/12/2026. Làm một mình, khoảng 8–10 giờ mỗi tuần song song với việc học.

Nguyên tắc:

- Mỗi tuần kết thúc bằng **một thứ chạy được** và một cách để chứng minh (lệnh, ảnh chụp, số đo).
- Tháng nào cũng có bản mới trên URL thật (web) hoặc APK mới (Android).
- Tuần trùng thi hoặc Tết là tuần dự phòng, không xếp việc mới.
- Trạng thái: `chưa làm` → `đang làm` → `xong` (ghi kèm bằng chứng: PR, commit, ảnh, số đo).

## Các mốc

| Mốc | Người dùng thấy gì | Hạn |
|---|---|---|
| **M0** Máy đo nốt | Mở web hoặc app, hát, thấy nốt và độ lệch cent | 06/12/2026 |
| **M1** Spike xong | Có số đo thật trên điện thoại: độ chính xác, CPU, độ trễ. Chốt giữ Expo hay đổi hướng | 20/12/2026 |
| **M2** Hát theo bài | Hát theo một bài mẫu, thanh nốt chạy, có điểm | 28/02/2027 |
| **M3** Có tài khoản | Đăng nhập, lưu bản thu, nghe lại | 31/03/2027 |
| **M4** Beta APK | Bạn bè cài APK, tự tải bài lên, nhận bản đồ lỗi | 31/05/2027 |
| **M5** Xã hội | Thách đấu bằng link, bảng xếp hạng tuần | 31/07/2027 |
| **M6** Google Play | Phát hành công khai | 30/11/2027 |

## Tháng 12/2026 — Spike (chia theo tuần)

| Tuần | Việc | Chứng minh | Trạng thái |
|---|---|---|---|
| **T1** 30/11–06/12 | `pitch-core` (YIN, tên nốt, cent, làm mượt) + máy đo nốt web + máy đo nốt Expo; CI; deploy web lên Vercel; cài dev build lên điện thoại | `pnpm test` xanh; URL Vercel; ảnh app chạy trên máy | xong |
| **T2** 07–13/12 | Đo trên điện thoại thật: so nốt với app tuner khác bằng 10 nốt piano; so preset `unprocessed` và `voiceRecognition`; ghi CPU và số lần gọi mỗi giây | Bảng số đo trong `docs/SPIKE.md` | xong 23/12 (chưa so với tuner khác và `voiceRecognition`) |
| **T3** 14–20/12 | Đo độ trễ bằng vòng lặp: phát tiếng "tíc", micro bắt lại, tính độ trễ cho loa ngoài, tai nghe dây, Bluetooth. Web chuyển sang AudioWorklet. **Chốt M1** | Bảng độ trễ; quyết định ghi vào `docs/DECISIONS.md` | đo xong, chốt M1 trong `docs/SPIKE.md`; chưa đo Bluetooth, web chưa chuyển sang AudioWorklet |
| **T4** 21–27/12 | Định dạng giai điệu `vibra-melody/1` (JSON) + bài mẫu đầu tiên viết tay (dân ca, hết bản quyền); vẽ thanh nốt chuẩn chạy ngang | Unit test đọc file giai điệu; ảnh màn hình | xong 23/12 (web) |
| **T5** 28/12–03/01 | Dự phòng, ôn thi | — | — |

## Các tháng sau

| Tháng | Kết quả chạy được |
|---|---|
| 1/2027 | Lõi chấm điểm dùng chung (dung sai cent, bỏ qua lệch quãng tám) có unit test; hát theo bài mẫu trên app và web |
| 2/2027 (Tết ~06/02) | Hiệu chỉnh độ trễ theo từng tai nghe; xử lý cuộc gọi chen vào; **M2** |
| 3/2027 | Backend FastAPI + Supabase trên Render; đăng nhập; lưu bản thu và nghe lại có đường giọng; **M3** |
| 4/2027 | Pipeline tạo bài: tải mp3 → tách giọng (Demucs) → bản nốt chuẩn (CREPE/pYIN), chạy như job nền |
| 5/2027 | DTW để không phạt khi vào sớm/trễ; bản đồ lỗi từng câu; **M4** APK beta |
| 6/2027 | Tháng nhẹ (thi): luyện từng câu, hát chậm, đo quãng giọng |
| 7/2027 | Thách đấu bằng link (web mở được không cần cài app), bảng xếp hạng; **M5** |
| 8/2027 | AI nhận xét sau mỗi lần hát; thông báo đẩy |
| 9/2027 | Thư viện bài miễn phí bản quyền và dân ca; trang khám phá |
| 10/2027 | Google Play closed testing (cần khoảng 12 người test liên tục 14 ngày) |
| 11/2027 | Phát hành công khai; video demo; **M6** |

## Rủi ro đã biết

| Rủi ro | Cách xử lý |
|---|---|
| `react-native-audio-api` không cho khung âm thanh đủ đều trên máy thật | T2 đo trước; dự phòng là tự viết native module nhỏ bằng Kotlin (`AudioRecord`) |
| YIN trên luồng JS quá nặng ở máy rẻ | Giảm cửa sổ, hạ tần số mẫu xuống 16 kHz, hoặc chuyển phần tính sang worklet |
| Hát bằng loa ngoài làm micro thu lại nhạc nền | Khuyên đeo tai nghe; chế độ "chỉ hiện nốt" khi không có tai nghe |
| Bản quyền bài hát | Thư viện công khai chỉ chứa nhạc tự do; bài người dùng tải lên chỉ người đó thấy |
