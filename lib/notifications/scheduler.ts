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

const REMINDER_CHANNEL_ID = 'budgeto-reminders-v2';
let handlerInitialized = false;
let channelInitialized = false;

function isPermissionGranted(
  status: Notifications.NotificationPermissionsStatus
): boolean {
  return (
    status.granted ||
    status.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
  );
}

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
  try {
    await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
      name: 'Budgeto Reminders',
      importance: Notifications.AndroidImportance.MAX,
      sound: 'default',
      vibrationPattern: [0, 250, 250, 250],
      enableVibrate: true,
      showBadge: true,
      lightColor: '#383BFF',
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
    channelInitialized = true;
  } catch {
    // Retry next time if native channel creation failed
  }
}

export async function requestNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    ensureNotificationHandlerConfigured();
    await ensureNotificationChannelConfigured();
    const current = await Notifications.getPermissionsAsync();
    if (isPermissionGranted(current)) return true;
    const req = await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: true,
        allowSound: true,
      },
    });
    return isPermissionGranted(req);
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
    if (!isPermissionGranted(perms)) {
      if (!requestPermissionIfNeeded) return 0;
      const asked = await Notifications.requestPermissionsAsync({
        ios: {
          allowAlert: true,
          allowBadge: true,
          allowSound: true,
        },
      });
      if (!isPermissionGranted(asked)) return 0;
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
          priority: Notifications.AndroidNotificationPriority.HIGH,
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
  errorMessage?: string;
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
        priority: Notifications.AndroidNotificationPriority.MAX,
        data: { route: '/setting/notifications' },
      },
      trigger:
        Platform.OS === 'android'
          ? { channelId: REMINDER_CHANNEL_ID }
          : null,
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      reason: 'error',
      errorMessage: err instanceof Error ? err.message : undefined,
    };
  }
}
