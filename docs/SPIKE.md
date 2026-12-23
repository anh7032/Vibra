# Spike tháng 12/2026 — số đo trên máy thật

Mục tiêu: trước khi xây tiếp, biết chắc điện thoại Android đo nốt đủ đúng, đủ nhanh và đủ nhẹ.

Máy test: POCO X7 Pro, Android 16 (Xiaomi HyperOS 3).

## 1. Độ chính xác (T2)

Phát 6 nốt chuẩn từ app web trên laptop, điện thoại đặt gần loa. Đo ngày 23/12/2026, sau khi viết lại thuật toán.

| Nốt phát | Tần số chuẩn | Vibra báo | Lệch (cent) |
|---|---|---|---|
| Đô3 (C3) | 130,8 Hz | Đô3 · 131,1 Hz | +4 |
| Son3 (G3) | 196,0 Hz | Son3 · 196,0 Hz | 0 |
| Đô4 (C4) | 261,6 Hz | Đô4 · 261,7 Hz | 0 |
| Mi4 (E4) | 329,6 Hz | Mi4 · 329,6 Hz | 0 |
| La4 (A4) | 440,0 Hz | La4 · 440,0 Hz | 0 |
| Đô5 (C5) | 523,3 Hz | Đô5 · 523,2 Hz | 0 |

Chưa so với một app tuner khác.

Giọng thật: hát giữ một nốt gần 3 giây (quanh Đô#3), đường vẽ liền, không nhảy quãng tám.

Lần đo đầu cùng ngày bị sai: Đô3 và Son3 không bắt được, La4 có lúc báo 440/3 hoặc 440/4 Hz vì ồn trong phòng.
Lần đo lại dùng thuật toán mới, và hướng dẫn đo cũng tăng âm lượng loa, nên không phải toàn bộ tiến bộ đều do thuật toán.

Còn lại: đường vẽ thỉnh thoảng nhảy một quãng tám trong chớp mắt, và nốt trầm (Đô3) đôi lúc đứt quãng.

## 2. Hiệu năng (T2)

Đọc từ dải số liệu cuối màn hình app.

| Preset micro | Tần số mẫu | Mẫu mỗi lần gọi | Lần gọi/giây | YIN mỗi khung |
|---|---|---|---|---|
| `unprocessed`, bản đầu (23/12) | 48 kHz | 1024 | 31–44 | 22–32 ms |
| `unprocessed`, sau khi sửa (23/12) | 48 kHz | 1024 | 46–48 | 2,6–3,0 ms |
| `voiceRecognition` | _không đo, `unprocessed` đã đủ dùng_ | | | |

Bản web trên laptop (01/12/2026, nốt giả từ oscillator): 48 kHz, YIN khoảng 1,7–2,2 ms mỗi khung, 30–60 khung mỗi giây.

## 3. Độ trễ (T3)

Đo bằng mục **Đo độ trễ loa → micro** ở cuối màn hình (web và Android). App phát 8 tiếng "bíp" 2 kHz dài 10 ms, cách nhau
1 giây, nghe lại qua micro (lọc dải quanh 2 kHz để tiếng va chạm không làm nhiễu), rồi lấy trung vị độ trễ của 8 tiếng.

Trên Android, loa (`AudioContext`) và micro (`AudioRecorder`) chạy hai đồng hồ riêng. App so cả hai với đồng hồ hệ thống
suốt lần đo rồi lấy khoảng cách nhỏ nhất. Cách đọc đồng hồ một lần lúc bật micro bị lệch 85–155 ms nên đã bỏ.

Kết quả ngày 12/12/2026, mỗi đường ra đo 3 lần liền nhau (lần 1 là lần mở âm thanh đầu tiên):

| Thiết bị · đường ra | Lần 1 | Lần 2 | Lần 3 | Dao động trong một lần | Nghe được | Thư viện tự báo |
|---|---|---|---|---|---|---|
| Android · loa ngoài | 139 ms | 108 ms | 105 ms | ±0,1 ms | 8/8 | 32–36 ms |
| Android · tai nghe dây | 237 ms | 101 ms | 100 ms | ±0,2 ms | 8/8 | 48–49 ms |
| Android · Bluetooth | _chưa đo, không có thiết bị_ | | | | | |
| Web (Chrome laptop) · loa | _chưa đo_ | | | | | |

Nhận xét:

- **Trong một lần mở âm thanh, độ trễ gần như đứng yên** (±0,2 ms giữa 8 tiếng). Đây là điều quan trọng nhất cho việc chấm điểm.
- **Giữa các lần mở thì độ trễ đổi**, khoảng 100–110 ms khi đã ổn định, nhưng lần mở đầu tiên cao hơn 30–140 ms.
  Vì vậy không thể lưu một con số cố định cho mỗi máy.
- Con số thư viện tự báo (32–49 ms) chỉ là một phần đường đi, thấp hơn thực tế khoảng 2–3 lần, nên không dùng được để bù.

## Kết luận M1

**Giữ Expo + react-native-audio-api** (chốt 23/12/2026).

- Độ chính xác đủ: 6 nốt chuẩn từ Đô3 đến Đô5 đều đúng tên và quãng tám, lệch tối đa 4 cent.
- Hiệu năng đủ: YIN 2,6–3,0 ms mỗi khung trên luồng JS, trong mức 21,3 ms cho phép, và nhận đủ 46–48 khung mỗi giây.
  Bản đầu mất 22–32 ms khi có tiếng nên đã phải viết lại.
- Độ trễ khứ hồi khoảng 100–110 ms, đứng yên trong một phiên. Mức này bù được, không cần viết lại phần âm thanh bằng native.
- Hệ quả cho thiết kế chấm điểm (M2): mỗi phiên hát, máy chấm tự dò độ lệch thời gian tốt nhất giữa giọng hát và giai điệu
  (tìm trong khoảng 0–300 ms), dùng 105 ms làm điểm bắt đầu. Không lưu cứng độ trễ theo máy.
- Trước mỗi bài nên mở sẵn âm thanh vài trăm ms (phát im lặng) để tránh lần mở đầu tiên bị trễ thêm.
