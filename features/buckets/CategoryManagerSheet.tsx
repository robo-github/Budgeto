import * as Haptics from 'expo-haptics';
import { Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet, Button, Chip, IconBadge } from '@/components';
import { CUSTOM_CATEGORY_ICONS } from '@/lib/constants';
import { AppIcon } from '@/lib/icons';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

interface CategoryManagerSheetProps {
  visible: boolean;
  onClose: () => void;
  bucketId: string;
  bucketName: string;
  bucketColor: string;
}

export function CategoryManagerSheet({
  visible,
  onClose,
  bucketId,
  bucketName,
  bucketColor,
}: CategoryManagerSheetProps) {
  const { colors, typography, spacing, radii, minTouchTarget } = useAppTheme();

  const categories = useFinanceStore((s) => s.categories);
  const addCustomCategory = useFinanceStore((s) => s.addCustomCategory);
  const deleteCustomCategory = useFinanceStore((s) => s.deleteCustomCategory);

  const [name, setName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState<string>('wallet');
  const [error, setError] = useState<string | null>(null);

  const bucketCategories = categories.filter((c) => c.bucketId === bucketId);

  const handleAdd = async () => {
    if (!name.trim()) {
      setError('Enter a sub-category name');
      return;
    }
    await addCustomCategory({
      bucketId,
      name: name.trim(),
      icon: selectedIcon,
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setName('');
    setError(null);
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={`${bucketName} sub-categories`}
      subtitle="Add custom categories with icons"
    >
      <View style={styles.list}>
        {bucketCategories.map((cat) => (
          <View
            key={cat.id}
            style={[
              styles.catRow,
              {
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
                paddingVertical: spacing.sm,
              },
            ]}
          >
            <IconBadge icon={cat.icon} color={bucketColor} size={36} />
            <Text
              style={[
                typography.bodyMedium,
                { color: colors.text, flex: 1, marginLeft: spacing.md },
              ]}
            >
              {cat.name}
            </Text>
            {cat.isCustom ? (
              <Pressable
                onPress={() => void deleteCustomCategory(cat.id)}
                accessibilityRole="button"
                accessibilityLabel={`Delete ${cat.name}`}
                style={{
                  minWidth: minTouchTarget,
                  minHeight: minTouchTarget,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Trash2 size={18} color={colors.danger} />
              </Pressable>
            ) : (
              <Chip label="Default" />
            )}
          </View>
        ))}
      </View>

      <Text
        style={[
          typography.caption,
          { color: colors.muted, marginTop: spacing.lg },
        ]}
      >
        NEW CUSTOM CATEGORY
      </Text>
      <TextInput
        value={name}
        onChangeText={(t) => {
          setName(t);
          setError(null);
        }}
        placeholder="e.g. Pet Care, Gym, Subscriptions"
        placeholderTextColor={colors.muted}
        accessibilityLabel="Custom category name"
        style={[
          typography.body,
          styles.input,
          {
            color: colors.text,
            backgroundColor: colors.surfaceElevated,
            borderRadius: radii.chip,
            marginTop: spacing.xs,
            paddingHorizontal: spacing.md,
          },
        ]}
      />

      <Text
        style={[
          typography.caption,
          { color: colors.muted, marginTop: spacing.md, marginBottom: spacing.xs },
        ]}
      >
        PICK AN ICON
      </Text>
      <View style={styles.iconGrid}>
        {CUSTOM_CATEGORY_ICONS.map((icon) => {
          const active = selectedIcon === icon;
          return (
            <Pressable
              key={icon}
              onPress={() => setSelectedIcon(icon)}
              accessibilityRole="button"
              accessibilityLabel={`Select ${icon} icon`}
              accessibilityState={{ selected: active }}
              style={[
                styles.iconOption,
                {
                  minWidth: minTouchTarget,
                  minHeight: minTouchTarget,
                  borderRadius: radii.chip,
                  backgroundColor: active
                    ? `${bucketColor}22`
                    : colors.surfaceElevated,
                  borderWidth: active ? 2 : 0,
                  borderColor: bucketColor,
                },
              ]}
            >
              <AppIcon
                name={icon}
                size={20}
                color={active ? bucketColor : colors.text}
              />
            </Pressable>
          );
        })}
      </View>

      {error ? (
        <Text
          style={[
            typography.caption,
            { color: colors.danger, marginTop: spacing.sm },
          ]}
        >
          {error}
        </Text>
      ) : null}

      <View style={{ marginTop: spacing.xl }}>
        <Button label="Add Sub-Category" fullWidth onPress={handleAdd} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  list: {},
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    height: 44,
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  iconOption: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});

