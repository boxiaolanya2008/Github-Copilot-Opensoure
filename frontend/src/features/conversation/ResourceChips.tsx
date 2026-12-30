import { useCallback, useEffect, useRef, useState, type SVGProps } from 'react';
import { CopyIcon, FileIcon } from './icons';

export type ConversationResourceKind = 'file' | 'issue' | 'pr' | 'gist' | 'repo' | 'url';

export interface ConversationResourceRef {
  kind: ConversationResourceKind;
  label: string;
  uri?: string;
  title?: string;
  number?: number;
  repo?: string;
  state?: string;
  stateReason?: string;
  unavailable?: boolean;
}

export interface ResourceChipsProps {
  resources: ConversationResourceRef[];
  className?: string;
}

const ROW_CLASS = 'flex flex-wrap gap-2 justify-start';
const CHIP_CLASS =
  'group inline-flex max-w-full cursor-default items-center gap-1.5 rounded-full border border-default bg-default px-2.5 py-1.5 text-body-small font-medium text-default transition-colors hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';
const CHIP_UNAVAILABLE_CLASS = 'group inline-flex max-w-full cursor-default items-center gap-1.5 rounded-full border border-muted bg-default px-2.5 py-1.5 text-body-small font-medium text-muted';
const REPO_CLASS = 'max-w-[10rem] truncate text-muted';
const NUMBER_CLASS = 'shrink-0 text-muted';
const TITLE_CLASS = 'truncate';
const EXTERNAL_ICON_CLASS = 'shrink-0 text-muted opacity-60 transition-opacity group-hover:opacity-100';
const COPY_BUTTON_CLASS =
  'inline-flex size-5 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-control-transparent-hover hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

function iconProps(size: number, className?: string): SVGProps<SVGSVGElement> {
  return {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'currentColor',
    'aria-hidden': true,
    focusable: 'false',
    className,
  };
}

function PullRequestIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg {...iconProps(size, className)}>
      <path d="M3.25 2.5a1.75 1.75 0 1 1 0 3.5 1.75 1.75 0 0 1 0-3.5Zm0 1.5a.25.25 0 1 0 0 .5.25.25 0 0 0 0-.5ZM9.5 3h-3a.75.75 0 0 1 0-1.5h3a.75.75 0 0 1 0 1.5ZM5.75 10.5a1.75 1.75 0 1 1 0 3.5 1.75 1.75 0 0 1 0-3.5Zm0 1.5a.25.25 0 1 0 0 .5.25.25 0 0 0 0-.5Zm6-2.75a.75.75 0 0 1 .75.75v3.25a2.25 2.25 0 0 1-2.25 2.25H8.5V13a.75.75 0 0 1 0-1.5h1.75A.75.75 0 0 0 11 10.75V10a.75.75 0 0 1 .75-.75ZM12.75 2.5a1.75 1.75 0 1 1 0 3.5 1.75 1.75 0 0 1 0-3.5Zm0 1.5a.25.25 0 1 0 0 .5.25.25 0 0 0 0-.5Z" />
    </svg>
  );
}

function IssueIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg {...iconProps(size, className)}>
      <path d="M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13Zm0 1.5a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 2.25a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Z" />
    </svg>
  );
}

function IssueClosedIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg {...iconProps(size, className)}>
      <path d="M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13Zm0 1.5a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm2.28 2.97a.75.75 0 0 1 0 1.06l-2.5 2.5a.75.75 0 0 1-1.06 0L5.47 8.28a.75.75 0 0 1 1.06-1.06l.72.72 1.97-1.97a.75.75 0 0 1 1.06 0Z" />
    </svg>
  );
}

function PullRequestMergedIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg {...iconProps(size, className)}>
      <path d="M3.25 2.5a1.75 1.75 0 1 1 0 3.5 1.75 1.75 0 0 1 0-3.5Zm0 1.5a.25.25 0 1 0 0 .5.25.25 0 0 0 0-.5Zm9.5 0a1.75 1.75 0 1 1 0 3.5 1.75 1.75 0 0 1 0-3.5Zm0 1.5a.25.25 0 1 0 0 .5.25.25 0 0 0 0-.5ZM5.75 10.5a1.75 1.75 0 1 1 0 3.5 1.75 1.75 0 0 1 0-3.5Zm0 1.5a.25.25 0 1 0 0 .5.25.25 0 0 0 0-.5ZM3.25 6.75a.75.75 0 0 1 .75.75v2.5a.75.75 0 0 1-1.5 0V7.5a.75.75 0 0 1 .75-.75Zm9.5-2.75a.75.75 0 0 1 .75.75v2a4 4 0 0 1-4 4H8.5a.75.75 0 0 1 0-1.5h1a2.5 2.5 0 0 0 2.5-2.5V4.75a.75.75 0 0 1 .75-.75Z" />
    </svg>
  );
}

function ClosedCircleIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg {...iconProps(size, className)}>
      <path d="M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13Zm-2.47 3.97a.75.75 0 0 0-1.06 1.06L6.94 8 4.47 10.47a.75.75 0 1 0 1.06 1.06L8 9.06l2.47 2.47a.75.75 0 1 0 1.06-1.06L9.06 8l2.47-2.47a.75.75 0 0 0-1.06-1.06L8 6.94 5.53 4.47Z" />
    </svg>
  );
}

function GistIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg {...iconProps(size, className)}>
      <path d="M5.22 3.22a.75.75 0 0 1 0 1.06L2.06 8l3.16 3.72a.75.75 0 1 1-1.06 1.06L.47 8.53a.75.75 0 0 1 0-1.06L4.16 3.22a.75.75 0 0 1 1.06 0Zm5.56 0a.75.75 0 0 1 1.06 0l3.69 4.25a.75.75 0 0 1 0 1.06l-3.69 4.25a.75.75 0 0 1-1.06-1.06L13.94 8l-3.16-3.72a.75.75 0 0 1 0-1.06ZM9.18 2.8a.75.75 0 0 1 .92.52l-2.5 9.5a.75.75 0 1 1-1.45-.38l2.5-9.5a.75.75 0 0 1 .53-.52Z" />
    </svg>
  );
}

function RepoIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg {...iconProps(size, className)}>
      <path d="M2.75 1.5h10.5c.97 0 1.75.78 1.75 1.75v9.5c0 .97-.78 1.75-1.75 1.75H2.75C1.78 14.5 1 13.72 1 12.75v-9.5C1 2.28 1.78 1.5 2.75 1.5Zm0 1.5a.25.25 0 0 0-.25.25v9.5c0 .14.11.25.25.25H4V3H2.75Zm2.75 0v5l1.75-1.05L9 8V3H5.5Zm-1 8.5h6.5v1.5H4.5v-1.5ZM10 3h3.25a.25.25 0 0 1 .25.25v9.5a.25.25 0 0 1-.25.25H10V3Z" />
    </svg>
  );
}

function ExternalLinkIcon({ size = 12, className }: { size?: number; className?: string }) {
  return (
    <svg {...iconProps(size, className)}>
      <path d="M9.25 2h4.25a.5.5 0 0 1 .5.5v4.25a.75.75 0 0 1-1.5 0V4.56l-5.97 5.97a.75.75 0 1 1-1.06-1.06L11.44 3.5H9.25a.75.75 0 0 1 0-1.5ZM3.5 4.5h3a.75.75 0 0 1 0 1.5h-3a.5.5 0 0 0-.5.5v6c0 .28.22.5.5.5h6a.5.5 0 0 0 .5-.5v-3a.75.75 0 0 1 1.5 0v3c0 1.1-.9 2-2 2h-6c-1.1 0-2-.9-2-2v-6c0-1.1.9-2 2-2Z" />
    </svg>
  );
}

function UrlIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg {...iconProps(size, className)}>
      <path d="M9.06 2.47a3.5 3.5 0 0 1 4.95 4.95l-2.12 2.12a.75.75 0 1 1-1.06-1.06l2.12-2.12a2 2 0 0 0-2.83-2.83L8.0 5.65a.75.75 0 1 1-1.06-1.06l2.12-2.12Zm-4.24 4.24a.75.75 0 0 1 0 1.06L2.7 9.88a2 2 0 0 0 2.83 2.83l2.12-2.12a.75.75 0 1 1 1.06 1.06l-2.12 2.12a3.5 3.5 0 0 1-4.95-4.95l2.12-2.12a.75.75 0 0 1 1.06 0Z" />
    </svg>
  );
}

function kindLabel(kind: ConversationResourceKind): string {
  switch (kind) {
    case 'pr':
      return 'Pull request';
    case 'issue':
      return 'Issue';
    case 'gist':
      return 'Gist';
    case 'repo':
      return 'Repository';
    case 'file':
      return 'File';
    default:
      return 'Link';
  }
}

function normalizeState(value: string | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

function displayState(state: string | undefined, stateReason: string | undefined): string {
  const normalized = normalizeState(state);
  if (normalized === 'not_planned' || normalizeState(stateReason) === 'not_planned') return 'Not planned';
  return '';
}

function chromeStateClass(state: string | undefined, stateReason: string | undefined): string {
  const normalized = normalizeState(state);
  if (normalized === 'merged') return 'text-done';
  if (normalized === 'closed' || normalized === 'completed' || normalized === 'not_planned' || normalized === 'not planned') {
    return normalizeState(stateReason) === 'not_planned' ? 'text-muted' : 'text-danger';
  }
  if (normalized === 'draft') return 'text-muted';
  return 'text-accent';
}

function ResourceIcon({ resource }: { resource: ConversationResourceRef }) {
  const state = normalizeState(resource.state);
  const stateReason = normalizeState(resource.stateReason);
  switch (resource.kind) {
    case 'pr': {
      if (state === 'merged') return <PullRequestMergedIcon size={14} className={chromeStateClass(resource.state, resource.stateReason)} />;
      if (state === 'closed') return <ClosedCircleIcon size={14} className={chromeStateClass(resource.state, resource.stateReason)} />;
      return <PullRequestIcon size={14} className={chromeStateClass(resource.state, resource.stateReason)} />;
    }
    case 'issue':
      if (state === 'closed' || state === 'completed' || state === 'not_planned' || state === 'not planned') {
        return <IssueClosedIcon size={14} className={chromeStateClass(resource.state, resource.stateReason)} />;
      }
      return <IssueIcon size={14} className={chromeStateClass(resource.state, resource.stateReason)} />;
    case 'gist':
      return <GistIcon size={14} className="text-accent" />;
    case 'repo':
      return <RepoIcon size={14} className="text-accent" />;
    case 'file':
      return <FileIcon size={14} className="text-accent" />;
    case 'url':
      return <UrlIcon size={14} className="text-accent" />;
  }
}

function resourceAriaLabel(resource: ConversationResourceRef, opensInline: boolean): string {
  const repoPrefix = resource.repo ? `${resource.repo} ` : '';
  const titleSuffix = resource.title ? `: ${resource.title}` : '';
  const label = resource.kind === 'pr' || resource.kind === 'issue'
    ? `${repoPrefix}${kindLabel(resource.kind)} #${resource.number ?? '?'}${titleSuffix}`
    : `${repoPrefix}${resource.title ?? resource.label}`;
  if (resource.unavailable) return `${label}. Unavailable`;
  return opensInline ? label : `${label}. Opens in a new browser tab.`;
}

function ResourceCopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );
  const onCopy = useCallback(() => {
    if (!navigator.clipboard) return;
    void navigator.clipboard
      .writeText(value)
      .then(() => {
        setCopied(true);
        if (timer.current !== null) clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => {});
  }, [value]);
  return (
    <button type="button" aria-label="Copy link" title={copied ? 'Copied' : 'Copy link'} onClick={onCopy} className={COPY_BUTTON_CLASS}>
      <CopyIcon size={12} className="shrink-0" />
    </button>
  );
}

