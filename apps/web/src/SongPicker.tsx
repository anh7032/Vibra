import { useRef } from "react";
import type { useSong } from "./useSong";

export function SongPicker({ song }: { song: ReturnType<typeof useSong> }) {
  const input = useRef<HTMLInputElement>(null);
  const { title, credit } = song.melody;
  return (
    <section className="song" aria-label="Bài hát">
      <p className="song-title">
        <b>{title}</b>
        {credit && <span> · {credit}</span>}
      </p>
      <div className="song-row">
        <button type="button" className="btn btn-ghost song-btn" onClick={song.playing ? song.stop : song.play}>
          {song.playing ? "Dừng bài" : "Chạy bài"}
        </button>
        <button type="button" className="btn btn-ghost song-btn" onClick={() => input.current?.click()}>
          Mở file của bạn
        </button>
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
      <p className="song-hint">Mở được file MIDI (.mid). File chỉ đọc trong trình duyệt, không gửi đi đâu.</p>
      {song.error && <p className="notice" role="alert">Không mở được bài: {song.error}</p>}
    </section>
  );
}
