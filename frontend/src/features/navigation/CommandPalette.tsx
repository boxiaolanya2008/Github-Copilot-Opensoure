import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Session, SessionsListResult } from '@shared/domain/sessions';
import { invoke } from '@/lib/transport';
import { NAV_SECTIONS } from '@/router/nav';
import { hasCommandHandler, runCommand, useCommandRegistryVersion } from './commandRegistry';
import { formatCommandBindingDisplay } from './keybindingsStore';
import { chatPath, repositoryPath } from './paths';
import { loadRecentRepositories } from './recentRepositories';
import { SHORTCUT_COMMANDS } from './shortcutCommands';
import './navigation.css';

type PaletteGroupId = 'navigation' | 'commands' | 'sessions' | 'repositories';

interface PaletteEntry {
  id: string;
  group: PaletteGroupId;
  title: string;
  description?: string;
  keywords: string[];
  glyph?: string;
  shortcut?: string;
  run: () => void;
}

interface PaletteGroup {
  id: PaletteGroupId;
  title: string;
  entries: PaletteEntry[];
}

const GROUP_TITLES: Record<PaletteGroupId, string> = {
  navigation: 'Navigation',
  commands: 'Commands',
  sessions: 'Sessions',
  repositories: 'Repositories',
};

const GROUP_ORDER: PaletteGroupId[] = ['navigation', 'commands', 'sessions', 'repositories'];
const EMPTY_QUERY_LIMITS: Record<PaletteGroupId, number> = {
  navigation: 8,
  commands: 6,
  sessions: 6,
  repositories: 5,
};

export interface RepositorySuggestion {
  owner: string;
  repo: string;
}

export function fuzzyMatchScore(query: string, text: string): number | null {
  const needle = query.toLowerCase().trim();
  if (!needle) return 0;
  const haystack = text.toLowerCase();
  const directIndex = haystack.indexOf(needle);
  if (directIndex !== -1) return 100 + needle.length * 4 - Math.min(directIndex, 40);
  let score = 0;
  let haystackIndex = 0;
  let streak = 0;
  for (const char of needle) {
    if (char === ' ') {
      streak = 0;
      continue;
    }
    const found = haystack.indexOf(char, haystackIndex);
    if (found === -1) return null;
    streak = found === haystackIndex ? streak + 1 : 0;
    score += 1 + streak;
    haystackIndex = found + 1;
  }
  return score;
}

function matchesEntry(entry: PaletteEntry, query: string): number | null {
  const haystack = [entry.title, entry.description ?? '', entry.keywords.join(' ')].join(' ');
  return fuzzyMatchScore(query, haystack);
}

function normalizeRepositories(result: unknown): RepositorySuggestion[] {
  const list = Array.isArray(result)
    ? result
    : result && typeof result === 'object' && Array.isArray((result as { repositories?: unknown }).repositories)
      ? ((result as { repositories: unknown[] }).repositories)
      : [];
  const suggestions: RepositorySuggestion[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const githubOwner = typeof record.githubOwner === 'string' ? record.githubOwner : null;
    const githubRepo = typeof record.githubRepo === 'string' ? record.githubRepo : null;
    if (githubOwner && githubRepo) {
      suggestions.push({ owner: githubOwner, repo: githubRepo });
      continue;
    }
    const fullName = typeof record.fullName === 'string' ? record.fullName : typeof record.full_name === 'string' ? record.full_name : null;
    if (fullName && fullName.includes('/')) {
      const [owner, repo] = fullName.split('/');
      if (owner && repo) suggestions.push({ owner, repo });
      continue;
    }
    const owner = typeof record.owner === 'string' ? record.owner : typeof record.ownerLogin === 'string' ? record.ownerLogin : null;
    const repo = typeof record.name === 'string' ? record.name : typeof record.repo === 'string' ? record.repo : null;
    if (owner && repo) suggestions.push({ owner, repo });
  }
  return suggestions;
}

