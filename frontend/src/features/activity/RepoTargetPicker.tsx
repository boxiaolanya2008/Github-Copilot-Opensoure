import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { wsInvoke } from '@/protocol/client';

export interface RepoTarget {
  owner: string;
  repo: string;
}

export interface RepoTargetPickerProps {
  owner?: string;
  repo?: string;
  onChange: (target: RepoTarget | null) => void;
  allowAll?: boolean;
  allLabel?: string;
  className?: string;
}

const SEGMENT_PATTERN = /^[A-Za-z0-9._-]+$/;

export function parseRepoInput(raw: string): RepoTarget | null {
  const segments = raw
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .split('/')
    .filter(Boolean);
  if (segments.length !== 2) return null;
  const [owner, rawRepo] = segments;
  const repo = rawRepo.replace(/\.git$/i, '');
  if (!owner || !repo || !SEGMENT_PATTERN.test(owner) || !SEGMENT_PATTERN.test(repo)) return null;
  return { owner, repo };
}

function parseRepositories(raw: unknown): string[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object'
      ? ((raw as Record<string, unknown>).repositories ?? (raw as Record<string, unknown>).items ?? (raw as Record<string, unknown>).repos)
      : null;
  if (!Array.isArray(list)) return [];
  const names: string[] = [];
  for (const entry of list) {
    if (typeof entry === 'string' && entry.includes('/')) {
      names.push(entry);
      continue;
    }
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const fullName =
      typeof record.fullName === 'string'
        ? record.fullName
        : typeof record.full_name === 'string'
          ? record.full_name
          : typeof record.owner === 'string' && typeof record.name === 'string'
            ? `${record.owner}/${record.name}`
            : '';
    if (fullName.includes('/')) names.push(fullName);
  }
  return Array.from(new Set(names)).slice(0, 200);
}

export function RepoTargetPicker({ owner, repo, onChange, allowAll = false, allLabel = 'All repositories', className }: RepoTargetPickerProps) {
  const inputId = useId();
  const current = owner && repo ? `${owner}/${repo}` : '';
  const [draft, setDraft] = useState(current);
  const [error, setError] = useState<string | null>(null);
  const [repositories, setRepositories] = useState<string[]>([]);

  useEffect(() => {
    setDraft(current);
    setError(null);
  }, [current]);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    wsInvoke<unknown>('list_repositories', { per_page: 100 }, { signal: controller.signal, timeoutMs: 10000, queueIfDisconnected: false })
      .then((response) => {
        if (!cancelled) setRepositories(parseRepositories(response));
      })
      .catch(() => {
        if (!cancelled) setRepositories([]);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  const options = useMemo(() => {
    const names = [...repositories];
    if (current && !names.some((name) => name.toLowerCase() === current.toLowerCase())) names.unshift(current);
    return names;
  }, [repositories, current]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) {
      if (allowAll) {
        setError(null);
        onChange(null);
      } else {
        setError('Enter a repository as owner/repo.');
      }
      return;
    }
    const parsed = parseRepoInput(trimmed);
    if (!parsed) {
      setError('Enter a repository as owner/repo.');
      return;
    }
    setError(null);
    onChange(parsed);
  };

  const handleSelect = (value: string) => {
    if (!value) {
      if (allowAll) {
        setDraft('');
        setError(null);
        onChange(null);
      }
      return;
    }
    const parsed = parseRepoInput(value);
    if (!parsed) return;
    setDraft(value);
    setError(null);
    onChange(parsed);
  };

  return (
    <form
      onSubmit={handleSubmit}
      data-repo-target-picker=""
      aria-label="Repository scope"
      className={`flex min-w-0 flex-wrap items-center gap-2 ${className ?? ''}`}
    >
      <label htmlFor={inputId} className="shrink-0 text-body-small font-medium text-muted">
        Repository
      </label>
      <input
        id={inputId}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          if (error) setError(null);
        }}
        placeholder="owner/repo"
        spellCheck={false}
        autoComplete="off"
        className="h-7 w-52 min-w-0 rounded-medium border border-control-rest bg-default px-2 text-body-small text-default placeholder:text-control-placeholder focus:outline-borderColor-accent-emphasis focus:outline-2 focus:-outline-offset-1"
      />
      <button
        type="submit"
        className="inline-flex h-7 shrink-0 items-center rounded-medium border border-default bg-default px-2.5 text-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
      >
        Apply
      </button>
      {options.length > 0 ? (
        <select
          aria-label="Choose a repository"
          value={current}
          onChange={(event) => handleSelect(event.target.value)}
          className="h-7 max-w-64 min-w-0 rounded-medium border border-default bg-default px-2 text-body-small text-default focus:outline-borderColor-accent-emphasis focus:outline-2 focus:-outline-offset-1"
        >
          <option value="">{allowAll ? allLabel : 'Choose a repository…'}</option>
          {options.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      ) : null}
      {allowAll && current ? (
        <button
          type="button"
          onClick={() => {
            setDraft('');
            setError(null);
            onChange(null);
          }}
          className="inline-flex h-7 shrink-0 items-center rounded-medium border border-transparent bg-transparent px-2 text-body-small text-muted hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
        >
          {allLabel}
        </button>
      ) : null}
      {error ? (
        <span role="alert" className="text-caption text-danger">
          {error}
        </span>
      ) : null}
    </form>
  );
}

export default RepoTargetPicker;
