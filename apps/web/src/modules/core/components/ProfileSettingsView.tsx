'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, Save, Settings, BellRing } from 'lucide-react';
import { normalizeTimeHHMM } from '@/shared/lib/date';
import { profileUpdateSchema } from '@/modules/core/schemas';
import { signOutUser } from '@/modules/core/services/auth-service';
import { useCoreData } from '@/modules/core/hooks/use-core-data';
import type {
  CurrencyCode,
  LifeCategoryRow,
  NotificationPrefs,
  NotificationSectionSlug,
  ProfileRow,
  ProfileUpdate,
  ScoreWeights,
  ThemePreference,
} from '@/modules/core/types';
import {
  NOTIFICATION_SECTIONS,
  NOTIFICATION_SECTION_ORDER,
  normalizeNotificationPrefs,
} from '@/modules/notifications/lib/day-countdown';
import { Button } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { CategoryBadge } from '@/shared/ui/CategoryIcon';
import { Field, Input, Select, Switch } from '@/shared/ui/Input';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Skeleton } from '@/shared/ui/Skeleton';
import { ThemeSegmentedControl } from '@/shared/ui/ThemeToggle';
import { useToast } from '@/shared/ui/Toast';
import { useUserSession } from '@/shared/ui/UserSessionContext';
import { invalidateViewCache } from '@/shared/lib/view-cache';
import { AiCapabilitiesCard } from '@/modules/ai';
import { PushDevicesCard } from '@/modules/notifications/components/PushDevicesCard';
import { PasskeysCard } from '@/modules/core/components/PasskeysCard';
import { DataExportCard } from '@/modules/core/components/DataExportCard';

const TIMEZONE_OPTIONS = [
  { value: 'America/La_Paz', label: 'America/La_Paz (UTC−4)' },
  { value: 'America/Lima', label: 'America/Lima (UTC−5)' },
  { value: 'America/Santiago', label: 'America/Santiago' },
  { value: 'America/Argentina/Buenos_Aires', label: 'America/Buenos_Aires (UTC−3)' },
  { value: 'America/Bogota', label: 'America/Bogota (UTC−5)' },
  { value: 'UTC', label: 'UTC' },
];

const WEEKDAY_OPTIONS = [
  { value: 1, label: 'Lunes' },
  { value: 7, label: 'Domingo' },
];

