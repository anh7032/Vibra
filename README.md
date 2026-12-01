# Vibra

**[English](#english) · [Tiếng Việt](#tiếng-việt)**

---

## English

**Sing into your phone, see every note you hit.** Vibra listens through the microphone, detects your
pitch in real time, and (soon) scores you against the melody of the song.

**Status:** December 2026 spike: a live note meter on the web and on Android, sharing one pitch engine.
One-year plan: [docs/ROADMAP.md](docs/ROADMAP.md) (in Vietnamese).

### Layout

| Path | What it is |
|---|---|
| `packages/pitch-core` | Pitch engine in plain TypeScript: YIN detector, note names (C4 / Đô4), cents, smoothing. No platform code, fully unit-tested. |
| `apps/web` | React + Vite note meter, to be deployed on Vercel. |
| `apps/mobile` | Expo (React Native) app for Android, using `react-native-audio-api` for microphone frames. |
| `docs/` | Roadmap, spike measurements, decisions. |

### Run it

Requirements: Node 24, pnpm 12.

```bash
pnpm install
pnpm test            # pitch-core unit tests
pnpm web             # http://localhost:5173
```

#### Android

The app uses a native audio module, so it runs in a **development build**, not in Expo Go.

```bash
cd apps/mobile
npx eas-cli build --platform android --profile development   # cloud build, installable APK
pnpm start                                                     # then open the installed Vibra app
```

Or build locally with Android Studio's SDK and NDK installed: `pnpm android`.

### Music and copyright

Vibra's public song library will only contain royalty-free, Creative Commons or public-domain music.
Songs a user uploads stay private to that user.

---

## Tiếng Việt

**Hát vào điện thoại, thấy ngay từng nốt bạn hát.** Vibra nghe giọng bạn qua micro, đo cao độ theo
thời gian thực, và (sắp tới) chấm điểm bằng cách so với giai điệu gốc của bài hát, chỉ ra câu nào bạn
hát lệch.

**Trạng thái:** đang ở giai đoạn thử nghiệm kỹ thuật tháng 12/2026: máy đo nốt chạy trên web và Android,
dùng chung một lõi đo cao độ. Lộ trình một năm: [docs/ROADMAP.md](docs/ROADMAP.md).

### Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `packages/pitch-core` | Lõi đo cao độ viết bằng TypeScript thuần: thuật toán YIN, tên nốt (C4 / Đô4), độ lệch cent, làm mượt. Không phụ thuộc nền tảng, có unit test đầy đủ. |
| `apps/web` | Máy đo nốt bằng React + Vite, sẽ deploy lên Vercel. |
| `apps/mobile` | App Android viết bằng Expo (React Native), lấy âm thanh từ micro qua `react-native-audio-api`. |
| `docs/` | Lộ trình, số đo thử nghiệm, các quyết định. |

### Chạy thử

Cần có: Node 24, pnpm 12.

```bash
pnpm install
pnpm test            # chạy unit test của pitch-core
pnpm web             # mở http://localhost:5173
```

#### Android

App dùng module âm thanh native nên phải chạy bằng **development build**, không chạy được trên Expo Go.

```bash
cd apps/mobile
npx eas-cli build --platform android --profile development   # build trên cloud, ra file APK để cài
pnpm start                                                     # sau đó mở app Vibra đã cài trên điện thoại
```

Hoặc build trên máy nếu đã cài Android SDK và NDK: `pnpm android`.

Lưu ý: laptop và điện thoại phải dùng chung một mạng Wi-Fi, vì bản development tải code từ laptop.

### Âm nhạc và bản quyền

Thư viện bài hát công khai của Vibra chỉ chứa nhạc miễn phí bản quyền, nhạc theo giấy phép Creative
Commons, hoặc nhạc đã hết thời hạn bảo hộ (ví dụ dân ca). Bài hát người dùng tự tải lên chỉ người đó
xem được.
