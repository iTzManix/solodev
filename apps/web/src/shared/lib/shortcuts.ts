export const GO_SHORTCUT_ROUTES: Record<string, string> = {
  h: '/hoy',
  r: '/resumen',
  p: '/planner',
  e: '/ejercicio',
  u: '/nutricion',
  m: '/mente',
  d: '/dinero',
  c: '/compras',
  a: '/ajustes',
};

export const SHORTCUT_HINTS: Array<{ keys: string; label: string }> = [
  { keys: 'Ctrl+K', label: 'Buscar / IA' },
  { keys: 'N', label: 'Registro rápido' },
  { keys: 'G H', label: 'Hoy' },
  { keys: 'G R', label: 'Resumen' },
  { keys: 'G P', label: 'Planner' },
  { keys: 'G D', label: 'Dinero' },
];

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as {
    tagName?: string;
    isContentEditable?: boolean;
    getAttribute?: (name: string) => string | null;
  };
  const tag = (el.tagName ?? '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  if (typeof el.getAttribute === 'function' && el.getAttribute('role') === 'textbox') {
    return true;
  }
  return false;
}

export function resolveGoShortcut(key: string): string | null {
  const lower = key.trim().toLowerCase();
  return GO_SHORTCUT_ROUTES[lower] ?? null;
}
