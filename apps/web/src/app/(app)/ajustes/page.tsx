import type { Metadata } from 'next';
import { ProfileSettingsView } from '@/modules/core';

export const metadata: Metadata = {
  title: 'Ajustes',
};

export default function AjustesPage() {
  return <ProfileSettingsView />;
}
