'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Lock } from 'lucide-react';
import { loginSchema } from '@/modules/core/schemas';
import {
  isBrowserWebAuthnSupported,
  signInWithEmail,
  signInWithPasskey,
} from '@/modules/core/services/auth-service';
import { sanitizeRedirectPath } from '@/shared/lib/security';
import { Button } from '@/shared/ui/Button';
import { Field, Input } from '@/shared/ui/Input';

export function LoginForm({
  nextPath,
  backendConfigured,
}: {
  nextPath?: string;
  backendConfigured: boolean;
}) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [passkeySupported, setPasskeySupported] = useState(false);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setPasskeySupported(isBrowserWebAuthnSupported());
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const handlePasskeySignIn = async () => {
    setSubmitError(null);
    setPasskeyLoading(true);
    const result = await signInWithPasskey();
    setPasskeyLoading(false);

    if (!result.ok) {
      setSubmitError(result.errorMessage ?? 'No se pudo iniciar sesión con passkey.');
      return;
    }

    const destination = sanitizeRedirectPath(nextPath, '/hoy');
    router.replace(destination);
    router.refresh();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFieldErrors({});
    setSubmitError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const nextErrors: { email?: string; password?: string } = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'email' && !nextErrors.email) nextErrors.email = issue.message;
        if (key === 'password' && !nextErrors.password) nextErrors.password = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    const result = await signInWithEmail(parsed.data);
    setSubmitting(false);

    if (!result.ok) {
      setSubmitError(result.errorMessage ?? 'No se pudo iniciar sesión.');
      return;
    }

    const destination = sanitizeRedirectPath(nextPath, '/hoy');
    router.replace(destination);
    router.refresh();
  };

  return (
    <div className="w-full max-w-[380px]">
      <div className="mb-6 flex items-center gap-2.5">
        <span
          className="size-8 rounded-sm border border-border-default bg-surface-1 flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <span className="grid grid-cols-2 gap-[2.5px]">
            <span className="size-2 rounded-[1px] bg-text-primary" />
            <span className="size-2 rounded-[1px] border border-text-secondary" />
            <span className="size-2 rounded-[1px] border border-text-secondary" />
            <span className="size-2 rounded-full bg-status-success" />
          </span>
        </span>
        <div>
          <h1 className="text-[18px] font-semibold tracking-tight text-text-primary leading-tight">
            solodev
          </h1>
          <p className="text-[12px] text-text-secondary">Acceso privado</p>
        </div>
      </div>

      <section className="rounded-md border border-border-default bg-surface-1 p-5">
        {!backendConfigured ? (
          <div
            role="status"
            className="mb-4 rounded-sm border border-border-default bg-status-warning-bg px-3 py-2.5 text-[12px] text-text-primary"
          >
            <p className="font-medium text-status-warning">Backend pendiente de despliegue</p>
            <p className="text-text-secondary mt-0.5">
              Define <code className="font-mono">AMPLIFY_BACKEND_URL</code> y{' '}
              <code className="font-mono">AMPLIFY_BACKEND_PUBLISHABLE_KEY</code> (o despliega en
              Amplify <code className="font-mono">preview</code>) para iniciar sesión.
            </p>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <Field id="login-email" label="Correo" error={fieldErrors.email}>
            <Input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="tu@correo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              invalid={Boolean(fieldErrors.email)}
              disabled={submitting}
              required
            />
          </Field>

          <Field id="login-password" label="Contraseña" error={fieldErrors.password}>
            <Input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              invalid={Boolean(fieldErrors.password)}
              disabled={submitting}
              required
            />
          </Field>

          {submitError ? (
            <div
              role="alert"
              className="rounded-sm border border-status-danger bg-status-danger-bg px-3 py-2 text-[13px] text-status-danger"
            >
              {submitError}
            </div>
          ) : null}

          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            disabled={!backendConfigured || passkeyLoading}
            icon={<Lock className="size-3.5" strokeWidth={1.75} />}
            className="w-full mt-1"
          >
            Iniciar sesión
          </Button>
        </form>

        {passkeySupported && backendConfigured ? (
          <div className="mt-4 pt-4 border-t border-border-subtle flex flex-col gap-2">
            <Button
              type="button"
              variant="secondary"
              loading={passkeyLoading}
              disabled={submitting}
              onClick={() => void handlePasskeySignIn()}
              icon={<KeyRound className="size-3.5" strokeWidth={1.75} />}
              className="w-full"
            >
              Iniciar sesión con Passkey
            </Button>
          </div>
        ) : null}
      </section>

      <p className="mt-4 text-[12px] text-text-muted text-center">
        Registro público deshabilitado. Solo cuentas autorizadas por CLI.
      </p>
    </div>
  );
}
