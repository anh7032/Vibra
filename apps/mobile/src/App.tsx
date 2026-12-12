import { Linking, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useKeepAwake } from "expo-keep-awake";
import { LatencyPanel } from "./LatencyPanel";
import { PitchTrace } from "./PitchTrace";
import { colors } from "./theme";
import { useMicPitch } from "./useMicPitch";

const SERIF = Platform.select({ android: "serif", ios: "Georgia", default: "serif" });
const MONO = Platform.select({ android: "monospace", ios: "Menlo", default: "monospace" });

function levelText(db: number | undefined): string {
  if (db === undefined) return "—";
  if (!Number.isFinite(db)) return "im lặng";
  return `${db.toFixed(0)} dB${db < -48 ? " · nhỏ quá" : ""}`;
}

function CentsMeter({ cents }: { cents: number | null }) {
  const clamped = cents === null ? 0 : Math.max(-50, Math.min(50, cents));
  const inTune = cents !== null && Math.abs(cents) <= 10;
  return (
    <View style={styles.meter} accessibilityLabel={cents === null ? "Chưa có nốt" : `Lệch ${Math.round(cents)} cent`}>
      <View style={styles.meterTrack}>
        <View style={styles.meterZone} />
        <View
          style={[
            styles.needle,
            { left: `${50 + clamped}%` },
            cents === null ? styles.needleIdle : inTune ? styles.needleGood : null,
          ]}
        />
      </View>
      <View style={styles.meterLabels}>
        <Text style={styles.meterLabel}>Thấp</Text>
        <Text style={[styles.meterLabel, styles.mono]}>
          {cents === null ? "—" : `${cents > 0 ? "+" : ""}${Math.round(cents)} cent`}
        </Text>
        <Text style={styles.meterLabel}>Cao</Text>
      </View>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

export function App() {
  useKeepAwake();
  const mic = useMicPitch();
  const listening = mic.status === "listening";
  const s = mic.stats;

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.shell}>
        <View style={styles.top}>
          <Text style={styles.brand}>Vibra</Text>
          <Text style={styles.badge}>Bản thử nghiệm · máy đo nốt</Text>
        </View>

        <View style={styles.hero} accessibilityLiveRegion="polite">
          <Text style={styles.eyebrow}>
            {listening ? (mic.note ? "BẠN ĐANG HÁT" : "ĐANG NGHE…") : "HÁT MỘT TIẾNG “A” THẬT DÀI"}
          </Text>
          <Text style={[styles.note, !mic.note && styles.noteEmpty]}>
            {mic.note ? mic.note.solfege : "–"}
            {mic.note && <Text style={styles.octave}>{mic.note.octave}</Text>}
          </Text>
          <Text style={styles.noteSub}>
            {mic.note && mic.frequency ? `${mic.note.letter}${mic.note.octave} · ${mic.frequency.toFixed(1)} Hz` : " "}
          </Text>
          <CentsMeter cents={mic.note?.cents ?? null} />
        </View>

        <PitchTrace history={mic.history} />

        <View style={styles.actions}>
          {listening ? (
            <Pressable style={[styles.btn, styles.btnGhost]} onPress={mic.stop} accessibilityRole="button">
              <Text style={[styles.btnText, { color: colors.ink }]}>Dừng</Text>
            </Pressable>
          ) : (
            <Pressable
              style={[styles.btn, mic.status === "starting" && { opacity: 0.6 }]}
              onPress={() => void mic.start()}
              disabled={mic.status === "starting"}
              accessibilityRole="button"
            >
              <Text style={styles.btnText}>{mic.status === "starting" ? "Đang mở micro…" : "Bật micro"}</Text>
            </Pressable>
          )}
        </View>

        {mic.status === "denied" && (
          <Pressable onPress={() => void Linking.openSettings()} style={styles.notice}>
            <Text style={styles.noticeText}>Vibra chưa được dùng micro. Chạm vào đây để mở Cài đặt và cho phép Micro.</Text>
          </Pressable>
        )}
        {mic.status === "error" && (
          <View style={styles.notice}>
            <Text style={styles.noticeText}>Không mở được micro: {mic.error}</Text>
          </View>
        )}

        <View style={styles.stats}>
          <Stat label="Tần số mẫu" value={s ? `${(s.sampleRate / 1000).toFixed(1)} kHz` : "—"} />
          <Stat label="Mẫu mỗi lần gọi" value={s ? String(s.bufferLength) : "—"} />
          <Stat label="YIN mỗi khung" value={s ? `${s.analysisMs.toFixed(2)} ms` : "—"} />
          <Stat label="Lần gọi/giây" value={s ? s.callbacksPerSecond.toFixed(0) : "—"} />
          <Stat label="Mức âm vào (to nhất)" value={levelText(s?.peakDb)} />
        </View>

        <LatencyPanel disabled={listening || mic.status === "starting"} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  // Android draws edge-to-edge, so leave room for the status bar and the 3-button nav bar.
  shell: { padding: 16, paddingTop: 40, paddingBottom: 96, gap: 24 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  brand: { fontFamily: SERIF, fontWeight: "700", fontSize: 26, color: colors.accent },
  badge: {
    fontSize: 12,
    color: colors.inkSoft,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  hero: { alignItems: "center", paddingTop: 12 },
  eyebrow: { fontSize: 13, letterSpacing: 1.8, color: colors.inkSoft },
  note: { fontFamily: SERIF, fontSize: 112, lineHeight: 128, color: colors.ink, marginTop: 8 },
  noteEmpty: { color: colors.inkFaint },
  octave: { fontSize: 36, color: colors.inkFaint },
  noteSub: { fontFamily: MONO, fontSize: 14, color: colors.inkSoft, marginTop: 6, marginBottom: 20 },
  meter: { width: "100%", maxWidth: 420 },
  meterTrack: {
    height: 10,
    borderRadius: 999,
    backgroundColor: colors.bgRaised,
    borderWidth: 1,
    borderColor: colors.line,
    justifyContent: "center",
  },
  meterZone: {
    position: "absolute",
    left: "40%",
    right: "40%",
    top: -1,
    bottom: -1,
    borderRadius: 999,
    backgroundColor: "rgba(143,214,168,0.16)",
  },
  needle: {
    position: "absolute",
    width: 18,
    height: 18,
    marginLeft: -9,
    borderRadius: 9,
    backgroundColor: colors.accent,
  },
  needleGood: { backgroundColor: colors.good },
  needleIdle: { backgroundColor: colors.inkFaint },
  meterLabels: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  meterLabel: { fontSize: 12, color: colors.inkFaint },
  mono: { fontFamily: MONO, color: colors.inkSoft },
  actions: { alignItems: "center" },
  btn: {
    minHeight: 48,
    paddingHorizontal: 34,
    borderRadius: 999,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  btnGhost: { backgroundColor: "transparent", borderWidth: 1, borderColor: colors.line },
  btnText: { fontSize: 16, fontWeight: "600", color: colors.accentInk },
  notice: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(232,196,122,0.35)",
    backgroundColor: "rgba(232,196,122,0.07)",
  },
  noticeText: { color: colors.ink, fontSize: 14 },
  stats: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: 10,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  stat: { width: "50%" },
  statLabel: { fontSize: 12, color: colors.inkFaint },
  statValue: { fontFamily: MONO, fontSize: 14, color: colors.inkSoft, marginTop: 2 },
});
