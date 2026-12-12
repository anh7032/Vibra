# Spike tháng 12/2026 — số đo trên máy thật

Mục tiêu: trước khi xây tiếp, biết chắc điện thoại Android đo nốt đủ đúng, đủ nhanh và đủ nhẹ.

Máy test: _(điền: hãng, đời máy, Android mấy)_

## 1. Độ chính xác (T2)

Phát 10 nốt piano chuẩn (từ app piano hoặc video), so Vibra với một app tuner khác.

| Nốt phát | Vibra báo | Lệch (cent) | App tuner khác báo |
|---|---|---|---|
| Đô3 (C3) | | | |
| Son3 (G3) | | | |
| Đô4 (C4) | | | |
| Mi4 (E4) | | | |
| La4 (A4) | | | |
| Đô5 (C5) | | | |

Giọng thật: hát một nốt giữ 3 giây, nốt có nhảy không? _(ghi nhận xét)_

## 2. Hiệu năng (T2)

Đọc từ dải số liệu cuối màn hình app.

| Preset micro | Tần số mẫu | Mẫu mỗi lần gọi | Lần gọi/giây | YIN mỗi khung |
|---|---|---|---|---|
| `unprocessed` | | | | |
| `voiceRecognition` | | | | |

Bản web trên laptop (01/12/2026, nốt giả từ oscillator): 48 kHz, YIN khoảng 1,7–2,2 ms mỗi khung, 30–60 khung mỗi giây.

## 3. Độ trễ (T3)

Đo bằng mục **Đo độ trễ loa → micro** ở cuối màn hình (web và Android). App phát 8 tiếng "tíc" cách nhau 1 giây,
nghe lại qua micro, rồi lấy trung vị khoảng cách giữa lúc phát và lúc nghe thấy. Mỗi đường ra đo 3 lần, ghi lần ở giữa.

- **Dao động**: nửa khoảng tứ phân vị giữa 8 tiếng. Con số nhỏ nghĩa là độ trễ ổn định, bù được bằng một hằng số.
- **Sai số mốc** (chỉ Android): micro và loa chạy hai đồng hồ riêng. App đọc đồng hồ loa ngay trước và sau khi bật micro,
  nên mọi con số của lần đo đó có thể lệch tối đa chừng này. Nếu nó lớn hơn ~10 ms, cần cách nối đồng hồ khác.

| Thiết bị · đường ra | Trung vị | Dao động | Sai số mốc | Thư viện tự báo |
|---|---|---|---|---|
| Android · loa ngoài | | | | |
| Android · tai nghe dây | | | | |
| Android · Bluetooth | | | | |
| Web (Chrome laptop) · loa | | | — | |

## Kết luận M1

_(Giữ Expo + react-native-audio-api, hay đổi? Vì sao?)_
