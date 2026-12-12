import { Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "./theme";
import { CLICKS, useLatencyTest } from "./useLatencyTest";

const MONO = Platform.select({ android: "monospace", ios: "Menlo", default: "monospace" });

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

/** Must not run while the note meter is listening: both want the microphone. */
export function LatencyPanel({ disabled }: { disabled: boolean }) {
  const test = useLatencyTest();
  const running = test.phase === "running";
  const s = test.result?.summary;

  return (
    <View style={styles.panel}>
      <Text style={styles.title}>ĐO ĐỘ TRỄ LOA → MICRO</Text>
      <Text style={styles.hint}>
        Phát {CLICKS} tiếng “tíc” rồi nghe lại qua micro. Để phòng yên tĩnh, bật âm lượng vừa phải. Đo lần lượt với
        loa ngoài, tai nghe dây (kê sát micro) và tai nghe Bluetooth.
      </Text>
      <Pressable
        style={[styles.btn, (running || disabled) && { opacity: 0.5 }]}
        onPress={() => void test.run()}
        disabled={running || disabled}
        accessibilityRole="button"
      >
        <Text style={styles.btnText}>
          {disabled ? "Tắt micro ở trên trước" : running ? "Đang đo… (~10 giây)" : test.phase === "done" ? "Đo lại" : "Bắt đầu đo"}
        </Text>
      </Pressable>

      {test.phase === "denied" && (
        <Pressable onPress={() => void Linking.openSettings()}>
          <Text style={styles.notice}>Chưa có quyền micro. Chạm để mở Cài đặt.</Text>
        </Pressable>
      )}
      {test.phase === "error" && <Text style={styles.notice}>Không đo được: {test.error}</Text>}
      {test.phase === "done" && !s && (
        <Text style={styles.notice}>Micro không nghe thấy tiếng tíc nào. Tăng âm lượng rồi đo lại.</Text>
      )}
      {s && test.result && (
        <View style={styles.result} accessibilityLiveRegion="polite">
          <Row label="Độ trễ (trung vị)" value={`${s.medianMs.toFixed(0)} ms`} />
          <Row label="Dao động giữa các lần" value={`±${(s.spreadMs / 2).toFixed(1)} ms`} />
          <Row label="Thấp nhất – cao nhất" value={`${s.minMs.toFixed(0)}–${s.maxMs.toFixed(0)} ms`} />
          <Row label="Nghe được" value={`${s.count}/${s.count + s.missed} tiếng`} />
          <Row label="Thư viện tự báo" value={`${test.result.reportedMs.toFixed(0)} ms`} />
        </View>
      )}
      {test.phase === "done" && test.result && (
        <View style={styles.result}>
          <Row label="Tiếng to nhất micro nghe" value={`${test.result.peakDb.toFixed(0)} dB`} />
          <Row label="Mẫu nhận được / mong đợi" value={`${test.result.framesPct.toFixed(1)} %`} />
          <Row label="Lệch so với mốc cũ" value={`${test.result.anchorShiftMs.toFixed(0)} ms`} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 12, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.line },
  title: { fontSize: 13, letterSpacing: 1.8, color: colors.inkSoft },
  hint: { fontSize: 14, lineHeight: 20, color: colors.inkSoft },
  btn: {
    alignSelf: "flex-start",
    minHeight: 44,
    paddingHorizontal: 22,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    justifyContent: "center",
  },
  btnText: { fontSize: 15, fontWeight: "600", color: colors.ink },
  notice: { color: colors.ink, fontSize: 14 },
  result: { gap: 8 },
  row: { flexDirection: "row", justifyContent: "space-between" },
  rowLabel: { fontSize: 13, color: colors.inkFaint },
  rowValue: { fontFamily: MONO, fontSize: 14, color: colors.ink },
});
