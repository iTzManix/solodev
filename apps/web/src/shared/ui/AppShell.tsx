'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  BookText,
  Brain,
  CalendarDays,
  Camera,
  CheckSquare,
  Dumbbell,
  FileSpreadsheet,
  Flame,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  ShoppingBag,
  Sparkles,
  Sun,
  Utensils,
  Wallet,
} from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { isEditableTarget, resolveGoShortcut } from '@/shared/lib/shortcuts';
import { IconButton, Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';
import { ThemeToggle } from '@/shared/ui/ThemeToggle';
import { UserSessionProvider } from '@/shared/ui/UserSessionContext';
import { GlobalSearchPanel } from '@/modules/core/components/GlobalSearchPanel';
import { ActiveTimersWatcher } from '@/modules/mind/components/ActiveTimersWatcher';
import { ActiveScheduleWatcher } from '@/modules/notifications/components/ActiveScheduleWatcher';
import { QuickCapturePanel } from '@/modules/ai';

type NavItem = {
  href: string;
  label: string;
  icon: typeof Sun;
  colorVar: string;
  phase?: string;
};

const NAV_ITEMS: NavItem[] = [
  { href: '/hoy', label: 'Hoy', icon: Sun, colorVar: '--cat-routine-icon' },
  { href: '/resumen', label: 'Resumen', icon: BarChart3, colorVar: '--cat-deep_work-icon' },
  { href: '/planner', label: 'Planner', icon: CalendarDays, colorVar: '--cat-deep_work-icon' },
  { href: '/ejercicio', label: 'Ejercicio', icon: Dumbbell, colorVar: '--cat-fitness-icon' },
  { href: '/nutricion', label: 'Nutrición', icon: Utensils, colorVar: '--cat-nutrition-icon' },
  { href: '/mente', label: 'Mente', icon: BookOpen, colorVar: '--cat-study-icon' },
  { href: '/dinero', label: 'Dinero', icon: Wallet, colorVar: '--cat-money-icon' },
  { href: '/compras', label: 'Compras', icon: ShoppingBag, colorVar: '--cat-leisure-icon' },
  { href: '/ajustes', label: 'Ajustes', icon: Settings, colorVar: '--cat-zinc-icon' },
];

const BODY_HREFS = ['/ejercicio', '/nutricion'];
const MORE_HREFS = ['/resumen', '/mente', '/dinero', '/compras', '/ajustes'];

export function AppShell({
  userEmail,
  userName = null,
  children,
}: {
  userEmail: string | null;
  userName?: string | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [bodySheetOpen, setBodySheetOpen] = useState(false);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const pendingGoRef = useRef<number | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setQuickOpen((prev) => !prev);
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey || isEditableTarget(event.target)) {
        return;
      }
      const key = event.key.toLowerCase();
      const now = Date.now();

      if (pendingGoRef.current !== null && now - pendingGoRef.current < 1200) {
        const dest = resolveGoShortcut(key);
        pendingGoRef.current = null;
        if (dest) {
          event.preventDefault();
          router.push(dest);
        }
        return;
      }

      if (key === 'g') {
        pendingGoRef.current = now;
        return;
      }

      if (key === 'n') {
        event.preventDefault();
        setQuickOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [router]);

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const activeNav = NAV_ITEMS.find((item) => isActive(item.href));

  return (
    <UserSessionProvider userEmail={userEmail} userName={userName}>
      <div className="min-h-dvh flex bg-canvas text-text-primary">
      {/* Sidebar PC (estilo Notion colapsable) */}
      <aside
        aria-label="Navegación principal"
        className={cn(
          'hidden md:flex md:flex-col shrink-0 border-r border-border-subtle bg-subtle sticky top-0 h-dvh transition-[width] duration-[var(--duration-base)] ease-[var(--ease-standard)]',
          collapsed ? 'w-[64px]' : 'w-[240px]',
        )}
      >
        <div className="flex items-center justify-between gap-2 h-14 px-3 border-b border-border-subtle">
          <Link
            href="/hoy"
            className="flex items-center gap-2.5 min-w-0 font-semibold text-[15px] tracking-tight text-text-primary"
          >
            <span
              className="size-6 rounded-xs border border-border-default bg-surface-1 flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <span className="grid grid-cols-2 gap-[2px]">
                <span className="size-1.5 rounded-[1px] bg-text-primary" />
                <span className="size-1.5 rounded-[1px] border border-text-secondary" />
                <span className="size-1.5 rounded-[1px] border border-text-secondary" />
                <span className="size-1.5 rounded-full bg-status-success" />
              </span>
            </span>
            {!collapsed ? <span className="truncate">solodev</span> : null}
          </Link>
          <IconButton
            label={collapsed ? 'Expandir barra lateral' : 'Colapsar barra lateral'}
            onClick={() => setCollapsed((v) => !v)}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" strokeWidth={1.75} />
            ) : (
              <PanelLeftClose className="size-4" strokeWidth={1.75} />
            )}
          </IconButton>
        </div>

        <nav className="flex-1 overflow-y-auto p-2 flex flex-col gap-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={cn(
                  'flex items-center gap-2.5 rounded-sm px-2.5 py-2 text-[13px] font-medium transition-colors duration-[var(--duration-fast)]',
                  active
                    ? 'bg-surface-3 text-text-primary'
                    : 'text-text-secondary hover:bg-surface-2 hover:text-text-primary',
                  collapsed && 'justify-center px-0',
                )}
              >
                <Icon
                  className="size-4 shrink-0"
                  strokeWidth={1.75}
                  style={{ color: `var(${item.colorVar})` }}
                  aria-hidden="true"
                />
                {!collapsed ? (
                  <>
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.phase ? (
                      <span className="text-[11px] font-mono text-text-muted">{item.phase}</span>
                    ) : null}
                  </>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-border-subtle p-2 flex flex-col gap-2">
          <ActiveScheduleWatcher collapsed={collapsed} />
          <ActiveTimersWatcher collapsed={collapsed} />
          <Button
            variant="primary"
            size="sm"
            onClick={() => setQuickOpen(true)}
            icon={<Plus className="size-3.5" strokeWidth={2} />}
            className="w-full"
          >
            {!collapsed ? (
              <span className="flex w-full items-center justify-between gap-2">
                <span>Registrar</span>
                <kbd className="text-[10px] font-mono opacity-75">Ctrl+K</kbd>
              </span>
            ) : null}
          </Button>
          <div
            className={cn(
              'flex items-center gap-2 px-1',
              collapsed ? 'justify-center' : 'justify-between',
            )}
          >
            {!collapsed ? (
              <span className="text-[12px] text-text-muted truncate" title={userEmail ?? ''}>
                {userEmail ?? 'Sesión activa'}
              </span>
            ) : null}
            <ThemeToggle />
          </div>
        </div>
      </aside>

      {/* Contenido principal + header móvil */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="md:hidden sticky top-0 z-[var(--z-sticky)] h-14 flex items-center justify-between gap-2 px-4 border-b border-border-subtle bg-subtle">
          <div className="flex items-center gap-2.5 min-w-0">
            {activeNav ? (
              <span
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-sm border"
                style={{
                  color: `var(${activeNav.colorVar})`,
                  backgroundColor: `color-mix(in oklab, var(${activeNav.colorVar}) 14%, var(--surface-1))`,
                  borderColor: `color-mix(in oklab, var(${activeNav.colorVar}) 36%, transparent)`,
                }}
                aria-hidden="true"
              >
                <activeNav.icon className="size-4" strokeWidth={1.75} />
              </span>
            ) : null}
            <span className="text-[16px] font-semibold tracking-tight text-text-primary truncate">
              {activeNav?.label ?? 'solodev'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <ActiveScheduleWatcher compact />
            <ActiveTimersWatcher compact />
            <ThemeToggle />
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1160px] mx-auto px-4 md:px-8 py-5 md:py-7 pb-24 md:pb-8">
          {children}
        </main>
      </div>

      {/* Navegación inferior fija Android (< 768px): Hoy · Planner · [+] · Cuerpo · Más */}
      <nav
        aria-label="Navegación móvil"
        className="md:hidden fixed bottom-0 inset-x-0 z-[var(--z-nav)] border-t border-border-subtle bg-subtle safe-area-bottom"
      >
        <div className="grid grid-cols-5 items-center h-15 px-1">
          <Link
            href="/hoy"
            className={cn(
              'flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-sm text-[11px] font-medium',
              isActive('/hoy') ? 'text-text-primary' : 'text-text-muted',
            )}
          >
            <Sun
              className="size-5"
              strokeWidth={1.75}
              style={isActive('/hoy') ? { color: 'var(--cat-routine-icon)' } : undefined}
            />
            <span>Hoy</span>
          </Link>

          <Link
            href="/planner"
            className={cn(
              'flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-sm text-[11px] font-medium',
              isActive('/planner') ? 'text-text-primary' : 'text-text-muted',
            )}
          >
            <CalendarDays
              className="size-5"
              strokeWidth={1.75}
              style={isActive('/planner') ? { color: 'var(--cat-deep_work-icon)' } : undefined}
            />
            <span>Planner</span>
          </Link>

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => setQuickOpen(true)}
              aria-label="Registro rápido"
              className="inline-flex items-center justify-center size-11 rounded-md bg-action-primary-bg text-action-primary-fg hover:bg-action-primary-hover cursor-pointer"
            >
              <Plus className="size-5" strokeWidth={2} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setBodySheetOpen(true)}
            className={cn(
              'flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-sm text-[11px] font-medium cursor-pointer',
              isActive('/ejercicio') || isActive('/nutricion')
                ? 'text-text-primary'
                : 'text-text-muted',
            )}
          >
            <Activity
              className="size-5"
              strokeWidth={1.75}
              style={
                isActive('/ejercicio') || isActive('/nutricion')
                  ? { color: 'var(--cat-fitness-icon)' }
                  : undefined
              }
            />
            <span>Cuerpo</span>
          </button>

          <button
            type="button"
            onClick={() => setMoreSheetOpen(true)}
            className={cn(
              'flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-sm text-[11px] font-medium cursor-pointer',
              MORE_HREFS.some((href) => isActive(href))
                ? 'text-text-primary'
                : 'text-text-muted',
            )}
          >
            <MoreHorizontal className="size-5" strokeWidth={1.75} />
            <span>Más</span>
          </button>
        </div>
      </nav>

      {/* Sheet rápido [+] */}
      <Sheet
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        title="Buscar y registrar"
        description="Busca en todo solodev, dicta/escribe con IA o usa atajos (N, G+H/R/P/D)"
      >
        <GlobalSearchPanel onSelect={() => setQuickOpen(false)} />
        <QuickCapturePanel onSaved={() => setQuickOpen(false)} />

        <div className="flex flex-col gap-5">
          {/* Atajos inteligentes / captura por imagen o IA */}
          <section className="flex flex-col gap-2">
            <h3 className="text-[12px] font-semibold text-text-secondary">Atajos e IA</h3>
            <div className="grid grid-cols-2 gap-2">
              {[
                {
                  href: '/nutricion?new=photo',
                  label: 'Foto plato IA',
                  icon: Camera,
                  colorVar: '--cat-nutrition-icon',
                },
                {
                  href: '/ejercicio?new=screenshot',
                  label: 'Captura gym',
                  icon: Activity,
                  colorVar: '--cat-fitness-icon',
                },
                {
                  href: '/dinero?new=cooldown',
                  label: 'Regla 48 h',
                  icon: Sparkles,
                  colorVar: '--cat-money-icon',
                },
                {
                  href: '/hoy?checkin=1',
                  label: 'Check-in 20:45',
                  icon: Sparkles,
                  colorVar: '--cat-routine-icon',
                },
                {
                  href: '/planner?tab=horario&import=1',
                  label: 'Importar horario',
                  icon: FileSpreadsheet,
                  colorVar: '--cat-deep_work-icon',
                },
              ].map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.href}
                    href={action.href}
                    onClick={() => setQuickOpen(false)}
                    className="btn-accent flex items-center gap-2 rounded-sm border px-3 min-h-[46px] text-[13px] font-medium transition-colors"
                    style={
                      { '--btn-tone': `var(${action.colorVar})` } as React.CSSProperties
                    }
                  >
                    <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span className="truncate">{action.label}</span>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* Registro diario */}
          <section className="flex flex-col gap-2">
            <h3 className="text-[12px] font-semibold text-text-secondary">Registro diario</h3>
            <div className="flex flex-col gap-1.5">
              {[
                {
                  href: '/dinero?new=expense',
                  label: 'Gasto rápido (BOB)',
                  icon: Wallet,
                  colorVar: '--cat-money-icon',
                },
                {
                  href: '/dinero?new=income',
                  label: 'Registrar ingreso',
                  icon: Wallet,
                  colorVar: '--cat-money-icon',
                },
                {
                  href: '/dinero?new=transfer',
                  label: 'Transferencia entre cuentas',
                  icon: Wallet,
                  colorVar: '--cat-money-icon',
                },
                {
                  href: '/nutricion?new=quick',
                  label: 'Registrar comida (1 toque)',
                  icon: Utensils,
                  colorVar: '--cat-nutrition-icon',
                },
                {
                  href: '/ejercicio?new=manual',
                  label: 'Registrar ejercicio',
                  icon: Dumbbell,
                  colorVar: '--cat-fitness-icon',
                },
                {
                  href: '/compras',
                  label: 'Añadir a compras',
                  icon: ShoppingBag,
                  colorVar: '--cat-leisure-icon',
                },
              ].map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.href}
                    href={action.href}
                    onClick={() => setQuickOpen(false)}
                    className="flex items-center gap-2.5 rounded-sm border border-border-default bg-control-bg px-3 min-h-[44px] text-[13.5px] font-medium text-text-primary hover:bg-surface-2 hover:border-border-strong transition-colors"
                  >
                    <span
                      className="inline-flex size-7 shrink-0 items-center justify-center rounded-xs border"
                      style={{
                        color: `var(${action.colorVar})`,
                        backgroundColor: `color-mix(in oklab, var(${action.colorVar}) 14%, var(--surface-1))`,
                        borderColor: `color-mix(in oklab, var(${action.colorVar}) 34%, transparent)`,
                      }}
                      aria-hidden="true"
                    >
                      <Icon className="size-3.5" strokeWidth={1.75} />
                    </span>
                    <span className="truncate">{action.label}</span>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* Planificación y mente */}
          <section className="flex flex-col gap-2">
            <h3 className="text-[12px] font-semibold text-text-secondary">Planificación y mente</h3>
            <div className="flex flex-col gap-1.5">
              {[
                {
                  href: '/planner?tab=horario&new=block',
                  label: 'Nuevo bloque horario',
                  icon: CalendarDays,
                  colorVar: '--cat-deep_work-icon',
                },
                {
                  href: '/planner?tab=kanban&new=task',
                  label: 'Nueva tarea Kanban',
                  icon: CheckSquare,
                  colorVar: '--cat-study-icon',
                },
                {
                  href: '/planner?tab=habitos&new=habit',
                  label: 'Nuevo hábito',
                  icon: Flame,
                  colorVar: '--cat-fitness-icon',
                },
                {
                  href: '/planner?tab=recordatorios&new=reminder',
                  label: 'Nuevo recordatorio',
                  icon: Bell,
                  colorVar: '--cat-routine-icon',
                },
                {
                  href: '/mente?tab=libros&new=reading',
                  label: 'Sesión de lectura',
                  icon: BookOpen,
                  colorVar: '--cat-study-icon',
                },
                {
                  href: '/mente?tab=diario&new=journal',
                  label: 'Entrada de diario',
                  icon: BookText,
                  colorVar: '--cat-study-icon',
                },
                {
                  href: '/mente?tab=meditacion&new=meditation',
                  label: 'Sesión de meditación',
                  icon: Brain,
                  colorVar: '--cat-routine-icon',
                },
              ].map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.href}
                    href={action.href}
                    onClick={() => setQuickOpen(false)}
                    className="flex items-center gap-2.5 rounded-sm border border-border-default bg-control-bg px-3 min-h-[44px] text-[13.5px] font-medium text-text-primary hover:bg-surface-2 hover:border-border-strong transition-colors"
                  >
                    <span
                      className="inline-flex size-7 shrink-0 items-center justify-center rounded-xs border"
                      style={{
                        color: `var(${action.colorVar})`,
                        backgroundColor: `color-mix(in oklab, var(${action.colorVar}) 14%, var(--surface-1))`,
                        borderColor: `color-mix(in oklab, var(${action.colorVar}) 34%, transparent)`,
                      }}
                      aria-hidden="true"
                    >
                      <Icon className="size-3.5" strokeWidth={1.75} />
                    </span>
                    <span className="truncate">{action.label}</span>
                  </Link>
                );
              })}
            </div>
          </section>
        </div>
      </Sheet>

      {/* Sheet Cuerpo (Android) */}
      <Sheet open={bodySheetOpen} onClose={() => setBodySheetOpen(false)} title="Cuerpo">
        <div className="flex flex-col gap-2">
          {NAV_ITEMS.filter((item) => BODY_HREFS.includes(item.href)).map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setBodySheetOpen(false)}
                className="flex items-center justify-between rounded-sm border border-border-default bg-surface-2 px-3.5 py-3 text-[14px]"
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className="size-4"
                    strokeWidth={1.75}
                    style={{ color: `var(${item.colorVar})` }}
                  />
                  <span>{item.label}</span>
                </span>
                {item.phase ? (
                  <span className="text-[12px] font-mono text-text-muted">{item.phase}</span>
                ) : null}
              </Link>
            );
          })}
        </div>
      </Sheet>

      {/* Sheet Más (Android) */}
      <Sheet open={moreSheetOpen} onClose={() => setMoreSheetOpen(false)} title="Más">
        <div className="flex flex-col gap-2">
          {MORE_HREFS.map((href) => NAV_ITEMS.find((item) => item.href === href))
            .filter((item): item is NavItem => Boolean(item))
            .map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMoreSheetOpen(false)}
                  className="flex items-center justify-between rounded-sm border border-border-default bg-surface-2 px-3.5 py-3 text-[14px]"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className="size-4"
                      strokeWidth={1.75}
                      style={{ color: `var(${item.colorVar})` }}
                    />
                    <span>{item.label}</span>
                  </span>
                  {item.phase ? (
                    <span className="text-[12px] font-mono text-text-muted">{item.phase}</span>
                  ) : null}
                </Link>
              );
            })}
        </div>
      </Sheet>
      </div>
    </UserSessionProvider>
  );
}