function dedupeRepositories(suggestions: RepositorySuggestion[]): RepositorySuggestion[] {
  const seen = new Set<string>();
  const result: RepositorySuggestion[] = [];
  for (const suggestion of suggestions) {
    const key = `${suggestion.owner}/${suggestion.repo}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(suggestion);
  }
  return result;
}

export interface CommandPaletteProps {
  onClose: () => void;
  initialQuery?: string;
}

export function CommandPalette({ onClose, initialQuery = '' }: CommandPaletteProps) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const [query, setQuery] = useState(initialQuery);
  const [activeIndex, setActiveIndex] = useState(0);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [repositories, setRepositories] = useState<RepositorySuggestion[]>(() =>
    loadRecentRepositories().map(({ owner, repo }) => ({ owner, repo })),
  );
  const registryVersion = useCommandRegistryVersion();

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    let cancelled = false;
    invoke<SessionsListResult>('sessions.list', { filter: {} })
      .then((result) => {
        if (!cancelled && result && Array.isArray(result.sessions)) setSessions(result.sessions);
      })
      .catch(() => undefined);
    invoke<unknown>('repositories.list')
      .then((result) => {
        if (cancelled) return;
        const remote = normalizeRepositories(result);
        if (remote.length > 0) {
          setRepositories((current) => dedupeRepositories([...current, ...remote]));
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const entries = useMemo<PaletteEntry[]>(() => {
    const navigationEntries: PaletteEntry[] = [];
    for (const section of NAV_SECTIONS) {
      for (const item of section.items) {
        navigationEntries.push({
          id: `navigation:${item.to}`,
          group: 'navigation',
          title: `Go to ${item.label}`,
          description: section.title,
          keywords: [item.label, section.title, item.to, ...(item.keywords ?? [])],
          glyph: item.glyph,
          run: () => navigate(item.to),
        });
      }
    }

    const commandEntries: PaletteEntry[] = SHORTCUT_COMMANDS.filter(
      (command) => command.showsInPalette !== false && hasCommandHandler(command.id),
    ).map((command) => ({
      id: `command:${command.id}`,
      group: 'commands',
      title: command.label,
      description: command.description,
      keywords: command.keywords,
      shortcut: formatCommandBindingDisplay(command.id),
      run: () => {
        runCommand(command.id, { source: 'palette' });
      },
    }));

    const sessionEntries: PaletteEntry[] = sessions.map((session) => ({
      id: `session:${session.id}`,
      group: 'sessions',
      title: session.title || 'Untitled session',
      description: `${session.status} · ${session.model}`,
      keywords: [session.id, session.model, session.status, 'chat', 'session'],
      glyph: '✦',
      run: () => navigate(chatPath(session.id)),
    }));

    const repositoryEntries: PaletteEntry[] = repositories.map(({ owner, repo }) => ({
      id: `repository:${owner}/${repo}`,
      group: 'repositories',
      title: `${owner}/${repo}`,
      description: 'Repository',
      keywords: ['repository', 'repo', owner, repo],
      glyph: '◫',
      run: () => navigate(repositoryPath(owner, repo)),
    }));

    return [...navigationEntries, ...commandEntries, ...sessionEntries, ...repositoryEntries];
  }, [navigate, registryVersion, sessions, repositories]);

  const groups = useMemo<PaletteGroup[]>(() => {
    const trimmed = query.trim();
    const result: PaletteGroup[] = [];
    for (const groupId of GROUP_ORDER) {
      const groupEntries = entries.filter((entry) => entry.group === groupId);
      if (trimmed.length === 0) {
        if (groupEntries.length === 0) continue;
        result.push({
          id: groupId,
          title: GROUP_TITLES[groupId],
          entries: groupEntries.slice(0, EMPTY_QUERY_LIMITS[groupId]),
        });
        continue;
      }
      const scored = groupEntries
        .map((entry, index) => ({ entry, index, score: matchesEntry(entry, trimmed) }))
        .filter((item): item is { entry: PaletteEntry; index: number; score: number } => item.score !== null)
        .sort((a, b) => b.score - a.score || a.index - b.index);
      if (scored.length === 0) continue;
      result.push({
        id: groupId,
        title: GROUP_TITLES[groupId],
        entries: scored.map((item) => item.entry),
      });
    }
    return result;
  }, [entries, query]);

  const flatEntries = useMemo(() => groups.flatMap((group) => group.entries), [groups]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (activeIndex >= flatEntries.length) setActiveIndex(flatEntries.length === 0 ? 0 : flatEntries.length - 1);
  }, [activeIndex, flatEntries.length]);

  useEffect(() => {
    const active = flatEntries[activeIndex];
    if (!active) return;
    const node = document.getElementById(`nav-palette-option-${active.id}`);
    node?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, flatEntries]);

  const runEntry = useCallback(
    (entry: PaletteEntry | undefined) => {
      if (!entry) return;
      onClose();
      entry.run();
    },
    [onClose],
  );

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (flatEntries.length === 0) return;
      setActiveIndex((current) => (current + 1) % flatEntries.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (flatEntries.length === 0) return;
      setActiveIndex((current) => (current - 1 + flatEntries.length) % flatEntries.length);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      runEntry(flatEntries[activeIndex]);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
    }
  };

  const activeEntry = flatEntries[activeIndex];
  const activeOptionId = activeEntry ? `nav-palette-option-${activeEntry.id}` : undefined;

  let runningIndex = -1;

  return (
    <div
      className="nav-palette-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="nav-palette" role="dialog" aria-modal="true" aria-label="Command palette">
        <div className="nav-palette-search">
          <span className="nav-palette-search-glyph" aria-hidden="true">⌕</span>
          <input
            ref={inputRef}
            className="nav-palette-input"
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="nav-palette-list"
            aria-activedescendant={activeOptionId}
            aria-autocomplete="list"
            aria-label="Search commands"
            placeholder="Search or jump to…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoComplete="off"
          />
          <kbd className="nav-palette-esc">Esc</kbd>
        </div>
        <div id="nav-palette-list" role="listbox" aria-label="Results" className="nav-palette-list" ref={listRef}>
          {groups.length === 0 && (
            <div className="nav-palette-empty">No matching commands, sessions or repositories.</div>
          )}
          {groups.map((group) => (
            <div key={group.id} role="group" aria-labelledby={`nav-palette-group-${group.id}`} className="nav-palette-group">
              <div className="nav-palette-group-title" id={`nav-palette-group-${group.id}`}>
                {group.title}
              </div>
              {group.entries.map((entry) => {
                runningIndex += 1;
                const entryIndex = runningIndex;
                const isActive = entryIndex === activeIndex;
                return (
                  <div
                    key={entry.id}
                    id={`nav-palette-option-${entry.id}`}
                    role="option"
                    aria-selected={isActive}
                    className={`nav-palette-option${isActive ? ' is-active' : ''}`}
                    onMouseMove={() => {
                      if (!isActive) setActiveIndex(entryIndex);
                    }}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => runEntry(entry)}
                  >
                    {entry.glyph && (
                      <span className="nav-palette-option-glyph" aria-hidden="true">
                        {entry.glyph}
                      </span>
                    )}
                    <span className="nav-palette-option-body">
                      <span className="nav-palette-option-title">{entry.title}</span>
                      {entry.description && <span className="nav-palette-option-description">{entry.description}</span>}
                    </span>
                    {entry.shortcut && <kbd className="nav-palette-option-shortcut">{entry.shortcut}</kbd>}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <div className="nav-palette-footer">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> navigate
          </span>
          <span>
            <kbd>↵</kbd> run
          </span>
          <span>
            <kbd>Esc</kbd> close
          </span>
        </div>
      </div>
    </div>
  );
}
