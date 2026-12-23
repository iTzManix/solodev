import type { Metadata } from 'next';
import { readBackendEnv } from '@/shared/config/env';
import { ThemeToggle } from '@/shared/ui/ThemeToggle';
import { LoginForm } from '@/modules/core';

export const metadata: Metadata = {
  title: 'Iniciar sesión',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const backendConfigured = Boolean(readBackendEnv());

  return (
    <main className="min-h-dvh flex flex-col bg-canvas">
      <header className="flex items-center justify-end p-4">
        <ThemeToggle />
      </header>
      <div className="flex-1 flex items-center justify-center px-4 pb-12">
        <LoginForm nextPath={params.next} backendConfigured={backendConfigured} />
      </div>
    </main>
  );
}
