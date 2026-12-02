import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { Holding, IncomeStream, Loan, UserSettings } from '@/types';

import { buildScheduledReminderPlan } from './planner';

let handlerInitialized = false;

export function ensureNotificationHandlerConfigured(): void {
  if (handlerInitialized || Platform.OS === 'web') return;
  handlerInitialized = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export async function requestNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const req = await Notifications.requestPermissionsAsync();
    return req.granted;
  } catch {
    return false;
  }
}

export async function syncRollingNotifications(params: {
  settings: UserSettings;
  loans: Loan[];
  incomeStreams: IncomeStream[];
  holdings: Holding[];
  requestPermissionIfNeeded?: boolean;
}): Promise<number> {
  if (Platform.OS === 'web') return 0;

  try {
    ensureNotificationHandlerConfigured();
    const { settings, requestPermissionIfNeeded = false } = params;
    const anyEnabled =
      settings.notifications.dailyReminder ||
      settings.notifications.billReminder ||
      settings.notifications.weeklySummary;

    await Notifications.cancelAllScheduledNotificationsAsync();

    if (!anyEnabled) return 0;

    const perms = await Notifications.getPermissionsAsync();
    if (!perms.granted) {
      if (!requestPermissionIfNeeded) return 0;
      const asked = await Notifications.requestPermissionsAsync();
      if (!asked.granted) return 0;
    }

    const plan = buildScheduledReminderPlan({
      settings: params.settings,
      loans: params.loans,
      incomeStreams: params.incomeStreams,
      holdings: params.holdings,
    });

    for (const item of plan) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: item.title,
          body: item.body,
          data: { route: item.route },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: item.triggerDate,
        },
      });
    }

    return plan.length;
  } catch {
    return 0;
  }
}