function ProfileSettingsForm({
  profile,
  categories,
  userEmail,
  saveProfile,
}: {
  profile: ProfileRow;
  categories: LifeCategoryRow[];
  userEmail: string | null;
  saveProfile: (patch: ProfileUpdate) => Promise<{ ok: boolean; error: string | null }>;
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [displayName, setDisplayName] = useState(profile.display_name);
  const [timezone, setTimezone] = useState(profile.timezone);
  const [currency, setCurrency] = useState<CurrencyCode>(profile.currency);
  const [usdRate, setUsdRate] = useState(String(profile.default_usd_bob_rate));
  const [weekStartsOn, setWeekStartsOn] = useState(profile.week_starts_on);
  const [dayStart, setDayStart] = useState(normalizeTimeHHMM(profile.day_start_time));
  const [dayEnd, setDayEnd] = useState(normalizeTimeHHMM(profile.day_end_time));
  const [checkinTime, setCheckinTime] = useState(normalizeTimeHHMM(profile.checkin_time));
  const [theme, setTheme] = useState<ThemePreference>(profile.theme);
  const [aiEnabled, setAiEnabled] = useState(profile.ai_enabled);
  const [weights, setWeights] = useState<ScoreWeights>(profile.score_weights);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>(() =>
    normalizeNotificationPrefs(profile.notification_prefs),
  );

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const weightsTotal = weights.build + weights.avoid + weights.blocks + weights.lifestyle;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const parsedRate = Number.parseFloat(usdRate.replace(',', '.'));
    const parsed = profileUpdateSchema.safeParse({
      display_name: displayName,
      timezone,
      locale: profile.locale,
      currency,
      default_usd_bob_rate: parsedRate,
      week_starts_on: weekStartsOn,
      day_start_time: dayStart,
      day_end_time: dayEnd,
      checkin_time: checkinTime,
      theme,
      score_weights: weights,
      notification_prefs: notifPrefs,
      ai_enabled: aiEnabled,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Revisa los campos del formulario.');
      return;
    }

    setSaving(true);
    const res = await saveProfile(parsed.data);
    setSaving(false);

    if (!res.ok) {
      setFormError(res.error ?? 'No se pudieron guardar los cambios.');
      toast('Error al guardar ajustes', 'danger');
      return;
    }

    invalidateViewCache('ai:status');
    toast('Ajustes guardados', 'success');
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    const res = await signOutUser();
    setSigningOut(false);

    if (!res.ok) {
      toast(res.errorMessage ?? 'No se pudo cerrar sesión', 'danger');
      return;
    }

    router.replace('/login');
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-6 max-w-[780px]">
      <PageHeader
        icon={Settings}
        tone="zinc"
        title="Ajustes"
        description="Preferencias de perfil, apariencia, jornada diaria, moneda y pesos del punteo."
      />

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        <Card>
          <CardHeader
            title="Apariencia y perfil"
            description="El cambio de tema se aplica al instante sin parpadeo."
          />

          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-text-primary">Tema</span>
              <ThemeSegmentedControl value={theme} onChange={setTheme} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field id="settings-name" label="Nombre visible">
                <Input
                  id="settings-name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Tu nombre"
                  maxLength={120}
                />
              </Field>

              <Field id="settings-email" label="Cuenta">
                <Input id="settings-email" value={userEmail ?? ''} disabled />
              </Field>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Zona horaria, jornada y moneda"
            description="Agrupación por fecha local (nunca UTC) y ventana activa del calendario."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field id="settings-tz" label="Zona horaria">
              <Select
                id="settings-tz"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              >
                {TIMEZONE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </Field>

            <Field id="settings-week-start" label="Inicio de semana">
              <Select
                id="settings-week-start"
                value={weekStartsOn}
                onChange={(e) => setWeekStartsOn(Number.parseInt(e.target.value, 10))}
              >
                {WEEKDAY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </Field>

            <Field id="settings-day-start" label="Inicio de jornada">
              <Input
                id="settings-day-start"
                type="time"
                value={dayStart}
                onChange={(e) => setDayStart(e.target.value)}
                className="font-mono tabular-nums"
              />
            </Field>

            <Field id="settings-day-end" label="Fin de jornada">
              <Input
                id="settings-day-end"
                type="time"
                value={dayEnd}
                onChange={(e) => setDayEnd(e.target.value)}
                className="font-mono tabular-nums"
              />
            </Field>

            <Field id="settings-checkin" label="Hora de check-in nocturno">
              <Input
                id="settings-checkin"
                type="time"
                value={checkinTime}
                onChange={(e) => setCheckinTime(e.target.value)}
                className="font-mono tabular-nums"
              />
            </Field>

            <Field id="settings-currency" label="Moneda principal">
              <Select
                id="settings-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              >
                <option value="BOB">BOB — Boliviano (Bs)</option>
                <option value="USD">USD — Dólar estadounidense ($)</option>
              </Select>
            </Field>

            <Field
              id="settings-usd-rate"
              label="Tasa base USD → BOB"
              hint="Valor sugerido al registrar un gasto en USD (siempre editable en cada transacción)."
              className="sm:col-span-2"
            >
              <Input
                id="settings-usd-rate"
                type="text"
                inputMode="decimal"
                value={usdRate}
                onChange={(e) => setUsdRate(e.target.value)}
                className="font-mono tabular-nums max-w-[220px]"
              />
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Pesos del punteo diario (0–100)"
            description="Se normalizan automáticamente según los componentes activos cada día."
            action={
              <span
                className={
                  weightsTotal === 100
                    ? 'text-[12px] font-mono tabular-nums text-status-success'
                    : 'text-[12px] font-mono tabular-nums text-status-danger'
                }
              >
                Total: {weightsTotal} / 100
              </span>
            }
          />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {(
              [
                { key: 'build', label: 'Hábitos build' },
                { key: 'avoid', label: 'Anti-hábitos' },
                { key: 'blocks', label: 'Bloques / Gym' },
                { key: 'lifestyle', label: 'Comidas / Gastos' },
              ] as const
            ).map(({ key, label }) => (
              <Field key={key} id={`weight-${key}`} label={label}>
                <Input
                  id={`weight-${key}`}
                  type="number"
                  min={0}
                  max={100}
                  value={weights[key]}
                  onChange={(e) => {
                    const num = Number.parseInt(e.target.value || '0', 10);
                    setWeights((prev) => ({
                      ...prev,
                      [key]: Number.isNaN(num) ? 0 : Math.max(0, Math.min(100, num)),
                    }));
                  }}
                  className="font-mono tabular-nums"
                />
              </Field>
            ))}
          </div>

          <div className="mt-4 pt-4 border-t border-border-subtle flex items-center justify-between gap-4">
            <div>
              <p className="text-[13px] font-medium text-text-primary">Funciones de IA opcionales</p>
              <p className="text-[12px] text-text-secondary">
                Habilita extracción transitoria con Gemini Vision / IA en Ejercicio y Nutrición.
              </p>
            </div>
            <Switch
              checked={aiEnabled}
              onChange={setAiEnabled}
              label={aiEnabled ? 'Activada' : 'Apagada'}
            />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Avisos del día (Toast en Web)"
            description="Muestra avisos in-app con cuenta regresiva antes de cada bloque (ej. Deep Work en 15 min, 5 min, ahora). En Android usan notificaciones nativas por sección."
            action={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={<BellRing className="size-3.5" strokeWidth={1.75} />}
                onClick={() =>
                  toast('18:30–20:00 · Prepárate para entrenar', 'neutral', {
                    title: 'Ejercicio en 15 min',
                    badgeLabel: 'Ejercicio',
                    colorVar: '--cat-fitness-icon',
                    href: '/ejercicio',
                    hrefLabel: 'Ir a Ejercicio',
                  })
                }
              >
                Probar toast
              </Button>
            }
          />

          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[13px] font-medium text-text-primary">Cuenta regresiva activa</p>
                <p className="text-[12px] text-text-secondary">
                  Activa avisos de bloques, hábitos con hora y check-in nocturno.
                </p>
              </div>
              <Switch
                checked={notifPrefs.enabled}
                onChange={(checked) => setNotifPrefs((prev) => ({ ...prev, enabled: checked }))}
                label={notifPrefs.enabled ? 'Activa' : 'Pausada'}
              />
            </div>

            {notifPrefs.enabled ? (
              <>
                <div className="flex flex-col gap-2">
                  <span className="text-[12px] font-medium text-text-secondary">
                    Intervalos para bloques activos (min antes)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[30, 15, 10, 5, 0].map((min) => {
                      const active = notifPrefs.offsets_min.includes(min);
                      return (
                        <button
                          key={min}
                          type="button"
                          onClick={() =>
                            setNotifPrefs((prev) => {
                              const exists = prev.offsets_min.includes(min);
                              const next = exists
                                ? prev.offsets_min.filter((v) => v !== min)
                                : [...prev.offsets_min, min].sort((a, b) => b - a);
                              return { ...prev, offsets_min: next };
                            })
                          }
                          className={
                            active
                              ? 'rounded-sm border border-accent-focus bg-surface-3 px-2.5 py-1 text-[12px] font-mono text-text-primary cursor-pointer'
                              : 'rounded-sm border border-border-default bg-surface-1 px-2.5 py-1 text-[12px] font-mono text-text-muted hover:text-text-primary cursor-pointer'
                          }
                        >
                          {min === 0 ? 'Ahora' : `${min} min`}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <span className="text-[12px] font-medium text-text-secondary">
                    Sueño (prepara tu descanso)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: '15 min antes', values: [15] },
                      { label: '30 min antes', values: [30] },
                      { label: 'Desactivado', values: [] as number[] },
                    ].map((opt) => {
                      const active =
                        opt.values.length === notifPrefs.sleep_offsets_min.length &&
                        opt.values.every((v, i) => notifPrefs.sleep_offsets_min[i] === v);
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() =>
                            setNotifPrefs((prev) => ({
                              ...prev,
                              sleep_offsets_min: [...opt.values],
                            }))
                          }
                          className={
                            active
                              ? 'rounded-sm border border-accent-focus bg-surface-3 px-2.5 py-1 text-[12px] text-text-primary cursor-pointer'
                              : 'rounded-sm border border-border-default bg-surface-1 px-2.5 py-1 text-[12px] text-text-muted hover:text-text-primary cursor-pointer'
                          }
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <span className="text-[12px] font-medium text-text-secondary">
                    Secciones habilitadas
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {NOTIFICATION_SECTION_ORDER.map((slug: NotificationSectionSlug) => {
                      const meta = NOTIFICATION_SECTIONS[slug];
                      const active = notifPrefs.sections[slug];
                      return (
                        <button
                          key={slug}
                          type="button"
                          onClick={() =>
                            setNotifPrefs((prev) => ({
                              ...prev,
                              sections: {
                                ...prev.sections,
                                [slug]: !prev.sections[slug],
                              },
                            }))
                          }
                          style={
                            active
                              ? {
                                  borderColor: `color-mix(in oklab, var(${meta.colorVar}) 55%, transparent)`,
                                  backgroundColor: `color-mix(in oklab, var(${meta.colorVar}) 14%, var(--surface-1))`,
                                }
                              : undefined
                          }
                          className={
                            active
                              ? 'inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 text-[12px] font-medium text-text-primary cursor-pointer'
                              : 'inline-flex items-center gap-1.5 rounded-sm border border-border-default bg-surface-1 px-2.5 py-1 text-[12px] text-text-muted hover:text-text-primary cursor-pointer'
                          }
                        >
                          <span
                            className="size-2 rounded-full"
                            style={{
                              backgroundColor: active ? `var(${meta.colorVar})` : 'var(--border-strong)',
                            }}
                            aria-hidden="true"
                          />
                          <span>{meta.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </Card>

        {formError ? (
          <div
            role="alert"
            className="rounded-sm border border-status-danger bg-status-danger-bg px-3.5 py-2.5 text-[13px] text-status-danger"
          >
            {formError}
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2">
          <Button
            type="submit"
            variant="primary"
            loading={saving}
            icon={<Save className="size-4" strokeWidth={1.75} />}
          >
            Guardar cambios
          </Button>
        </div>
      </form>

      <AiCapabilitiesCard aiEnabledProp={aiEnabled} />

      <PasskeysCard />

      <DataExportCard />

      <PushDevicesCard />

      <Card>
        <CardHeader
          title="Categorías globales"
          description="Colores semánticos compartidos en horario, hábitos y gráficas."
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

      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-text-primary">Sesión</h2>
          <p className="text-[13px] text-text-secondary">
            Cierra tu sesión invalidando el token en el servidor de Amplify.
          </p>
        </div>
        <Button
          variant="danger"
          loading={signingOut}
          onClick={() => void handleSignOut()}
          icon={<LogOut className="size-4" strokeWidth={1.75} />}
        >
          Cerrar sesión
        </Button>
      </Card>
    </div>
  );
}

export function ProfileSettingsView({
  userEmail,
  userName,
}: {
  userEmail?: string | null;
  userName?: string | null;
}) {
  const session = useUserSession();
  const effectiveEmail = userEmail ?? session.userEmail;
  const effectiveName = userName ?? session.userName;
  const { profile, categories, loading, error, reload, saveProfile } = useCoreData(effectiveName ?? '');

  if (loading) {
    return (
      <div className="flex flex-col gap-5 max-w-[780px]">
        <Skeleton className="h-7 w-40" />
        <Skeleton variant="card" className="h-64" />
        <Skeleton variant="card" className="h-44" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <Card className="max-w-[780px]">
        <CardHeader
          title="No se pudo cargar tu perfil"
          description={error ?? 'Error al cargar la configuración.'}
          action={
            <Button variant="secondary" size="sm" onClick={() => void reload()}>
              Reintentar
            </Button>
          }
        />
      </Card>
    );
  }

  return (
    <ProfileSettingsForm
      key={profile.updated_at}
      profile={profile}
      categories={categories}
      userEmail={effectiveEmail}
      saveProfile={saveProfile}
    />
  );
}
