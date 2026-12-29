import { showToast } from '@/stores/notificationStore';

const activePrompts = new Map<string, string>();

export function promptExperimentRestart(experimentId: string, experimentName: string): void {
  if (activePrompts.has(experimentId)) return;
  const toastId = showToast({
    title: 'Restart to apply',
    description: `${experimentName} takes effect after restarting the app.`,
    type: 'default',
    timeout: 0,
    onClose: () => {
      if (activePrompts.get(experimentId) === toastId) activePrompts.delete(experimentId);
    },
    action: {
      label: 'Restart now',
      onClick: () => {
        try {
          window.location.reload();
        } catch {
          showToast({
            title: 'Restart failed',
            description: 'Please restart the app manually.',
            type: 'error',
          });
        }
      },
    },
  });
  activePrompts.set(experimentId, toastId);
}
