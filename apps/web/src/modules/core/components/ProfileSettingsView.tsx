'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, Save } from 'lucide-react';
import { normalizeTimeHHMM } from '@/shared/lib/date';
import { profileUpdateSchema } from '@/modules/core/schemas';
import { signOutUser } from '@/modules/core/services/auth-service';
import { useCoreData } from '@/modules/core/hooks/use-core-data';
import type {
  CurrencyCode,
  LifeCategoryRow,
  ProfileRow,
  ProfileUpdate,
  ScoreWeights,
  ThemePreference,
} from '@/modules/core/types';
import { Button } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { CategoryBadge } from '@/shared/ui/CategoryIcon';
import { Field, Input, Select } from '@/shared/ui/Input';
import { Skeleton } from '@/shared/ui/Skeleton';
import { ThemeSegmentedControl } from '@/shared/ui/ThemeToggle';
import { useToast } from '@/shared/ui/Toast';
import { useUserSession } from '@/shared/ui/UserSessionContext';
import { invalidateViewCache } from '@/shared/lib/view-cache';
import { AiCapabilitiesCard } from '@/modules/ai';
import { PushDevicesCard } from '@/modules/notifications/components/PushDevicesCard';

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
      <header className="border-b border-border-subtle pb-4">
        <h1 className="text-[22px] font-semibold tracking-tight text-text-primary">Ajustes</h1>
        <p className="text-[13px] text-text-secondary mt-0.5">
          Preferencias de perfil, apariencia, jornada diaria, moneda y pesos del punteo.
        </p>
      </header>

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
            <label className="inline-flex items-center gap-2 cursor-pointer select-none min-h-[44px]">
              <input
                type="checkbox"
                checked={aiEnabled}
                onChange={(e) => setAiEnabled(e.target.checked)}
                className="size-4 accent-[var(--accent-focus)] cursor-pointer"
              />
              <span className="text-[13px] text-text-primary">
                {aiEnabled ? 'Activada' : 'Apagada'}
              </span>
            </label>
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
          <h2 className="text-[15px] font-semibold text-text-primary">Sesión</h2>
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
