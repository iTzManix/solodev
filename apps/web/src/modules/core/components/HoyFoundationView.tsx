'use client';

import Link from 'next/link';
import { ArrowRight, CalendarDays, Clock, Coins, Settings, ShieldCheck } from 'lucide-react';
import {
  DEFAULT_LOCALE,
  DEFAULT_TIMEZONE,
  formatLocalDateHeader,
  getLaPazGreeting,
  getLocalTimeString,
  normalizeTimeHHMM,
} from '@/shared/lib/date';
import { formatMoneyFromCents } from '@/shared/lib/money';
import { Card, CardHeader } from '@/shared/ui/Card';
import { CategoryBadge } from '@/shared/ui/CategoryIcon';
import { Button } from '@/shared/ui/Button';
import { Skeleton } from '@/shared/ui/Skeleton';
import { useCoreData } from '@/modules/core/hooks/use-core-data';

export function HoyFoundationView({
  userName,
  userEmail,
}: {
  userName: string | null;
  userEmail: string | null;
}) {
  const { profile, categories, loading, error, reload } = useCoreData(userName ?? '');

  if (loading) {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-72" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Skeleton variant="card" />
          <Skeleton variant="card" />
          <Skeleton variant="card" />
        </div>
        <Skeleton variant="card" className="h-40" />
      </div>
    );
  }

  if (error && !profile) {
    return (
      <Card>
        <CardHeader
          title="No se pudo cargar tu espacio"
          description={error}
          action={
            <Button variant="secondary" size="sm" onClick={() => void reload()}>
              Reintentar
            </Button>
          }
        />
      </Card>
    );
  }

  const timeZone = profile?.timezone ?? DEFAULT_TIMEZONE;
  const locale = profile?.locale ?? DEFAULT_LOCALE;
  const now = new Date();
  const greeting = getLaPazGreeting(now, timeZone);
  const dateLabel = formatLocalDateHeader(now, timeZone, locale);
  const currentTime = getLocalTimeString(now, timeZone);
  const displayName = profile?.display_name || userName || userEmail || 'Usuario';
  const dayStart = profile ? normalizeTimeHHMM(profile.day_start_time) : '05:00';
  const dayEnd = profile ? normalizeTimeHHMM(profile.day_end_time) : '23:30';
  const checkinTime = profile ? normalizeTimeHHMM(profile.checkin_time) : '20:45';
  const usdRate = profile?.default_usd_bob_rate ?? 6.96;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-border-subtle pb-5">
        <div>
          <p className="text-[13px] text-text-secondary tabular-nums">
            {dateLabel} · {currentTime} ({timeZone})
          </p>
          <h1 className="text-[24px] font-semibold tracking-tight text-text-primary mt-1">
            {greeting}, {displayName}
          </h1>
        </div>
        <Link href="/ajustes">
          <Button variant="secondary" size="sm" icon={<Settings className="size-3.5" strokeWidth={1.75} />}>
            Ajustes de perfil
          </Button>
        </Link>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <div className="flex items-center gap-2 text-text-secondary text-[13px] mb-2">
            <Clock className="size-4" strokeWidth={1.75} style={{ color: 'var(--cat-routine-icon)' }} />
            <span>Jornada activa y check-in</span>
          </div>
          <p className="text-[20px] font-semibold font-mono tabular-nums text-text-primary">
            {dayStart} – {dayEnd}
          </p>
          <p className="text-[12px] text-text-secondary mt-1 tabular-nums">
            Check-in nocturno configurado a las {checkinTime}
          </p>
        </Card>

        <Card>
          <div className="flex items-center gap-2 text-text-secondary text-[13px] mb-2">
            <Coins className="size-4" strokeWidth={1.75} style={{ color: 'var(--cat-money-icon)' }} />
            <span>Moneda y cambio base</span>
          </div>
          <p className="text-[20px] font-semibold font-mono tabular-nums text-text-primary">
            {profile?.currency ?? 'BOB'} · {formatMoneyFromCents(Math.round(usdRate * 100), 'BOB', locale)} / USD
          </p>
          <p className="text-[12px] text-text-secondary mt-1">
            Tasa manual configurable y editable por transacción
          </p>
        </Card>

        <Card>
          <div className="flex items-center gap-2 text-text-secondary text-[13px] mb-2">
            <ShieldCheck className="size-4" strokeWidth={1.75} style={{ color: 'var(--status-success)' }} />
            <span>Base F0 verificada</span>
          </div>
          <p className="text-[20px] font-semibold text-text-primary">Sesión y RLS activos</p>
          <p className="text-[12px] text-text-secondary mt-1">
            Perfil aislado por dueño, tema dark/light y PWA lista
          </p>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Categorías de tu sistema"
          description="Sembradas desde tu horario de 60 días y listas para el calendario DnD en F1."
        />
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <CategoryBadge
              key={cat.id}
              name={cat.name}
              icon={cat.icon}
              slug={cat.slug}
              colorToken={cat.color_token}
            />
          ))}
        </div>
      </Card>

      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span
            className="size-9 rounded-sm border flex items-center justify-center shrink-0 mt-0.5"
            style={{
              color: 'var(--cat-deep_work-icon)',
              backgroundColor: 'var(--cat-deep_work-bg)',
              borderColor: 'var(--cat-deep_work-border)',
            }}
          >
            <CalendarDays className="size-4" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-[15px] font-semibold text-text-primary">
              Siguiente paso: F1 (Planner, Horario DnD y Punteo 0–100)
            </h2>
            <p className="text-[13px] text-text-secondary mt-0.5 max-w-[64ch]">
              Las fundaciones de F0 ya están activas. Al entrar a F1 conectaremos el calendario
              arrastrable al minuto, el importador de tu Excel de 60 días, el Kanban, los hábitos y
              el check-in de las {checkinTime}.
            </p>
          </div>
        </div>
        <Link href="/planner" className="shrink-0">
          <Button variant="secondary" size="sm" icon={<ArrowRight className="size-3.5" />}>
            Ver Planner
          </Button>
        </Link>
      </Card>
    </div>
  );
}
