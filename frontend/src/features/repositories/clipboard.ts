import { showToast } from '@/stores/notificationStore';

export interface CopyMessages {
  success: string;
  failure: string;
}

export async function copyTextToClipboard(text: string, messages: CopyMessages): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
  } catch (error) {
    showToast({
      title: messages.failure,
      description: error instanceof Error ? error.message : String(error),
      type: 'error',
    });
    return false;
  }
  showToast({ title: messages.success, type: 'success' });
  return true;
}
