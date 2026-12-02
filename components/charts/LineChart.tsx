import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Stop,
} from 'react-native-svg';

import { useAppTheme } from '@/theme';

export interface LineChartPoint {
  label: string;
  value: number;
  secondaryValue?: number;
}

interface LineChartProps {
  data: LineChartPoint[];
  height?: number;
  width?: number;
  lineColor?: string;
  secondaryColor?: string;
  showZeroLine?: boolean;
  emptyLabel?: string;
}

function downsamplePoints(
  points: LineChartPoint[],
  maxPoints: number = 180
): LineChartPoint[] {
  if (points.length <= maxPoints) return points;
  const step = (points.length - 1) / (maxPoints - 1);
  const out: LineChartPoint[] = [];
  for (let i = 0; i < maxPoints; i++) {
    const idx = Math.min(points.length - 1, Math.round(i * step));
    const item = points[idx];
    if (item) out.push(item);
  }
  return out;
}

export function LineChart({
  data,
  height = 156,
  width = 300,
  lineColor,
  secondaryColor,
  showZeroLine = true,
  emptyLabel = 'No chart points yet',
}: LineChartProps) {
  const { colors, typography } = useAppTheme();
  const primary = lineColor ?? colors.primary;
  const secondary = secondaryColor ?? colors.periwinkle;

  const sampled = useMemo(() => downsamplePoints(data, 180), [data]);

  const geometry = useMemo(() => {
    if (sampled.length === 0) return null;

    const padX = 8;
    const padY = 14;
    const usableW = Math.max(20, width - padX * 2);
    const usableH = Math.max(20, height - padY * 2);

    const allVals: number[] = [];
    for (const p of sampled) {
      allVals.push(p.value);
      if (p.secondaryValue !== undefined) allVals.push(p.secondaryValue);
    }
    if (showZeroLine) allVals.push(0);

    const minVal = Math.min(...allVals);
    const maxVal = Math.max(...allVals);
    const span = maxVal - minVal === 0 ? 1 : maxVal - minVal;

    const toX = (idx: number) =>
      sampled.length === 1
        ? padX + usableW / 2
        : padX + (idx / (sampled.length - 1)) * usableW;
    const toY = (v: number) => padY + ((maxVal - v) / span) * usableH;

    const primaryCoords = sampled.map((p, idx) => ({
      x: toX(idx),
      y: toY(p.value),
    }));

    const linePath = primaryCoords
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');

    const zeroY = toY(0);
    const first = primaryCoords[0];
    const last = primaryCoords[primaryCoords.length - 1];
    const areaPath =
      first && last
        ? `${linePath} L ${last.x.toFixed(1)} ${zeroY.toFixed(1)} L ${first.x.toFixed(
            1
          )} ${zeroY.toFixed(1)} Z`
        : '';

    const hasSecondary = sampled.some((p) => p.secondaryValue !== undefined);
    const secondaryPath = hasSecondary
      ? sampled
          .map((p, idx) => {
            const x = toX(idx);
            const y = toY(p.secondaryValue ?? p.value);
            return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
          })
          .join(' ')
      : '';

    return {
      linePath,
      areaPath,
      secondaryPath,
      zeroY,
      lastPoint: last,
      startLabel: sampled[0]?.label ?? '',
      endLabel: sampled[sampled.length - 1]?.label ?? '',
    };
  }, [sampled, width, height, showZeroLine]);

  if (!geometry) {
    return (
      <View style={[styles.emptyBox, { height }]}>
        <Text style={[typography.caption, { color: colors.muted }]}>
          {emptyLabel}
        </Text>
      </View>
    );
  }

  return (
    <View>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Defs>
          <LinearGradient id="line-area-fill" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={primary} stopOpacity="0.28" />
            <Stop offset="100%" stopColor={primary} stopOpacity="0.02" />
          </LinearGradient>
        </Defs>

        {showZeroLine ? (
          <Line
            x1="8"
            y1={geometry.zeroY}
            x2={width - 8}
            y2={geometry.zeroY}
            stroke={colors.border}
            strokeWidth="1"
            strokeDasharray="4 4"
          />
        ) : null}

        {geometry.areaPath ? (
          <Path d={geometry.areaPath} fill="url(#line-area-fill)" />
        ) : null}

        {geometry.secondaryPath ? (
          <Path
            d={geometry.secondaryPath}
            stroke={secondary}
            strokeWidth="2"
            strokeDasharray="5 4"
            fill="none"
          />
        ) : null}

        <Path
          d={geometry.linePath}
          stroke={primary}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />

        {geometry.lastPoint ? (
          <Circle
            cx={geometry.lastPoint.x}
            cy={geometry.lastPoint.y}
            r="4"
            fill={primary}
            stroke={colors.white}
            strokeWidth="1.5"
          />
        ) : null}
      </Svg>

      <View style={styles.axisRow}>
        <Text style={[typography.caption, { color: colors.muted, fontSize: 11 }]}>
          {geometry.startLabel}
        </Text>
        <Text style={[typography.caption, { color: colors.muted, fontSize: 11 }]}>
          {geometry.endLabel}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  axisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
});

