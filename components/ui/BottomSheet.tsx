import { X } from 'lucide-react-native';
import React, { useEffect } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '@/theme';

interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  maxHeightPercent?: number;
}

export function BottomSheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  maxHeightPercent = 88,
}: BottomSheetProps) {
  const { colors, typography, radii, spacing, minTouchTarget, reducedMotion } =
    useAppTheme();
  const insets = useSafeAreaInsets();

  const translateY = useSharedValue(400);
  const backdropOpacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      if (reducedMotion) {
        translateY.value = 0;
        backdropOpacity.value = 1;
      } else {
        backdropOpacity.value = withTiming(1, { duration: 180 });
        translateY.value = withSpring(0, { damping: 22, stiffness: 260 });
      }
    } else {
      translateY.value = 400;
      backdropOpacity.value = 0;
    }
  }, [visible, reducedMotion, translateY, backdropOpacity]);

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const backdropAnimatedStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalRoot}
      >
        <Animated.View
          style={[
            styles.backdrop,
            { backgroundColor: colors.overlay },
            backdropAnimatedStyle,
          ]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close sheet"
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.card,
              borderTopLeftRadius: radii.cardLg,
              borderTopRightRadius: radii.cardLg,
              paddingBottom: Math.max(insets.bottom, spacing.xl),
              maxHeight: `${maxHeightPercent}%`,
              borderTopWidth: 1,
              borderColor: colors.border,
            },
            sheetAnimatedStyle,
          ]}
          accessibilityViewIsModal
        >
          <View style={styles.handleWrapper}>
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
          </View>

          {title ? (
            <View
              style={[
                styles.header,
                {
                  paddingHorizontal: spacing.xl,
                  paddingBottom: spacing.md,
                },
              ]}
            >
              <View style={styles.headerText}>
                <Text style={[typography.heading, { color: colors.text }]}>{title}</Text>
                {subtitle ? (
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.muted, marginTop: 2 },
                    ]}
                  >
                    {subtitle}
                  </Text>
                ) : null}
              </View>
              <Pressable
                onPress={onClose}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Dismiss"
                style={[
                  styles.closeBtn,
                  {
                    minWidth: minTouchTarget,
                    minHeight: minTouchTarget,
                    backgroundColor: colors.surfaceElevated,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <X size={20} color={colors.text} />
              </Pressable>
            </View>
          ) : null}

          <ScrollView
            bounces={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: spacing.xl,
              paddingTop: spacing.xs,
            }}
          >
            {children}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  sheet: {
    width: '100%',
  },
  handleWrapper: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 6,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerText: {
    flex: 1,
    paddingRight: 12,
  },
  closeBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
