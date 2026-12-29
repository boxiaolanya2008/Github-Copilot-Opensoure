import { useEffect, useState } from 'react';
import { wsInvoke } from '@/protocol/client';
import { ACCOUNT_COMMANDS, type AzureCliAccount } from '@shared/domain/accounts';

export interface AzureCliSetupState {
  account: AzureCliAccount | undefined;
  warning: string | undefined;
  pending: boolean;
}

interface ResolveAzureCliResult {
  account?: AzureCliAccount;
  warning?: string;
}

export function useAzureCliAccountSetup(baseUrl: string, enabled: boolean, providerId: string): AzureCliSetupState {
  const [key, setKey] = useState({ baseUrl, enabled, providerId });
  const [result, setResult] = useState<ResolveAzureCliResult | null>(null);

  if (key.baseUrl !== baseUrl || key.enabled !== enabled || key.providerId !== providerId) {
    setKey({ baseUrl, enabled, providerId });
    setResult(null);
  }

  const settled = result !== null;

  useEffect(() => {
    if (settled || !key.enabled || !key.baseUrl) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      wsInvoke<AzureCliAccount>(ACCOUNT_COMMANDS.resolveAzureCliAccount, { base_url: key.baseUrl }, {
        timeoutMs: 90000,
        queueIfDisconnected: false,
        signal: controller.signal,
      }).then(
        (account) => {
          if (!controller.signal.aborted) setResult({ account });
        },
        (error: unknown) => {
          if (!controller.signal.aborted) {
            setResult({ warning: error instanceof Error ? error.message : String(error) });
          }
        },
      );
    }, 800);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [settled, key]);

  const account = enabled ? result?.account : undefined;
  const warning = enabled ? result?.warning : undefined;
  const pending = enabled && Boolean(baseUrl) && result === null;
  return { account, warning, pending };
}
