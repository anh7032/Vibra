# Vibra

**Sing into your phone, see every note you hit.** Vibra listens through the microphone, detects your
pitch in real time, and (soon) scores you against the melody of the song.

> **Tiếng Việt.** Vibra là app karaoke chấm điểm: hát vào micro, app đo cao độ theo thời gian thực,
> so với giai điệu gốc và chỉ ra câu nào bạn hát lệch. Lộ trình một năm: [docs/ROADMAP.md](docs/ROADMAP.md).

**Status:** December 2026 spike: a live note meter on the web and on Android, sharing one pitch engine.

## Layout

| Path | What it is |
|---|---|
| `packages/pitch-core` | Pitch engine in plain TypeScript: YIN detector, note names (C4 / Đô4), cents, smoothing. No platform code, fully unit-tested. |
| `apps/web` | React + Vite note meter. Deployed on Vercel. |
| `apps/mobile` | Expo (React Native) app for Android, using `react-native-audio-api` for microphone frames. |
| `docs/` | Roadmap, spike results, decisions. |

## Run it

Requirements: Node 24, pnpm 12.

```bash
pnpm install
pnpm test            # pitch-core unit tests
pnpm web             # http://localhost:5173
```

### Android

The app uses a native audio module, so it runs in a **development build**, not in Expo Go.

```bash
cd apps/mobile
npx eas-cli build --platform android --profile development   # cloud build, installable APK
pnpm start                                                     # then open the installed Vibra app
```

Or build locally with Android Studio's SDK and NDK installed: `pnpm android`.

## Music and copyright

Vibra's public song library will only contain royalty-free, Creative Commons or public-domain music.
Songs a user uploads stay private to that user.
