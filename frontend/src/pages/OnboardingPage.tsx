import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  GITHUB_DOTCOM_HOST,
  ONBOARDING_COMPLETED_AT_SETTING_KEY,
  ONBOARDING_COMPLETED_SETTING_KEY,
  ONBOARDING_STORAGE_KEY,
  classifyHost,
  type Account,
} from '@shared/domain/accounts';
import { invoke, rpcErrorMessage } from '@/lib/transport';
import {
  clearAccountError,
  loadAccounts,
  resetSignIn,
  startSignIn,
  switchAccount,
  useAccountStore,
} from '@/stores/accountStore';
import {
  AccountSettingsView,
  AccountSwitcherMenu,
  AddAccountDialog,
  type EnterpriseTargetKind,
} from '@/features/auth';
import {
  HolographicMona,
  OnboardingCompleteStep,
  OnboardingEnterpriseStep,
  OnboardingProgress,
  OnboardingRepositoriesStep,
  OnboardingSignInStep,
  OnboardingWaveCanvas,
  OnboardingWelcomeStep,
  WordReveal,
  sampleRepositoriesByIds,
  type OnboardingTrackStep,
  type WelcomeSignInTarget,
  type WordRevealSegment,
} from '@/features/onboarding';

type OnboardingStep = 'welcome' | 'enterprise' | 'sign-in' | 'repositories' | 'complete';

const HERO_SEGMENTS: WordRevealSegment[] = [
  { text: 'GitHub Copilot is the fastest way from idea to done.' },
];

function trackStepFor(step: OnboardingStep): OnboardingTrackStep {
  if (step === 'enterprise' || step === 'sign-in') return 'sign-in';
  return step;
}

