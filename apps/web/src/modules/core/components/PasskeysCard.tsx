'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  deleteUserPasskey,
  isBrowserWebAuthnSupported,
  listUserPasskeys,
  registerPasskey,
  renameUserPasskey,
  type PasskeySummary,
} from '@/modules/core/services/auth-service';
import { Button } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { Field, Input } from '@/shared/ui/Input';
import { useToast } from '@/shared/ui/Toast';

export function PasskeysCard() {
  const { toast } = useToast();
  const [supported, setSupported] = useState(false);
  const [items, setItems] = useState<PasskeySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [registering, setRegistering] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const raf = window.requestAnimationFrame(() => {
      if (active) setSupported(isBrowserWebAuthnSupported());
    });
    void listUserPasskeys().then((res) => {
      if (!active) return;
      setItems(res.passkeys);
      setError(res.errorMessage);
      setLoading(false);
    });
    return () => {
      active = false;
      window.cancelAnimationFrame(raf);
    };
  }, []);

  const refreshList = async () => {
    const res = await listUserPasskeys();
    setItems(res.passkeys);
    setError(res.errorMessage);
  };

  const handleRegister = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const label = newName.trim() || 'Este dispositivo';
    setRegistering(true);
    const res = await registerPasskey(label);
    setRegistering(false);

    if (!res.ok) {
      toast(res.errorMessage ?? 'No se pudo registrar la passkey.', 'danger');
      return;
    }

    setNewName('');
    toast('Passkey registrada', 'success');
    await refreshList();
  };

  const handleRename = async (id: string) => {
    setBusyId(id);
    const res = await renameUserPasskey(id, editingName);
    setBusyId(null);
    if (!res.ok) {
      toast(res.errorMessage ?? 'No se pudo renombrar.', 'danger');
      return;
    }
    setEditingId(null);
    setEditingName('');
    toast('Passkey actualizada', 'success');
    await refreshList();
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    const res = await deleteUserPasskey(id);
    setBusyId(null);
    if (!res.ok) {
      toast(res.errorMessage ?? 'No se pudo eliminar.', 'danger');
      return;
    }
    setConfirmDeleteId(null);
    toast('Passkey revocada', 'success');
    await refreshList();
  };

  return (
    <Card id="passkeys">
      <CardHeader
        title="Passkeys (WebAuthn)"
        description="Inicia sesión con huella, rostro o PIN en Android Chrome y Windows Hello. Tu correo y contraseña siguen activos como respaldo."
      />

      {!supported ? (
        <p className="text-[13px] text-text-muted mb-3">
          Este navegador no soporta WebAuthn/Passkeys. Puedes administrar las ya registradas desde aquí.
        </p>
      ) : (
        <form onSubmit={handleRegister} className="flex flex-col sm:flex-row sm:items-end gap-2.5 mb-4">
          <Field id="passkey-name" label="Nombre del dispositivo" className="flex-1">
            <Input
              id="passkey-name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ej. Android Chrome, Windows Hello"
              maxLength={64}
            />
          </Field>
          <Button
            type="submit"
            variant="accent"
            tone="deep_work"
            size="sm"
            loading={registering}
            icon={<Plus className="size-3.5" strokeWidth={2} />}
            className="h-10 shrink-0"
          >
            Agregar passkey
          </Button>
        </form>
      )}

      {loading ? (
        <p className="text-[13px] text-text-muted py-2">Cargando passkeys…</p>
      ) : error ? (
        <p className="text-[13px] text-status-warning py-2">{error}</p>
      ) : items.length === 0 ? (
        <p className="text-[13px] text-text-muted py-2">
          Aún no registraste ninguna passkey en tu cuenta.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {items.map((pk) => {
            const isEditing = editingId === pk.id;
            const isConfirmingDelete = confirmDeleteId === pk.id;
            const createdLabel = pk.createdAt
              ? new Date(pk.createdAt).toLocaleDateString('es-BO')
              : '—';

            return (
              <div
                key={pk.id}
                className="rounded-sm border border-border-subtle bg-subtle px-3 py-2.5 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <KeyRound
                      className="size-4 shrink-0"
                      style={{ color: 'var(--cat-deep_work-icon)' }}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-text-primary truncate">{pk.name}</p>
                      <p className="text-[11px] font-mono text-text-muted">
                        {pk.deviceType === 'multiDevice' ? 'Sincronizada' : 'Dispositivo único'} ·{' '}
                        {createdLabel}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditingId(isEditing ? null : pk.id);
                        setEditingName(pk.name);
                        setConfirmDeleteId(null);
                      }}
                      icon={<Pencil className="size-3.5" />}
                    >
                      Renombrar
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setConfirmDeleteId(isConfirmingDelete ? null : pk.id);
                        setEditingId(null);
                      }}
                      icon={<Trash2 className="size-3.5 text-status-danger" />}
                    >
                      Revocar
                    </Button>
                  </div>
                </div>

                {isEditing ? (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border-subtle">
                    <Input
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      maxLength={64}
                      className="flex-1 min-w-[180px]"
                      aria-label="Nuevo nombre de passkey"
                    />
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      loading={busyId === pk.id}
                      onClick={() => void handleRename(pk.id)}
                    >
                      Guardar
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditingId(null)}
                    >
                      Cancelar
                    </Button>
                  </div>
                ) : null}

                {isConfirmingDelete ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle">
                    <span className="text-[12px] text-status-danger">
                      ¿Eliminar esta passkey? No podrás usarla para iniciar sesión.
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        loading={busyId === pk.id}
                        onClick={() => void handleDelete(pk.id)}
                      >
                        Confirmar
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
