import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Spinner } from '@/components/ui';
import { CloudConnectionGate } from '@/features/cloud';
import { cloudStore, createFactory, loadFactories, useCloudStore } from '@/stores/cloudStore';
import { wsInvoke } from '@/protocol/client';
import type { SoftwareFactory } from '@shared/domain/workflows';
import { FactoryCard, type FactoryRunInfo } from './FactoryCard';
import { FactoryDetailView } from './FactoryDetailView';
import { FactoryDialog, type FactoryFormValues } from './FactoryDialog';

const START_RUN_COMMAND = 'cloud_start_workflow_run';
const STOP_RUN_COMMAND = 'cloud_stop_factory';

function factoryIdFromPath(pathname: string): string | null {
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] !== 'software-factories') return null;
  return parts[1] ?? null;
}

function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return String(error);
}

function SoftwareFactoryContent() {
  const navigate = useNavigate();
  const location = useLocation();
  const factories = useCloudStore((state) => state.factories);
  const loading = useCloudStore((state) => state.loading);
  const error = useCloudStore((state) => state.error);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});
  const [runningRuns, setRunningRuns] = useState<Record<string, FactoryRunInfo>>({});
  const [actionErrors, setActionErrors] = useState<Record<string, string>>({});

  const selectedId = factoryIdFromPath(location.pathname);
  const list = factories as SoftwareFactory[];
  const selectedFactory = useMemo(
    () => (selectedId ? list.find((factory) => factory.id === selectedId) ?? null : null),
    [list, selectedId],
  );

  const refresh = useCallback(() => {
    void loadFactories();
  }, [loadFactories]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const openFactory = (factory: SoftwareFactory) => {
    navigate(`/software-factories/${encodeURIComponent(factory.id)}`);
  };

  const closeDetail = () => {
    navigate('/software-factories');
  };

  const handleCreate = async (values: FactoryFormValues) => {
    setCreating(true);
    setCreateError(null);
    const created = await createFactory({
      name: values.name,
      repository: { owner: values.owner, name: values.repository },
      description: values.description || undefined,
    });
    if (created) {
      setDialogOpen(false);
    } else {
      setCreateError(cloudStore.getState().error ?? 'The factory could not be created. Try again.');
    }
    setCreating(false);
  };

  const startRun = async (factory: SoftwareFactory) => {
    setBusyIds((current) => ({ ...current, [factory.id]: true }));
    setActionErrors((current) => {
      const next = { ...current };
      delete next[factory.id];
      return next;
    });
    try {
      const response = await wsInvoke<{ run?: { id?: string }; runId?: string; id?: string }>(START_RUN_COMMAND, {
        workflow_id: factory.id,
        factory_id: factory.id,
      });
      const runId = response?.run?.id ?? response?.runId ?? response?.id ?? `factory-${factory.id}-${Date.now()}`;
      setRunningRuns((current) => ({
        ...current,
        [factory.id]: { runId, startedAt: new Date().toISOString() },
      }));
    } catch (err) {
      setActionErrors((current) => ({ ...current, [factory.id]: messageOf(err) }));
    } finally {
      setBusyIds((current) => ({ ...current, [factory.id]: false }));
    }
  };

  const stopRun = async (factory: SoftwareFactory, runId: string) => {
    setBusyIds((current) => ({ ...current, [factory.id]: true }));
    setActionErrors((current) => {
      const next = { ...current };
      delete next[factory.id];
      return next;
    });
    try {
      await wsInvoke(STOP_RUN_COMMAND, { factory_id: factory.id, run_id: runId });
      setRunningRuns((current) => {
        const next = { ...current };
        delete next[factory.id];
        return next;
      });
    } catch (err) {
      setActionErrors((current) => ({ ...current, [factory.id]: messageOf(err) }));
    } finally {
      setBusyIds((current) => ({ ...current, [factory.id]: false }));
    }
  };

  if (selectedId) {
    if (selectedFactory) {
      return (
        <FactoryDetailView
          factory={selectedFactory}
          runningRun={runningRuns[selectedFactory.id]}
          busy={Boolean(busyIds[selectedFactory.id])}
          error={actionErrors[selectedFactory.id] ?? null}
          onBack={closeDetail}
          onRun={() => void startRun(selectedFactory)}
          onStop={() => {
            const run = runningRuns[selectedFactory.id];
            if (run) void stopRun(selectedFactory, run.runId);
          }}
        />
      );
    }
    if (loading) {
      return (
        <div className="flex h-full items-center justify-center gap-2 p-6 text-body-ui text-muted">
          <Spinner size="small" srText={null} />
          <span>Loading software factories…</span>
        </div>
      );
    }
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <span className="text-body-large font-semibold text-default">Factory not found</span>
        <span className="max-w-md text-body-small text-muted">
          This software factory is not available. It may have been removed or belongs to another account.
        </span>
        <button
          type="button"
          className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted"
          onClick={closeDetail}
        >
          Back to software factories
        </button>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-muted px-4 py-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="text-title-medium font-semibold text-default">Software factories</h1>
          <p className="text-body-small text-muted">
            Automate recurring improvements for a repository with a factory.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted disabled:opacity-50"
            onClick={refresh}
            disabled={loading}
          >
            Refresh
          </button>
          <button
            type="button"
            className="rounded-medium border border-transparent bg-emphasis px-3 py-1.5 text-body-ui font-medium text-on-emphasis"
            onClick={() => {
              setCreateError(null);
              setDialogOpen(true);
            }}
          >
            New factory
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {loading && list.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-12 text-body-ui text-muted">
            <Spinner size="small" srText={null} />
            <span>Loading software factories…</span>
          </div>
        ) : error && list.length === 0 ? (
          <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-medium border border-danger-muted bg-danger-muted p-5 text-center">
            <span className="text-body-ui font-medium text-danger">Couldn&apos;t load software factories</span>
            <span className="text-body-small text-danger">{error}</span>
            <button
              type="button"
              className="rounded-medium border border-default bg-default px-3 py-1.5 text-body-ui text-default hover:bg-muted"
              onClick={refresh}
            >
              Retry
            </button>
          </div>
        ) : list.length === 0 ? (
          <div data-testid="factory-empty-state" className="mx-auto flex max-w-md flex-col items-center gap-3 py-12 text-center">
            <span className="text-body-large font-semibold text-default">No software factories yet</span>
            <span className="text-body-small text-muted">
              Create a factory to have an agent propose improvements for your repository.
            </span>
            <button
              type="button"
              className="rounded-medium border border-transparent bg-emphasis px-3 py-1.5 text-body-ui font-medium text-on-emphasis"
              onClick={() => {
                setCreateError(null);
                setDialogOpen(true);
              }}
            >
              New factory
            </button>
          </div>
        ) : (
          <div className="flex min-w-0 flex-col gap-3">
            {error ? (
              <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-medium border border-danger-muted bg-danger-muted px-3 py-2 text-body-small text-danger">
                <span className="min-w-0">{error}</span>
                <button
                  type="button"
                  className="rounded-medium border border-default bg-default px-2 py-1 text-default hover:bg-muted"
                  onClick={refresh}
                >
                  Retry
                </button>
              </div>
            ) : null}
            <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-2">
              {list.map((factory) => (
                <div key={factory.id} className="flex min-w-0 flex-col gap-2">
                  <FactoryCard
                    factory={factory}
                    runningRun={runningRuns[factory.id]}
                    busy={Boolean(busyIds[factory.id])}
                    onOpen={openFactory}
                    onRun={(item) => void startRun(item)}
                    onStop={(item, runId) => void stopRun(item, runId)}
                  />
                  {actionErrors[factory.id] ? (
                    <p role="alert" className="text-body-small text-danger">{actionErrors[factory.id]}</p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <FactoryDialog
        open={dialogOpen}
        saving={creating}
        error={createError}
        onClose={() => {
          if (!creating) setDialogOpen(false);
        }}
        onSubmit={handleCreate}
      />
    </div>
  );
}

export function SoftwareFactoryView() {
  return (
    <CloudConnectionGate>
      <SoftwareFactoryContent />
    </CloudConnectionGate>
  );
}

export default SoftwareFactoryView;
