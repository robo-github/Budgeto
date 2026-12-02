import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components';
import { useAppTheme } from '@/theme';

export default function GoalDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, typography, spacing } = useAppTheme();

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.background, padding: spacing.xl },
      ]}
    >
      <Card>
        <Text style={[typography.title, { color: colors.text }]}>
          Goal: {id}
        </Text>
        <Text
          style={[
            typography.body,
            { color: colors.muted, marginTop: spacing.sm },
          ]}
        >
          Goal ring, contribution history, manual add/withdraw, and completion
          celebration will be implemented in Milestone 5.
        </Text>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});

