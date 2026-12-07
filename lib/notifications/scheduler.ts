import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import {
  Holding,
  IncomeStream,
  Loan,
  RecurringExpense,
  UserSettings,
} from '@/types';

import { buildScheduledReminderPlan } from './planner';

const REMINDER_CHANNEL_ID = 'budgeto-reminders';
let handlerInitialized = false;
let channelInitialized = false;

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

async function ensureNotificationChannelConfigured(): Promise<void> {
  if (channelInitialized || Platform.OS !== 'android') return;
  channelInitialized = true;
  try {
    await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
      name: 'Budgeto Reminders',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#383BFF',
    });
  } catch {
    // Channel registration is best-effort
  }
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
  recurringExpenses?: RecurringExpense[];
  requestPermissionIfNeeded?: boolean;
}): Promise<number> {
  if (Platform.OS === 'web') return 0;

  try {
    ensureNotificationHandlerConfigured();
    await ensureNotificationChannelConfigured();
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
      recurringExpenses: params.recurringExpenses ?? [],
    });

    for (const item of plan) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: item.title,
          body: item.body,
          sound: 'default',
          data: { route: item.route },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: item.triggerDate,
          ...(Platform.OS === 'android' ? { channelId: REMINDER_CHANNEL_ID } : {}),
        },
      });
    }

    return plan.length;
  } catch {
    return 0;
  }
}

export interface TestNotificationResult {
  ok: boolean;
  reason?: 'web_unsupported' | 'permission_denied' | 'error';
}

export async function sendTestNotification(): Promise<TestNotificationResult> {
  if (Platform.OS === 'web') {
    return { ok: false, reason: 'web_unsupported' };
  }

  try {
    ensureNotificationHandlerConfigured();
    await ensureNotificationChannelConfigured();
    const granted = await requestNotificationPermissions();
    if (!granted) {
      return { ok: false, reason: 'permission_denied' };
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Budgeto Notification Test',
        body: 'Notifications are working! Due-date alerts fire 3 days before, 1 day before, and on the due day.',
        sound: 'default',
        data: { route: '/setting/notifications' },
      },
      trigger:
        Platform.OS === 'android'
          ? {
              type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
              seconds: 1,
              channelId: REMINDER_CHANNEL_ID,
            }
          : null,
    });
    return { ok: true };
  } catch {
    return { ok: false, reason: 'error' };
  }
}
