import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { repositoryFullName, type FactoryImprovementProposal, type SoftwareFactory } from '@shared/domain/workflows';
import { cx, timeAgo } from '@/lib/utils';
import { decideFactoryProposal, getFactoryLoop, listSoftwareFactories } from '../workflows/workflowApi';
import { FactoryPromptComparison } from './FactoryPromptComparison';

interface SoftwareFactoryViewProps {
  factoryId?: string;
  section?: string;
}

const FIELD_LABEL_FALLBACK: Record<string, string> = {
  instructions: 'Instructions',
  model: 'Model',
  reasoning_effort: 'Reasoning effort',
  tools: 'Tools',
  triggers: 'Triggers and schedule',
};

function ProposalReviewDialog({
  proposal,
  onClose,
  onDecided,
}: {
  proposal: FactoryImprovementProposal;
  onClose: () => void;
  onDecided: (proposal: FactoryImprovementProposal, message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dismissing, setDismissing] = useState(false);
  const [reason, setReason] = useState('');

  const decide = async (decision: 'apply' | 'dismiss') => {
    setBusy(true);
    setError(null);
    try {
      const updated = await decideFactoryProposal(proposal.id, decision, decision === 'dismiss' ? reason.trim() || undefined : undefined);
      onDecided(updated, decision === 'apply' ? 'Improvement applied.' : 'Improvement dismissed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4">
      <div role="dialog" aria-modal="true" aria-label="Review improvement" className="flex max-h-[85vh] w-full max-w-2xl min-w-0 flex-col overflow-hidden rounded-large border border-default bg-default shadow-floating-large">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-muted px-4 py-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-title-medium font-semibold text-default">Review improvement</h2>
            <span className="min-w-0 truncate text-body-small text-muted">
              {proposal.workflowName} · Proposed by @{proposal.proposedBy?.login ?? 'octocat'} · {timeAgo(proposal.createdAt)}
            </span>
          </div>
          <button type="button" className="rounded-medium px-2 py-1 text-body-ui text-muted hover:bg-muted" onClick={onClose} disabled={busy}>
            Cancel
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          <p className="text-body-ui text-default">{proposal.summary}</p>
          {proposal.sourceSessionId ? (
            <Link to={`/chats/${encodeURIComponent(proposal.sourceSessionId)}`} className="w-fit rounded-medium border border-default px-3 py-1.5 text-body-small text-default hover:bg-muted">
              View session
            </Link>
          ) : null}
          {proposal.status !== 'pending' ? (
            <div className="rounded-medium border border-muted p-3 text-body-small text-muted">This improvement is no longer pending.</div>
          ) : null}

          <section className="flex min-w-0 flex-col gap-2">
            <h3 className="text-body-ui font-semibold text-default">Current configuration</h3>
            <div className="flex min-w-0 flex-col divide-y divide-muted rounded-medium border border-muted">
              {proposal.fields.map((field) => (
                <div key={field.key} className="grid grid-cols-1 gap-1 px-3 py-2 md:grid-cols-[140px_minmax(0,1fr)]">
                  <span className="text-body-small text-muted">{field.label || FIELD_LABEL_FALLBACK[field.key] || field.key}</span>
                  <span className="min-w-0 whitespace-pre-wrap break-words text-body-ui text-default">{field.current || '(empty / default)'}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="flex min-w-0 flex-col gap-2">
            <h3 className="text-body-ui font-semibold text-default">Proposed improvement</h3>
            <FactoryPromptComparison current={proposal.fields.find((f) => f.key === 'instructions')?.current} proposed={proposal.instructions ?? proposal.fields.find((f) => f.key === 'instructions')?.proposed} />
            <div className="flex min-w-0 flex-col divide-y divide-muted rounded-medium border border-muted">
              {proposal.fields
                .filter((field) => field.key !== 'instructions')
                .map((field) => (
                  <div key={field.key} className="grid grid-cols-1 gap-1 px-3 py-2 md:grid-cols-[140px_minmax(0,1fr)]">
                    <span className="text-body-small text-muted">{field.label || FIELD_LABEL_FALLBACK[field.key] || field.key}</span>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="whitespace-pre-wrap break-words text-body-ui text-default">{field.proposed || 'Not available'}</span>
                      {field.current && field.current !== field.proposed ? (
                        <span className="whitespace-pre-wrap break-words text-caption text-muted">Current: {field.current}</span>
                      ) : null}
                    </div>
                  </div>
                ))}
            </div>
          </section>

          {dismissing ? (
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-body-ui font-medium text-default">Dismiss improvement?</span>
              <span className="text-body-small text-muted">Reason</span>
              <textarea
                className="min-h-16 rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                disabled={busy}
              />
            </label>
          ) : null}
          {error ? <p className="text-body-small text-danger">{error}</p> : null}
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-muted px-4 py-3">
          {dismissing ? (
            <>
              <button type="button" className="rounded-medium px-3 py-1.5 text-body-ui text-default hover:bg-muted" onClick={() => setDismissing(false)} disabled={busy}>
                Cancel
              </button>
              <button type="button" className="rounded-medium bg-button-danger-rest px-3 py-1.5 text-body-ui font-medium text-default" onClick={() => void decide('dismiss')} disabled={busy}>
                {busy ? 'Sending your decision...' : 'Dismiss improvement'}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="rounded-medium px-3 py-1.5 text-body-ui text-default hover:bg-muted" onClick={() => setDismissing(true)} disabled={busy || proposal.status !== 'pending'}>
                Dismiss
              </button>
              <button
                type="button"
                className="rounded-medium bg-button-primary-rest px-3 py-1.5 text-body-ui font-medium text-default disabled:opacity-50"
                onClick={() => void decide('apply')}
                disabled={busy || proposal.status !== 'pending'}
              >
                {busy ? 'Sending your decision...' : 'Apply improvement'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function SoftwareFactoryView({ factoryId, section }: SoftwareFactoryViewProps) {
  const [factories, setFactories] = useState<SoftwareFactory[]>([]);
  const [factory, setFactory] = useState<SoftwareFactory | null>(null);
  const [proposals, setProposals] = useState<FactoryImprovementProposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState<FactoryImprovementProposal | null>(null);
  const [showAll, setShowAll] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const allFactories = await listSoftwareFactories();
      setFactories(allFactories);
      const target = factoryId ? allFactories.find((item) => item.id === factoryId) : allFactories[0];
      if (!target) {
        setFactory(null);
        setProposals([]);
        return;
      }
      const loop = await getFactoryLoop(target.id);
      setFactory(loop.factory);
      setProposals(loop.proposals);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [factoryId]);

  const pending = useMemo(() => proposals.filter((proposal) => proposal.status === 'pending'), [proposals]);
  const visibleProposals = showAll ? pending : pending.slice(0, 5);

  const inlineDecide = async (proposal: FactoryImprovementProposal, decision: 'apply' | 'dismiss') => {
    setBusyId(proposal.id);
    setMessage(null);
    setError(null);
    try {
      const updated = await decideFactoryProposal(proposal.id, decision);
      setProposals((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setMessage(decision === 'apply' ? 'Improvement applied.' : 'Improvement dismissed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !factory) {
    return <div className="flex h-full items-center justify-center text-body-ui text-muted">Checking improvements...</div>;
  }

  if (!factory) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
        <span className="text-body-large font-semibold text-default">No improvements available.</span>
        <span className="text-body-small text-muted">{error ?? 'Software factory not found'}</span>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-muted px-4 py-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="min-w-0 truncate text-title-medium font-semibold text-default">{factory.name}</h1>
          <span className="text-body-small text-muted">
            {repositoryFullName(factory.repository)} · Updated {timeAgo(factory.updatedAt)}
            {section ? ` · ${section}` : ''}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {factories.map((item) => (
            <Link
              key={item.id}
              to={`/software-factories/${encodeURIComponent(item.id)}`}
              aria-current={item.id === factory.id ? 'page' : undefined}
              className={cx(
                'rounded-medium border border-default px-3 py-1.5 text-body-small',
                item.id === factory.id ? 'bg-control-transparent-selected text-default' : 'text-muted hover:bg-muted',
              )}
            >
              {item.name}
            </Link>
          ))}
          <button type="button" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted" onClick={() => void load()} disabled={loading}>
            Retry
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        {error ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-medium border border-muted p-3">
            <span className="min-w-0 break-words text-body-small text-danger">{error}</span>
            <button type="button" className="rounded-medium border border-default px-2 py-1 text-body-small text-default" onClick={() => void load()}>
              Retry
            </button>
          </div>
        ) : null}
        {message ? <div className="text-body-small text-default">{message}</div> : null}

        <section className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-col gap-0.5">
              <h2 className="text-body-ui font-semibold text-default">Proposed improvements</h2>
              <span className="text-body-small text-muted">Improvements to review</span>
            </div>
            <span className="text-body-small text-muted">{loading ? 'Checking improvements...' : `${pending.length} pending`}</span>
          </div>

          {pending.length === 0 ? (
            <p className="rounded-medium border border-muted p-4 text-body-small text-muted">No improvements available.</p>
          ) : (
            <ul className="flex min-w-0 flex-col gap-2">
              {visibleProposals.map((proposal) => (
                <li key={proposal.id} data-factory-proposal-key={proposal.id} className="flex min-w-0 flex-col gap-2 rounded-medium border border-muted p-3">
                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-body-ui font-medium text-default">{proposal.workflowName}</span>
                    <span className="text-caption text-muted">
                      Proposed by @{proposal.proposedBy?.login ?? 'octocat'} · {timeAgo(proposal.createdAt)}
                    </span>
                  </div>
                  <p className="line-clamp-2 wrap-anywhere text-body-small text-muted">{proposal.summary}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" className="rounded-medium border border-default px-2 py-1 text-body-small text-default hover:bg-muted" onClick={() => setReviewing(proposal)}>
                      Open in the review dialog.
                    </button>
                    <button
                      type="button"
                      data-proposal-action
                      className="rounded-medium bg-button-primary-rest px-2 py-1 text-body-small font-medium text-default"
                      onClick={() => void inlineDecide(proposal, 'apply')}
                      disabled={busyId === proposal.id}
                    >
                      Apply
                    </button>
                    <button
                      type="button"
                      data-proposal-action
                      className="rounded-medium px-2 py-1 text-body-small text-default hover:bg-muted"
                      onClick={() => void inlineDecide(proposal, 'dismiss')}
                      disabled={busyId === proposal.id}
                    >
                      Dismiss
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {pending.length > 5 ? (
            <button type="button" className="w-fit rounded-medium px-2 py-1 text-body-small text-default hover:bg-muted" onClick={() => setShowAll((value) => !value)}>
              {showAll ? 'Show fewer improvements' : `More improvements (${pending.length - 5})`}
            </button>
          ) : null}
        </section>

        <section className="flex min-w-0 flex-col gap-2">
          <h2 className="text-body-ui font-semibold text-default">Checked and decided</h2>
          {proposals.filter((proposal) => proposal.status !== 'pending').length === 0 ? (
            <p className="text-body-small text-muted">No improvements available.</p>
          ) : (
            <div className="flex min-w-0 flex-col divide-y divide-muted rounded-medium border border-muted">
              {proposals
                .filter((proposal) => proposal.status !== 'pending')
                .map((proposal) => (
                  <div key={proposal.id} className="flex min-w-0 items-center justify-between gap-2 px-3 py-2">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="min-w-0 truncate text-body-ui text-default">{proposal.workflowName}</span>
                      <span className="line-clamp-2 wrap-anywhere text-body-small text-muted">{proposal.summary}</span>
                    </div>
                    <span className="shrink-0 text-body-small text-muted">{proposal.status === 'applied' ? 'Improvement applied.' : 'Improvement dismissed.'}</span>
                  </div>
                ))}
            </div>
          )}
        </section>
      </div>

      {reviewing ? (
        <ProposalReviewDialog
          proposal={reviewing}
          onClose={() => setReviewing(null)}
          onDecided={(updated, decidedMessage) => {
            setProposals((current) => current.map((item) => (item.id === updated.id ? updated : item)));
            setMessage(decidedMessage);
            setReviewing(null);
          }}
        />
      ) : null}
    </div>
  );
}
