import { Link } from 'react-router-dom';

interface PulseRepositoryHeaderProps {
  owner: string;
  repo: string;
}

type NavItem = 'code' | 'issues' | 'pull-requests' | 'pulse';

function NavIcon({ item }: { item: NavItem }) {
  const common = {
    width: 16,
    height: 16,
    viewBox: '0 0 16 16',
    fill: 'none' as const,
    stroke: 'currentColor' as const,
    strokeWidth: 1.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    className: 'shrink-0',
  };
  if (item === 'code') {
    return (
      <svg {...common}>
        <path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5M9.2 3.2L6.8 12.8" />
      </svg>
    );
  }
  if (item === 'issues') {
    return (
      <svg {...common}>
        <circle cx="8" cy="8" r="6" />
        <circle cx="8" cy="8" r="1" fill="currentColor" />
      </svg>
    );
  }
  if (item === 'pull-requests') {
    return (
      <svg {...common}>
        <circle cx="4" cy="4" r="1.5" />
        <circle cx="4" cy="12" r="1.5" />
        <circle cx="12" cy="12" r="1.5" />
        <path d="M4 5.5v5M6.5 4H9a3 3 0 0 1 3 3v3.5" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M1.5 9h2.6l1.6-4 2.2 7 1.9-5 1.2 2h3.5" />
    </svg>
  );
}

const REPO_BASE = (owner: string, repo: string) => `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

export function PulseRepositoryHeader({ owner, repo }: PulseRepositoryHeaderProps) {
  const base = REPO_BASE(owner, repo);
  const items: Array<{ item: NavItem; label: string; to: string; current?: boolean }> = [
    { item: 'code', label: 'Code', to: base },
    { item: 'issues', label: 'Issues', to: `${base}/issues` },
    { item: 'pull-requests', label: 'Pull requests', to: `${base}/pulls` },
    { item: 'pulse', label: 'Pulse', to: `${base}/pulse`, current: true },
  ];
  return (
    <header
      className="flex h-auto min-h-11 shrink-0 flex-wrap items-center gap-x-2 gap-y-0 border-b border-muted pr-[var(--view-header-trailing-inset,12px)] pl-[var(--content-leading-inset)] pb-0"
      data-content-leading-inset=""
      data-header-tone=""
      aria-label={`${repo} repository navigation`}
    >
      <div className="group/repository-title flex h-11 min-w-0 flex-1 basis-0 items-center gap-0.5 pl-0.5">
        <span className="block min-w-0 truncate py-0.5 pr-1.5 pl-[2px] text-muted" data-tauri-drag-region="false">
          {owner}
        </span>
        <span className="text-muted" aria-hidden="true">
          /
        </span>
        <span className="block min-w-0 truncate py-0.5 pr-1.5 font-semibold text-default" data-tauri-drag-region="false">
          {repo}
        </span>
      </div>
      <nav aria-label={`${repo} repository navigation`} className="flex shrink-0 grow items-center gap-1">
        {items.map((entry) => (
          <Link
            key={entry.item}
            to={entry.to}
            aria-current={entry.current ? 'page' : undefined}
            data-tauri-drag-region="false"
            className={`flex shrink-0 cursor-default items-center gap-1.5 rounded-medium px-2 py-1 text-body-ui no-underline outline-none transition-colors hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default ${
              entry.current ? 'bg-control-transparent-selected text-default' : 'text-muted'
            }`}
          >
            <NavIcon item={entry.item} />
            <span className="truncate">{entry.label}</span>
          </Link>
        ))}
      </nav>
    </header>
  );
}
