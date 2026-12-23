import type {
  PushDeviceRow,
  PushPlatform,
  ReminderRow,
  ReminderSourceType,
  ReminderStatus,
} from '@/shared/types/database';

export type { PushDeviceRow, PushPlatform, ReminderRow, ReminderSourceType, ReminderStatus };

export type ReminderRecurrenceMode = 'once' | 'daily' | 'weekly';

export type PushConfigStatus = {
  configured: boolean;
  vapidPublicKey: string | null;
};

export type PushSubscriptionPayload = {
  deviceId: string;
  label: string;
  platform: PushPlatform;
  subscription: {
    endpoint: string;
    keys: {
      p256dh: string;
      auth: string;
    };
  };
};

export type ReminderFormInput = {
  title: string;
  body: string;
  mode: ReminderRecurrenceMode;
  localDate: string;
  localTime: string;
  weekdays: number[];
  targetUrl: string;
  sourceType?: ReminderSourceType;
  sourceId?: string | null;
};
