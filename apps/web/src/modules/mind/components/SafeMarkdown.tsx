'use client';

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cn } from '@/shared/lib/cn';
import { sanitizeSafeUrl } from '@/shared/lib/security';

export function SafeMarkdown({
  content,
  className,
}: {
  content: string;
  className?: string;
}) {
  return (
    <div className={cn('text-[14px] leading-relaxed text-text-primary space-y-2.5 break-words', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        urlTransform={(url) => sanitizeSafeUrl(url) ?? ''}
        components={{
          h1: ({ children }) => (
            <h1 className="text-[19px] font-semibold tracking-tight text-text-primary pt-1">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-[16px] font-semibold tracking-tight text-text-primary pt-1.5 border-b border-border-subtle pb-1">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-[14px] font-semibold text-text-primary pt-1">{children}</h3>
          ),
          p: ({ children }) => <p className="text-[14px] leading-relaxed">{children}</p>,
          ul: ({ children }) => <ul className="list-disc pl-5 space-y-1">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal pl-5 space-y-1">{children}</ol>,
          li: ({ children }) => <li className="text-[14px] leading-relaxed">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote
              className="border-l-2 pl-3.5 py-0.5 text-text-secondary italic"
              style={{ borderColor: 'var(--cat-study-icon)' }}
            >
              {children}
            </blockquote>
          ),
          code: ({ children, className: codeClass }) => {
            const isBlock = Boolean(codeClass && codeClass.startsWith('language-'));
            if (isBlock) {
              return (
                <code className="font-mono text-[12px] text-text-primary whitespace-pre">
                  {children}
                </code>
              );
            }
            return (
              <code className="font-mono text-[12px] rounded-xs bg-surface-2 border border-border-subtle px-1.5 py-0.5 text-text-primary">
                {children}
              </code>
            );
          },
          pre: ({ children }) => (
            <pre className="rounded-sm bg-surface-2 border border-border-subtle p-3 overflow-x-auto">
              {children}
            </pre>
          ),
          a: ({ href, children }) => {
            const safe = sanitizeSafeUrl(href);
            if (!safe) {
              return <span className="text-text-secondary underline">{children}</span>;
            }
            return (
              <a
                href={safe}
                target="_blank"
                rel="noopener noreferrer"
                className="underline text-accent-focus hover:opacity-80"
              >
                {children}
              </a>
            );
          },
          hr: () => <hr className="border-border-subtle my-3" />,
          table: ({ children }) => (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] border-collapse border border-border-subtle">
                {children}
              </table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border border-border-subtle bg-surface-2 px-2.5 py-1.5 text-left font-medium">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border border-border-subtle px-2.5 py-1.5">{children}</td>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
