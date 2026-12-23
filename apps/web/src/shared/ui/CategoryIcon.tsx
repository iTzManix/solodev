import {
  BookOpen,
  Code2,
  Dumbbell,
  Heart,
  Moon,
  Sparkles,
  Sun,
  Tag,
  Terminal,
  Utensils,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/shared/lib/cn';

export type CategoryVisualKey =
  | 'deep_work'
  | 'fitness'
  | 'nutrition'
  | 'study'
  | 'routine'
  | 'money'
  | 'leisure'
  | 'sleep'
  | 'zinc';

const ICON_MAP: Record<string, LucideIcon> = {
  Terminal,
  Code2,
  Dumbbell,
  Utensils,
  BookOpen,
  Sun,
  Sparkles,
  Wallet,
  Heart,
  Moon,
};

const SLUG_TO_VISUAL: Record<string, CategoryVisualKey> = {
  deep_work: 'deep_work',
  fitness: 'fitness',
  nutrition: 'nutrition',
  study: 'study',
  routine: 'routine',
  money: 'money',
  leisure: 'leisure',
  sleep: 'sleep',
};

const COLOR_TOKEN_TO_VISUAL: Record<string, CategoryVisualKey> = {
  blue: 'deep_work',
  emerald: 'fitness',
  amber: 'nutrition',
  violet: 'study',
  cyan: 'routine',
  green: 'money',
  rose: 'leisure',
  indigo: 'sleep',
  zinc: 'zinc',
};

function resolveVisualKey(slug?: string, colorToken?: string): CategoryVisualKey {
  if (slug && slug in SLUG_TO_VISUAL) {
    return SLUG_TO_VISUAL[slug] ?? 'zinc';
  }
  if (colorToken && colorToken in COLOR_TOKEN_TO_VISUAL) {
    return COLOR_TOKEN_TO_VISUAL[colorToken] ?? 'zinc';
  }
  return 'zinc';
}

export function CategoryIcon({
  icon,
  slug,
  colorToken,
  size = 'md',
  className,
}: {
  icon: string;
  slug?: string;
  colorToken?: string;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const Icon = ICON_MAP[icon] ?? Tag;
  const visual = resolveVisualKey(slug, colorToken);
  const boxSize = size === 'sm' ? 'size-6 rounded-xs' : 'size-8 rounded-sm';
  const iconSize = size === 'sm' ? 'size-3.5' : 'size-4';

  return (
    <span
      className={cn('inline-flex items-center justify-center shrink-0 border', boxSize, className)}
      style={{
        color: `var(--cat-${visual}-icon)`,
        backgroundColor: `var(--cat-${visual}-bg)`,
        borderColor: `var(--cat-${visual}-border)`,
      }}
      aria-hidden="true"
    >
      <Icon className={iconSize} strokeWidth={1.75} />
    </span>
  );
}

export function CategoryBadge({
  name,
  icon,
  slug,
  colorToken,
}: {
  name: string;
  icon: string;
  slug?: string;
  colorToken?: string;
}) {
  const Icon = ICON_MAP[icon] ?? Tag;
  const visual = resolveVisualKey(slug, colorToken);

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-sm border px-2 py-1 text-[12px] font-medium"
      style={{
        color: `var(--cat-${visual}-icon)`,
        backgroundColor: `var(--cat-${visual}-bg)`,
        borderColor: `var(--cat-${visual}-border)`,
      }}
    >
      <Icon className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span className="text-text-primary">{name}</span>
    </span>
  );
}
