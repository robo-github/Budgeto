import * as Haptics from 'expo-haptics';
import { Minus, Plus } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import {
  GestureResponderEvent,
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useAppTheme } from '@/theme';

interface SliderProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  valueSuffix?: string;
  valueDisplay?: string;
  color?: string;
  onChange: (nextValue: number) => void;
}

export function Slider({
  label,
  value,
  min = 0,
  max = 100,
  step = 1,
  valueSuffix = '%',
  valueDisplay,
  color,
  onChange,
}: SliderProps) {
  const { colors, typography, tabularNums, radii, spacing, minTouchTarget } =
    useAppTheme();
  const [trackWidth, setTrackWidth] = useState(0);
  const trackWidthRef = useRef(0);
  const startRatioRef = useRef(0);
  const startPageXRef = useRef(0);

  const activeColor = color ?? colors.primary;
  const clamped = Math.max(min, Math.min(max, value));
  const ratio = max > min ? (clamped - min) / (max - min) : 0;

  const snapValue = (raw: number) => {
    const stepped = Math.round((raw - min) / step) * step + min;
    return Math.max(min, Math.min(max, stepped));
  };

  const handleResponderGrant = (evt: GestureResponderEvent) => {
    const width = trackWidthRef.current;
    if (width <= 0) return;
    const initialRatio = Math.max(0, Math.min(1, evt.nativeEvent.locationX / width));
    startRatioRef.current = initialRatio;
    startPageXRef.current = evt.nativeEvent.pageX;
    const nextVal = snapValue(min + initialRatio * (max - min));
    if (nextVal !== clamped) {
      onChange(nextVal);
    }
  };

  const handleResponderMove = (evt: GestureResponderEvent) => {
    const width = trackWidthRef.current;
    if (width <= 0) return;
    const dx = evt.nativeEvent.pageX - startPageXRef.current;
    const nextRatio = Math.max(0, Math.min(1, startRatioRef.current + dx / width));
    const nextVal = snapValue(min + nextRatio * (max - min));
    if (nextVal !== clamped) {
      onChange(nextVal);
    }
  };

  const handleLayout = (event: LayoutChangeEvent) => {
    const w = event.nativeEvent.layout.width;
    trackWidthRef.current = w;
    setTrackWidth(w);
  };

  const handleStep = (delta: number) => {
    const nextVal = snapValue(clamped + delta);
    if (nextVal !== clamped) {
      void Haptics.selectionAsync();
      onChange(nextVal);
    }
  };

  const thumbLeft = trackWidth > 0 ? ratio * Math.max(0, trackWidth - 22) : 0;

  return (
    <View style={{ marginBottom: spacing.md }}>
      <View style={styles.labelRow}>
        <Text style={[typography.bodyMedium, { color: colors.text }]}>
          {label}
        </Text>
        <Text
          style={[
            typography.bodySemibold,
            tabularNums,
            { color: activeColor },
          ]}
        >
          {valueDisplay ?? `${clamped}${valueSuffix}`}
        </Text>
      </View>

      <View style={[styles.controlRow, { marginTop: spacing.xs }]}>
        <Pressable
          onPress={() => handleStep(-step)}
          accessibilityRole="button"
          accessibilityLabel={`Decrease ${label}`}
          style={[
            styles.stepBtn,
            {
              minWidth: minTouchTarget - 8,
              minHeight: minTouchTarget - 8,
              borderRadius: radii.pill,
              backgroundColor: colors.surfaceElevated,
            },
          ]}
        >
          <Minus size={16} color={colors.text} />
        </Pressable>

        <View
          onLayout={handleLayout}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={handleResponderGrant}
          onResponderMove={handleResponderMove}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ min, max, now: clamped }}
          style={[
            styles.trackHitArea,
            { minHeight: minTouchTarget, marginHorizontal: spacing.sm },
          ]}
        >
          <View
            style={[
              styles.track,
              {
                backgroundColor: colors.surfaceElevated,
                borderRadius: radii.pill,
              },
            ]}
          >
            <View
              style={[
                styles.fill,
                {
                  width: `${ratio * 100}%`,
                  backgroundColor: activeColor,
                  borderRadius: radii.pill,
                },
              ]}
            />
          </View>
          <View
            style={[
              styles.thumb,
              {
                left: thumbLeft,
                backgroundColor: colors.card,
                borderColor: activeColor,
              },
            ]}
          />
        </View>

        <Pressable
          onPress={() => handleStep(step)}
          accessibilityRole="button"
          accessibilityLabel={`Increase ${label}`}
          style={[
            styles.stepBtn,
            {
              minWidth: minTouchTarget - 8,
              minHeight: minTouchTarget - 8,
              borderRadius: radii.pill,
              backgroundColor: colors.surfaceElevated,
            },
          ]}
        >
          <Plus size={16} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  controlRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackHitArea: {
    flex: 1,
    justifyContent: 'center',
  },
  track: {
    height: 8,
    width: '100%',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
  },
  thumb: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 4,
    elevation: 3,
  },
});
