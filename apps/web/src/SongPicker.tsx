import { useEffect, useRef, useState } from "react";
import type { Melody } from "@vibra/pitch-core";
import type { MicPitch } from "./useMicPitch";
import type { useSong } from "./useSong";

function download(melody: Melody) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(melody, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${melody.title.replace(/[\\/:*?"<>|]/g, "-")}.json`;
  link.click();
  // Some browsers read the file only after the click has returned.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function SongPicker({ song, mic }: { song: ReturnType<typeof useSong>; mic: MicPitch }) {
  const input = useRef<HTMLInputElement>(null);
  const [recording, setRecording] = useState(false);
  const { title, credit } = song.melody;
  const { fromSinging } = song;

  const record = async () => {
    song.stop(); // the guide must not end up in the recording
    if (!(await mic.start())) return;
    mic.recording.current = [];
    setRecording(true);
  };

  // Also runs when the microphone is switched off in the middle of a recording.
  const finish = () => {
    const samples = mic.recording.current ?? [];
    mic.recording.current = null;
    setRecording(false);
    const when = new Date().toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    fromSinging(samples, `Bài tự hát ${when}`);
  };
  useEffect(() => {
    if (recording && mic.status !== "listening") finish();
  });

  return (
    <section className="song" aria-label="Bài hát">
      <p className="song-title">
        <b>{title}</b>
        {credit && <span> · {credit}</span>}
      </p>
      <div className="song-row">
        <button
          type="button"
          className="btn btn-ghost song-btn"
          disabled={recording}
          onClick={() => (song.playing ? song.finish() : void song.play())}
        >
          {song.playing ? "Dừng bài" : "Chạy bài"}
        </button>
        <button type="button" className="btn btn-ghost song-btn" disabled={recording} onClick={() => input.current?.click()}>
          Mở file của bạn
        </button>
        <button
          type="button"
          className="btn btn-ghost song-btn"
          disabled={mic.status === "starting"}
          onClick={() => (recording ? finish() : void record())}
        >
          {recording ? "Xong, tạo bài" : "Hát mẫu tạo bài"}
        </button>
        {song.recorded && !recording && (
          <button type="button" className="btn btn-ghost song-btn" onClick={() => download(song.melody)}>
            Lưu bài
          </button>
        )}
        <input
          ref={input}
          type="file"
          accept=".mid,.midi,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // lets the same file be picked again after an edit
            if (file) void song.open(file);
          }}
        />
      </div>
      {song.parts.length > 1 && (
        <label className="song-part">
          Bè để hát
          <select value={song.part} onChange={(e) => song.choosePart(Number(e.target.value))}>
            {song.parts.map((p, i) => (
              <option key={i} value={i}>{p.name} · {p.melody.notes.length} nốt</option>
            ))}
          </select>
        </label>
      )}
      <label className="song-part song-sound">
        <input type="checkbox" checked={song.sound} onChange={(e) => song.toggleSound(e.target.checked)} />
        Phát tiếng giai điệu (nên đeo tai nghe, không thì micro nghe luôn tiếng này)
      </label>
      <p className="song-hint" aria-live="polite">
        {recording
          ? "Đang ghi giai điệu. Hát “ta ta ta”, mỗi nốt một tiếng, rồi bấm “Xong, tạo bài”."
          : song.recorded
            ? "Bài này chỉ có trong tab này. Bấm “Lưu bài” để giữ lại, lần sau mở bằng “Mở file của bạn”."
            : "Mở được file MIDI (.mid) hoặc file bài đã lưu. File chỉ đọc trong trình duyệt, không gửi đi đâu."}
      </p>
      {song.error && <p className="notice" role="alert">Không tạo hoặc mở được bài: {song.error}</p>}
    </section>
  );
}
