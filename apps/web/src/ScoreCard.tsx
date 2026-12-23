import type { SongScore } from "@vibra/pitch-core";

/** Phrases below this are worth practising. */
const WEAK = 70;
/** A steady error smaller than this, in cents, is not worth mentioning. */
const TENDENCY = 15;

function verdict(score: number): string {
  if (score >= 90) return "Xuất sắc!";
  if (score >= 75) return "Hát tốt lắm";
  if (score >= 50) return "Khá ổn, luyện thêm chút nữa";
  return "Thử lại nhé, nghe giai điệu trước rồi hát theo";
}

function clock(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function ScoreCard({ result }: { result: SongScore | "no-voice" }) {
  if (result === "no-voice") {
    return <p className="notice" role="status">Chưa nghe thấy giọng bạn nên chưa chấm điểm. Bấm “Bật micro” rồi chạy lại bài.</p>;
  }
  const { score, hits, total, tendencyCents, phrases } = result;
  const weak = phrases.filter((p) => p.score < WEAK).sort((a, b) => a.score - b.score).slice(0, 3);
  return (
    <section className="score" role="status" aria-label="Kết quả">
      <p className="score-number">{score}<span>/100</span></p>
      <div className="score-detail">
        <p><b>{verdict(score)}</b></p>
        <p>Đúng {hits}/{total} nốt.</p>
        {tendencyCents !== null && Math.abs(tendencyCents) >= TENDENCY && (
          <p>Bạn thường hát hơi {tendencyCents < 0 ? "thấp" : "cao"} khoảng {Math.abs(tendencyCents)} cent.</p>
        )}
        {weak.length > 0 && (
          <>
            <p>Nên luyện lại:</p>
            <ul>
              {weak.map((p) => (
                <li key={p.startMs}>
                  {clock(p.startMs)}–{clock(p.endMs)}{p.lyric && ` “${p.lyric}”`}: {p.score} điểm
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
