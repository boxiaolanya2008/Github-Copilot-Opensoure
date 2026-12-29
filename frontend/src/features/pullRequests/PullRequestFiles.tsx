import type { PullRequestFile, PullRequestDetail } from '@shared/domain/pullRequests';
import { FileIcon } from './icons';

interface PullRequestFilesProps {
  pullRequest: PullRequestDetail;
  loading?: boolean;
}

const STATUS_LABEL: Record<PullRequestFile['status'], string> = {
  added: 'A',
  modified: 'M',
  removed: 'D',
  renamed: 'R',
};

function PatchView({ patch }: { patch: string }) {
  return (
    <pre className="mt-2 overflow-x-auto rounded-medium border border-muted bg-muted p-2 font-mono text-caption leading-5">
      {patch.split('\n').map((line, index) => {
        const tone = line.startsWith('+') ? 'text-success' : line.startsWith('-') ? 'text-danger' : 'text-muted';
        return (
          <div key={index} className={tone}>
            {line}
          </div>
        );
      })}
    </pre>
  );
}

export function PullRequestFiles({ pullRequest, loading = false }: PullRequestFilesProps) {
  if (loading) {
    return <div className="flex h-full items-center justify-center px-6 py-8 text-caption text-muted">Loading changes...</div>;
  }
  if (pullRequest.files.length === 0) {
    return (
      <div className="flex h-full items-center justify-center px-6 py-8">
        <div className="flex flex-col items-center justify-center gap-1 rounded-large border border-muted px-6 py-8 text-center">
          <p className="text-body-small font-medium text-default">No files changed</p>
          <p className="text-caption text-muted">This pull request has no file changes.</p>
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-2 text-body-small text-muted">
        <span>
          {pullRequest.files.length} {pullRequest.files.length === 1 ? 'changed file' : 'changed files'}
        </span>
        <span className="text-success">+{pullRequest.additions}</span>
        <span className="text-danger">-{pullRequest.deletions}</span>
      </div>
      {pullRequest.files.map((file) => (
        <section key={file.path} className="min-w-0 overflow-hidden rounded-medium border border-muted bg-default">
          <header className="flex min-w-0 items-center gap-2 border-b border-muted px-3 py-2">
            <span className="flex shrink-0 text-muted">
              <FileIcon size={14} />
            </span>
            <span className="min-w-0 flex-1 truncate font-mono text-body-small text-default">{file.path}</span>
            <span className="shrink-0 text-caption text-muted">{STATUS_LABEL[file.status]}</span>
            <span className="shrink-0 text-caption tabular-nums text-success">+{file.additions}</span>
            <span className="shrink-0 text-caption tabular-nums text-danger">-{file.deletions}</span>
          </header>
          {file.patch ? (
            <div className="px-3 py-2">
              <PatchView patch={file.patch} />
            </div>
          ) : null}
        </section>
      ))}
    </div>
  );
}

export default PullRequestFiles;
