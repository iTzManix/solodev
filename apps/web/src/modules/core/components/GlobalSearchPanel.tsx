'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  BookText,
  CheckSquare,
  Search,
  Utensils,
  Wallet,
} from 'lucide-react';
import {
  GLOBAL_SEARCH_LABELS,
  searchWorkspace,
  type GlobalSearchItem,
  type GlobalSearchKind,
} from '@/modules/core/services/search-service';
import { Input } from '@/shared/ui/Input';

const KIND_ICONS: Record<GlobalSearchKind, typeof Search> = {
  task: CheckSquare,
  book: BookOpen,
  book_note: BookText,
  journal: BookText,
  food: Utensils,
  transaction: Wallet,
};

export function GlobalSearchPanel({ onSelect }: { onSelect: () => void }) {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<GlobalSearchItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      void searchWorkspace(trimmed).then((res) => {
        if (cancelled) return;
        setItems(res);
        setLoading(false);
      });
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const showResults = query.trim().length >= 2;

  return (
    <div className="mb-4 pb-4 border-b border-border-subtle flex flex-col gap-2">
      <div className="relative">
        <Search
          className="size-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <Input
          value={query}
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            if (next.trim().length < 2) {
              setItems([]);
              setLoading(false);
            }
          }}
          placeholder="Buscar tareas, libros, diario, alimentos o gastos…"
          className="pl-9"
          aria-label="Búsqueda global"
        />
      </div>

      {showResults ? (
        loading ? (
          <p className="text-[12px] text-text-muted px-1">Buscando…</p>
        ) : items.length === 0 ? (
          <p className="text-[12px] text-text-muted px-1">Sin coincidencias para &ldquo;{query.trim()}&rdquo;.</p>
        ) : (
          <div className="flex flex-col gap-1 max-h-[220px] overflow-y-auto pr-0.5">
            {items.map((item) => {
              const Icon = KIND_ICONS[item.kind];
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={onSelect}
                  className="flex items-center justify-between gap-2.5 rounded-sm border border-border-subtle bg-subtle px-2.5 py-2 hover:bg-surface-2 transition-colors"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon
                      className="size-3.5 shrink-0"
                      style={{ color: `var(${item.colorVar})` }}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span className="min-w-0">
                      <span className="block text-[13px] font-medium text-text-primary truncate">
                        {item.title}
                      </span>
                      <span className="block text-[11px] text-text-muted truncate">
                        {GLOBAL_SEARCH_LABELS[item.kind]}
                        {item.subtitle ? ` · ${item.subtitle}` : ''}
                      </span>
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        )
      ) : null}
    </div>
  );
}