function ResourceChip({
  resource,
  showRepoName,
}: {
  resource: ConversationResourceRef;
  showRepoName: boolean;
}) {
  const hasNumber = (resource.kind === 'pr' || resource.kind === 'issue') && typeof resource.number === 'number';
  const unavailable = resource.unavailable === true;
  const href = !unavailable && resource.uri && /^(https?:|mailto:)/i.test(resource.uri) ? resource.uri : undefined;
  const opensInline = !href;
  const stateText = resource.kind === 'issue' || resource.kind === 'pr' ? displayState(resource.state, resource.stateReason) : '';

  const body = (
    <>
      <ResourceIcon resource={resource} />
      {showRepoName && resource.repo ? <span className={REPO_CLASS}>{resource.repo}</span> : null}
      {hasNumber ? <span className={NUMBER_CLASS}>#{resource.number}</span> : null}
      {resource.kind === 'pr' || resource.kind === 'issue' ? (
        resource.title ? <span className={TITLE_CLASS}>{resource.title}</span> : stateText ? <span className={TITLE_CLASS}>{stateText}</span> : null
      ) : resource.title && resource.title !== resource.label ? (
        <>
          <span className={TITLE_CLASS}>{resource.label}</span>
          <span className={TITLE_CLASS}>{resource.title}</span>
        </>
      ) : (
        <span className={TITLE_CLASS}>{resource.label}</span>
      )}
      {unavailable ? <span className="sr-only">Unavailable</span> : href ? <ExternalLinkIcon size={12} className={EXTERNAL_ICON_CLASS} /> : null}
    </>
  );

  if (unavailable) {
    return (
      <span className="inline-flex max-w-full items-center gap-1" data-copilot-ref-kind={resource.kind}>
        <span aria-disabled="true" aria-label={resourceAriaLabel(resource, opensInline)} title="Unavailable" className={CHIP_UNAVAILABLE_CLASS}>
          {body}
        </span>
      </span>
    );
  }

  if (href) {
    return (
      <span className="inline-flex max-w-full items-center gap-0.5">
        <a
          href={href}
          target="_blank"
          rel="noreferrer noopener"
          aria-label={resourceAriaLabel(resource, false)}
          title={resource.title ?? resource.label}
          data-copilot-ref-kind={resource.kind}
          className={CHIP_CLASS}
        >
          {body}
        </a>
        <ResourceCopyButton value={href} />
      </span>
    );
  }

  return (
    <span className="inline-flex max-w-full items-center gap-1">
      <span
        aria-label={resourceAriaLabel(resource, true)}
        title={resource.title ?? resource.label}
        data-copilot-ref-kind={resource.kind}
        className={CHIP_CLASS}
      >
        {body}
      </span>
    </span>
  );
}

export function ResourceChips({ resources, className }: ResourceChipsProps) {
  if (!resources || resources.length === 0) return null;
  const distinctRepos = new Set(resources.map((resource) => resource.repo).filter((repo): repo is string => typeof repo === 'string' && repo.length > 0));
  const showRepoName = distinctRepos.size > 1;
  const rootClassName = className ? `${ROW_CLASS} ${className}` : ROW_CLASS;
  return (
    <div className={rootClassName} data-resource-chips="">
      {resources.map((resource, index) => (
        <ResourceChip key={`${resource.kind}:${resource.uri ?? resource.label}:${index}`} resource={resource} showRepoName={showRepoName} />
      ))}
    </div>
  );
}

export default ResourceChips;
