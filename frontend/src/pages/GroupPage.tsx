import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { RepositoryColor } from '@shared/domain/repositories';
import { findRepositoryBySlug, loadRepositories, useRepositoryStore } from '@/stores/repositoryStore';
import { RepositoryHeader } from '@/features/repositories/RepositoryHeader';
import { RepositoryColorPicker } from '@/features/repositories/dialogs/RepositoryColorPicker';
import { BranchIcon, HistoryIcon, PulseIcon } from '@/features/repositories/icons';
import { codePath } from '@/features/repositories/format';
import { groupMenuTextColor } from '@/features/repositories/repositoryGroupColors';

export default function GroupPage() {
  const { owner, repo, groupId } = useParams();
  const repositories = useRepositoryStore((state) => state.repositories);
  const [color, setColor] = useState<RepositoryColor>('neutral');

  useEffect(() => {
    void loadRepositories();
  }, []);

  if (!owner || !repo || !groupId) {
    return <p>The group link is incomplete.</p>;
  }

  const repository = findRepositoryBySlug(owner, repo, repositories);

  const content = (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="mx-auto flex w-full max-w-[900px] flex-col gap-6 p-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-body-small text-muted">
              <Link to={codePath(owner, repo)} className="text-muted underline-offset-2 hover:underline">
                {owner}/{repo}
              </Link>
            </p>
            <h1 className="mt-1 flex items-center gap-2 text-title-large font-semibold text-default">
              <span className={groupMenuTextColor(color)} aria-hidden="true">
                <PulseIcon size={20} />
              </span>
              <span>Group</span>
            </h1>
            <p className="mt-1.5 text-body-ui text-muted">Automations that work together in this group.</p>
            <p className="mt-1 font-mono text-body-small text-muted" data-selectable="true">
              {groupId}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <RepositoryColorPicker value={color} onChange={setColor} ariaLabel="Group color" />
          </div>
        </header>

        <section className="space-y-3">
          <h2 className="flex items-center gap-2 font-semibold text-default">
            <BranchIcon size={16} />
            <span>Automations</span>
          </h2>
          <div className="flex min-h-40 flex-col items-center justify-center rounded-large border border-default px-4 py-8 text-center text-muted">
            <p className="text-body-ui">No visible automations</p>
            <div className="mt-4">
              <Link
                to={`/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulse`}
                className="inline-flex h-7 items-center rounded-medium border border-button-default-rest bg-button-default-rest px-2 text-body-small font-semibold text-button-default-rest"
              >
                Open repository Pulse
              </Link>
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="flex items-center gap-2 font-semibold text-default">
            <HistoryIcon size={16} />
            <span>History</span>
          </h2>
          <p className="text-body-ui text-muted">No runs yet</p>
        </section>
      </div>
    </div>
  );

  if (repository) {
    return (
      <div className="flex h-full min-h-0 min-w-0 flex-col bg-default text-default">
        <RepositoryHeader repository={repository} activeItem="pulse" />
        {content}
      </div>
    );
  }

  return <div className="flex h-full min-h-0 min-w-0 flex-col bg-default text-default">{content}</div>;
}
