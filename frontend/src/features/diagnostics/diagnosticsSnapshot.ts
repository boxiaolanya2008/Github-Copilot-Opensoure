import { DIAGNOSTICS_COMMANDS } from '@shared/domain/diagnostics';
import { wsInvoke } from '@/protocol/client';
import { showToast } from '@/stores/notificationStore';

const REVEAL_DELAY_MS = 2500;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function describeSaveError(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string' && err.trim().length > 0) return err;
  return 'Could not save the diagnostics snapshot.';
}

export async function saveDiagnosticsSnapshot(kind: string, contents: string): Promise<string | null> {
  try {
    const result = await wsInvoke<{ path: string }>(DIAGNOSTICS_COMMANDS.saveDiagnosticsSnapshot, { kind, contents });
    showToast({
      title: 'Diagnostics saved',
      description: result.path,
      type: 'success',
      announceAssertive: true,
    });
    await wait(REVEAL_DELAY_MS);
    return result.path;
  } catch (err) {
    showToast({
      title: "Couldn't save diagnostics",
      description: describeSaveError(err),
      type: 'error',
    });
    return null;
  }
}
