import { LatencyTest } from "./LatencyTest";
import { PitchTrace } from "./PitchTrace";
import { ReferenceTone } from "./ReferenceTone";
import { ScoreCard } from "./ScoreCard";
import { SongPicker } from "./SongPicker";
import { useMicPitch } from "./useMicPitch";
import { useSong } from "./useSong";

function levelText(db: number | undefined): string {
  if (db === undefined) return "—";
  if (!Number.isFinite(db)) return "im lặng";
  return `${db.toFixed(0)} dB${db < -48 ? " · nhỏ quá" : ""}`;
}

function CentsMeter({ cents }: { cents: number | null }) {
  const clamped = cents === null ? 0 : Math.max(-50, Math.min(50, cents));
  const inTune = cents !== null && Math.abs(cents) <= 10;
  return (
    <div className="meter" role="meter" aria-valuemin={-50} aria-valuemax={50} aria-valuenow={Math.round(clamped)}
      aria-label="Độ lệch so với nốt gần nhất, tính bằng cent">
      <div className="meter-track">
        <span className="meter-zone" />
        <span className="meter-tick" style={{ left: "50%" }} />
        <span
          className={`meter-needle ${cents === null ? "is-idle" : inTune ? "is-in-tune" : ""}`}
          style={{ left: `${50 + clamped}%` }}
        />
      </div>
      <div className="meter-labels">
        <span>Thấp</span>
        <span>{cents === null ? "—" : `${cents > 0 ? "+" : ""}${Math.round(cents)} cent`}</span>
        <span>Cao</span>
      </div>
    </div>
  );
}

export function App() {
  const mic = useMicPitch();
  const song = useSong(mic.recording);
  const listening = mic.status === "listening";

  return (
    <main className="shell">
      <header className="top">
        <span className="brand">Vibra</span>
        <span className="badge">Bản thử nghiệm · máy đo nốt</span>
      </header>

      <section className="hero" aria-live="polite">
        <p className="eyebrow">{listening ? (mic.note ? "Bạn đang hát" : "Đang nghe…") : "Hát một tiếng “a” thật dài"}</p>
        <h1 className={`note ${mic.note ? "" : "is-empty"}`}>
          {mic.note ? mic.note.solfege : "–"}
          {mic.note && <sub>{mic.note.octave}</sub>}
        </h1>
        <p className="note-sub">
          {mic.note ? `${mic.note.letter}${mic.note.octave} · ${mic.frequency!.toFixed(1)} Hz` : " "}
        </p>
        <CentsMeter cents={mic.note?.cents ?? null} />
      </section>

      <PitchTrace history={mic.history} song={song.running} active={listening || song.playing} />

      {song.result && <ScoreCard result={song.result} />}

      <SongPicker song={song} mic={mic} />

      <div className="actions">
        {listening ? (
          <button className="btn btn-ghost" onClick={mic.stop}>Dừng</button>
        ) : (
          <>
            <button className="btn" onClick={() => void mic.start()} disabled={mic.status === "starting"}>
              {mic.status === "starting" ? "Đang mở micro…" : "Bật micro"}
            </button>
            <p className="action-hint">
              Bấm để cấp quyền micro rồi hát hoặc ngân một nốt — âm thanh chỉ xử lý trên máy bạn.
            </p>
          </>
        )}
      </div>

      <ReferenceTone />

      <LatencyTest />

      {mic.status === "denied" && (
        <p className="notice">Trình duyệt đang chặn micro. Bấm biểu tượng ổ khóa cạnh địa chỉ trang, cho phép Micro, rồi thử lại.</p>
      )}
      {mic.status === "error" && <p className="notice">Không mở được micro: {mic.error}</p>}

      <footer className="stats">
        <span>Tần số mẫu <b>{mic.stats ? `${(mic.stats.sampleRate / 1000).toFixed(1)} kHz` : "—"}</b></span>
        <span>Độ trễ đầu vào <b>{mic.stats ? `${mic.stats.baseLatencyMs.toFixed(1)} ms` : "—"}</b></span>
        <span>YIN mỗi khung <b>{mic.stats ? `${mic.stats.analysisMs.toFixed(2)} ms` : "—"}</b></span>
        <span>Khung/giây <b>{mic.stats ? mic.stats.fps.toFixed(0) : "—"}</b></span>
        <span>Mức âm vào (to nhất) <b>{levelText(mic.stats?.peakDb)}</b></span>
      </footer>
    </main>
  );
}