export default function OnboardingPage() {
  const navigate = useNavigate();
  const accounts = useAccountStore((state) => state.accounts);
  const activeAccountId = useAccountStore((state) => state.activeAccountId);
  const loaded = useAccountStore((state) => state.loaded);
  const signIn = useAccountStore((state) => state.signIn);
  const accountError = useAccountStore((state) => state.error);

  const [step, setStep] = useState<OnboardingStep>('welcome');
  const [enterpriseKind, setEnterpriseKind] = useState<EnterpriseTargetKind>('enterprise-cloud');
  const [selectedRepositoryIds, setSelectedRepositoryIds] = useState<string[]>([]);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [accountsModalOpen, setAccountsModalOpen] = useState(false);
  const startingRef = useRef(false);

  const activeAccount =
    accounts.find((account) => account.id === activeAccountId) ??
    accounts.find((account) => account.isDefault) ??
    accounts[0] ??
    null;

  useEffect(() => {
    void loadAccounts();
    return () => {
      resetSignIn();
    };
  }, []);

  const finishOnboarding = useCallback(async (): Promise<void> => {
    if (finishing) return;
    setFinishing(true);
    setFinishError(null);
    try {
      await invoke('settings.update', { key: ONBOARDING_COMPLETED_SETTING_KEY, value: true });
      await invoke('settings.update', { key: ONBOARDING_COMPLETED_AT_SETTING_KEY, value: new Date().toISOString() });
      localStorage.setItem(ONBOARDING_STORAGE_KEY, 'true');
    } catch (err) {
      setFinishError(rpcErrorMessage(err));
      setFinishing(false);
      return;
    }
    setFinishing(false);
    navigate('/', { replace: true });
  }, [finishing, navigate]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (addDialogOpen) return;
      if (accountsModalOpen) {
        event.preventDefault();
        setAccountsModalOpen(false);
        return;
      }
      event.preventDefault();
      void finishOnboarding();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [addDialogOpen, accountsModalOpen, finishOnboarding]);

  const beginSignIn = useCallback(async (host: string): Promise<void> => {
    if (startingRef.current) return;
    startingRef.current = true;
    clearAccountError();
    setStep('sign-in');
    try {
      await startSignIn({ host, method: 'device-code' });
    } finally {
      startingRef.current = false;
    }
  }, []);

  function handleWelcomeSignIn(target: WelcomeSignInTarget): void {
    if (target === 'github') {
      void beginSignIn(GITHUB_DOTCOM_HOST);
      return;
    }
    setEnterpriseKind(target === 'enterprise-server' ? 'enterprise-server' : 'enterprise-cloud');
    setStep('enterprise');
  }

  async function handleContinueAs(account: Account): Promise<void> {
    await switchAccount(account.id);
    setStep('repositories');
  }

  function handleSignInBack(): void {
    clearAccountError();
    if (signIn && signIn.host !== GITHUB_DOTCOM_HOST && signIn.method === 'device-code') {
      setEnterpriseKind(classifyHost(signIn.host) === 'enterprise-cloud' ? 'enterprise-cloud' : 'enterprise-server');
      setStep('enterprise');
      return;
    }
    setStep('welcome');
  }

  const selectedRepositories = sampleRepositoriesByIds(selectedRepositoryIds);

  return (
    <div className="onboarding-root">
      <header className="onboarding-topbar">
        <div className="onboarding-brand">
          <HolographicMona size="sm" />
          <span>Copilot</span>
        </div>
        <div className="onboarding-topbar-actions">
          {accounts.length > 0 && (
            <AccountSwitcherMenu
              onAddAccount={() => setAddDialogOpen(true)}
              onManageAccounts={() => setAccountsModalOpen(true)}
            />
          )}
          {step !== 'complete' && (
            <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => void finishOnboarding()}>
              Skip setup
            </button>
          )}
        </div>
      </header>

      <main className="onboarding-main">
        <aside className="onboarding-hero">
          <div className="onboarding-hero-art">
            <OnboardingWaveCanvas animate />
          </div>
          <WordReveal className="onboarding-hero-title" segments={HERO_SEGMENTS} baseDelay={120} wordDelay={55} />
          <p className="onboarding-hero-subtitle">
            Run sessions in parallel, track your progress, and keep your work moving.
          </p>
          <OnboardingProgress current={trackStepFor(step)} />
        </aside>

        <section className="onboarding-content" aria-live="polite">
          {step === 'welcome' && (
            <OnboardingWelcomeStep
              activeAccount={activeAccount}
              busy={!loaded && !accountError}
              error={accountError}
              onContinueAs={(account) => void handleContinueAs(account)}
              onSignIn={handleWelcomeSignIn}
            />
          )}

          {step === 'enterprise' && (
            <OnboardingEnterpriseStep
              key={enterpriseKind}
              kind={enterpriseKind}
              busy={false}
              serverError={null}
              onKindChange={setEnterpriseKind}
              onSubmit={(host) => void beginSignIn(host)}
              onBack={() => setStep('welcome')}
            />
          )}

          {step === 'sign-in' && (
            <OnboardingSignInStep
              flow={signIn}
              onDone={() => setStep('repositories')}
              onBack={handleSignInBack}
            />
          )}

          {step === 'repositories' && (
            <OnboardingRepositoriesStep
              account={activeAccount}
              selectedIds={selectedRepositoryIds}
              onChange={setSelectedRepositoryIds}
              onContinue={() => setStep('complete')}
              onSkip={() => {
                setSelectedRepositoryIds([]);
                setStep('complete');
              }}
              onBack={() => setStep('welcome')}
            />
          )}

          {step === 'complete' && (
            <OnboardingCompleteStep
              account={activeAccount}
              selectedRepositories={selectedRepositories}
              finishing={finishing}
              error={finishError}
              onFinish={() => void finishOnboarding()}
              onBack={() => setStep('repositories')}
            />
          )}
        </section>
      </main>

      <AddAccountDialog open={addDialogOpen} onClose={() => setAddDialogOpen(false)} />

      {accountsModalOpen && (
        <div
          className="ui-dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setAccountsModalOpen(false);
          }}
        >
          <div className="ui-dialog onboarding-accounts-dialog" role="dialog" aria-modal="true" aria-label="Manage accounts">
            <header className="ui-dialog-header">
              <h2>Manage accounts</h2>
              <button type="button" className="ui-icon-btn" aria-label="Close" onClick={() => setAccountsModalOpen(false)}>
                ×
              </button>
            </header>
            <div className="ui-dialog-body">
              <AccountSettingsView />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
