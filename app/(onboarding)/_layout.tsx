import { Stack } from 'expo-router';
import React from 'react';

import { useAppTheme } from '@/theme';

export default function OnboardingLayout() {
  const { colors } = useAppTheme();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="welcome" />
      <Stack.Screen name="income" />
      <Stack.Screen name="expenses" />
      <Stack.Screen name="method" />
      <Stack.Screen name="preview" />
    </Stack>
  );
}

