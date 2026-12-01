import { useMemo, useState } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Svg, { Line, Path, Text as SvgText } from "react-native-svg";
import { frequencyToMidi } from "@vibra/pitch-core";
import { colors } from "./theme";
import type { PitchSample } from "./useMicPitch";

const LOW_MIDI = 40; // E2
const HIGH_MIDI = 84; // C6
const WINDOW_MS = 6000;
const GUTTER = 40;
/** Vertical breathing room so the top and bottom labels are not clipped. */
const PAD = 12;
const NAMES = ["Đô", "", "Rê", "", "Mi", "Fa", "", "Son", "", "La", "", "Si"];

export function PitchTrace({ history }: { history: PitchSample[] }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) =>
    setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });

  const y = (midi: number) => size.h - PAD - ((midi - LOW_MIDI) / (HIGH_MIDI - LOW_MIDI)) * (size.h - 2 * PAD);

  const grid = useMemo(() => {
    const rows = [];
    for (let m = LOW_MIDI; m <= HIGH_MIDI; m++) rows.push(m);
    return rows;
  }, []);

  const path = useMemo(() => {
    if (size.w === 0 || history.length === 0) return "";
    const now = history[history.length - 1]!.time;
    let d = "";
    let pen = false;
    for (const s of history) {
      const x = size.w - ((now - s.time) / WINDOW_MS) * (size.w - GUTTER);
      if (s.frequency === null || x < GUTTER) {
        pen = false;
        continue;
      }
      const py = y(frequencyToMidi(s.frequency));
      d += `${pen ? "L" : "M"}${x.toFixed(1)},${py.toFixed(1)}`;
      pen = true;
    }
    return d;
  }, [history, size]);

  return (
    <View style={styles.box} onLayout={onLayout}>
      {size.w > 0 && (
        <Svg width={size.w} height={size.h}>
          {grid.map((m) => {
            const pc = m % 12;
            const stroke = pc === 0 ? colors.gridStrong : NAMES[pc] ? colors.grid : colors.gridFaint;
            return (
              <Line key={m} x1={GUTTER} x2={size.w} y1={y(m)} y2={y(m)} stroke={stroke} strokeWidth={1} />
            );
          })}
          {grid
            .filter((m) => m % 12 === 0 || m % 12 === 9)
            .map((m) => (
              <SvgText key={`t${m}`} x={6} y={y(m) + 3} fontSize={10} fill={colors.inkFaint}>
                {`${NAMES[m % 12]}${Math.floor(m / 12) - 1}`}
              </SvgText>
            ))}
          <Path d={path} stroke={colors.accent} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    height: 240,
    borderRadius: 18,
    backgroundColor: colors.bgRaised,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: "hidden",
  },
});
