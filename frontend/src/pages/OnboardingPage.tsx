import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { AnimationEvent, FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { wsInvoke } from '@/protocol/client';
import {
  accountStore,
  bindAccountEvents,
  requestAccountLogin,
  requestAccountsList,
  requestCancelLogin,
  requestLogoutGithub,
  useAccountStore,
} from '@/stores/accountStore';
import { useDeviceLoginPolling } from '@/features/auth/useDeviceLoginPolling';
import { openExternalUrl } from '@/features/auth/openExternalUrl';
import { Button } from '@/features/auth/Button';
import { ArrowUpRightIcon, CautionIcon, CheckIcon, CopyIcon, FolderIcon, SpinnerIcon } from '@/features/auth/icons';
import { InvalidProtocolError, InvalidUrlError, isGitHubComAddress, validateEnterpriseCloudUrl } from '@/features/auth/enterpriseUrl';
import { claimBrowserOpenedOnce, useAutoCopyStatus, useCopyFeedback } from '@/features/auth/AccountDeviceCodeView';
import { OnboardingWaveCanvas } from '@/features/onboarding/OnboardingWaveCanvas';
import { WordReveal } from '@/features/onboarding/WordReveal';
import { onboardingStore } from '@/features/onboarding/onboardingStore';
import { isOnboardingResetRequested } from '@/features/onboarding/onboardingRouting';
import { CloudBrowserLogin } from '@/features/cloudAuth/CloudBrowserLogin';
import { GitHubBrowserLogin } from '@/features/auth/GitHubBrowserLogin';
import { ACCOUNT_COMMANDS, pickDefaultGitHubAccount, type Account } from '@shared/domain/accounts';

type OnboardingStep =
  | 'welcome'
  | 'enterprise'
  | 'authorize'
  | 'repositories'
  | 'health-check'
  | 'missing-features'
  | 'missing-subscription'
  | 'complete';

const VALID_STEPS: OnboardingStep[] = [
  'welcome',
  'enterprise',
  'authorize',
  'repositories',
  'health-check',
  'missing-features',
  'missing-subscription',
  'complete',
];

const MOD_KEY_LABEL = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? 'Mod' : 'Ctrl';

function resolveInitialStep(queryStep: string | null, search: string): OnboardingStep {
  if (isOnboardingResetRequested(search)) return 'welcome';
  if (queryStep && (VALID_STEPS as string[]).includes(queryStep)) return queryStep as OnboardingStep;
  return 'welcome';
}

export default function OnboardingPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const accounts = useAccountStore((state) => state.accounts);
  const isAuthenticated = useAccountStore((state) => state.isAuthenticated);
  const isAuthenticating = useAccountStore((state) => state.isAuthenticating);
  const userCode = useAccountStore((state) => state.userCode);
  const verificationUri = useAccountStore((state) => state.verificationUri);
  const authError = useAccountStore((state) => state.authError);
  const [step, setStep] = useState<OnboardingStep>(() =>
    resolveInitialStep(searchParams.get('step'), searchParams.toString()),
  );
  const [headlineRevealed, setHeadlineRevealed] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [pendingHost, setPendingHost] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);
  const search = searchParams.toString();
  const sawUserCodeRef = useRef(false);
  const advancedRef = useRef(false);
  const finalizedRef = useRef(false);

  useEffect(() => {
    const unbind = bindAccountEvents();
    void requestAccountsList().catch(() => {});
    return unbind;
  }, []);

  useEffect(() => {
    if (isOnboardingResetRequested(search)) {
      onboardingStore.getState().resetOnboarding();
      finalizedRef.current = false;
      setCompleting(false);
      setStep('welcome');
      return;
    }
    const queryStep = new URLSearchParams(search).get('step');
    if (queryStep && (VALID_STEPS as string[]).includes(queryStep)) {
      finalizedRef.current = false;
      setCompleting(false);
      setStep(queryStep as OnboardingStep);
    }
  }, [search]);

  useEffect(
    () => () => {
      if (accountStore.getState().isAuthenticating) {
        void requestCancelLogin().catch(() => {});
        accountStore.getState().clearAuthFlow();
      }
    },
    [],
  );

  useEffect(() => {
    if (step === 'complete') setCompleting(true);
  }, [step]);

  const finalizeOnboarding = useCallback(() => {
    if (finalizedRef.current) return;
    finalizedRef.current = true;
    onboardingStore.getState().completeOnboarding();
    navigate('/', { replace: true });
  }, [navigate]);

  useEffect(() => {
    if (!completing) return;
    const timer = setTimeout(finalizeOnboarding, 520);
    return () => clearTimeout(timer);
  }, [completing, finalizeOnboarding]);

  const finishOnboarding = useCallback(() => {
    setCompleting(true);
  }, []);

  const goTo = useCallback((next: OnboardingStep) => {
    setStep(next);
  }, []);

  const advanceAfterAuth = useCallback(
    (delayMs = 1200) => {
      const timer = setTimeout(() => {
        const defaultAccount = pickDefaultGitHubAccount(accountStore.getState().accounts);
        if (defaultAccount && defaultAccount.copilotAccess === false) {
          goTo('missing-subscription');
        } else if (defaultAccount && defaultAccount.copilotCapable === false) {
          goTo('missing-features');
        } else {
          goTo('repositories');
        }
      }, delayMs);
      return () => clearTimeout(timer);
    },
    [goTo],
  );

  const handleBrowserSignedIn = useCallback(() => {
    accountStore.getState().clearAuthFlow();
    void requestAccountsList().catch(() => {});
    goTo('repositories');
  }, [goTo]);

  const enterAuthorize = useCallback(
    (host?: string) => {
      accountStore.getState().clearAuthFlow();
      accountStore.getState().startAccountAuthenticating(undefined, null);
      sawUserCodeRef.current = false;
      advancedRef.current = false;
      setAuthorized(false);
      setPendingHost(host ?? null);
      goTo('authorize');
      void requestAccountLogin('github', host).catch((caught: unknown) => {
        const message = caught instanceof Error ? caught.message : String(caught);
        accountStore.getState().setAuthError(message);
      });
    },
    [goTo],
  );

  const cancelAuthorize = useCallback(() => {
    void requestCancelLogin().catch(() => {});
    accountStore.getState().clearAuthFlow();
    sawUserCodeRef.current = false;
    setAuthorized(false);
    setPendingHost(null);
    setStep('welcome');
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        onboardingStore.getState().completeOnboarding();
        navigate('/', { replace: true });
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key === 'd') {
        event.preventDefault();
        event.stopImmediatePropagation();
        enterAuthorize();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key === 'e') {
        event.preventDefault();
        event.stopImmediatePropagation();
        setStep('enterprise');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate, enterAuthorize]);

  useEffect(() => {
    if (step !== 'authorize') return;
    if (userCode) sawUserCodeRef.current = true;
    if (sawUserCodeRef.current && !isAuthenticating && isAuthenticated && !userCode) {
      setAuthorized(true);
    }
  }, [step, userCode, isAuthenticating, isAuthenticated]);

  useEffect(() => {
    if (!authorized || step !== 'authorize' || advancedRef.current) return;
    const cancel = advanceAfterAuth(1200);
    const timer = setTimeout(() => {
      advancedRef.current = true;
    }, 1200);
    return () => {
      cancel();
      clearTimeout(timer);
    };
  }, [authorized, step, advanceAfterAuth]);

  const headerVisible =
    step === 'welcome' ||
    step === 'enterprise' ||
    step === 'authorize' ||
    step === 'health-check' ||
    step === 'missing-features' ||
    step === 'missing-subscription';

  const stageClass = completing ? 'animate-onboarding-completion-out' : 'animate-onboarding-step-in';

  const handleStageAnimationEnd = (event: AnimationEvent<HTMLDivElement>) => {
    if (!completing || event.target !== event.currentTarget) return;
    if (event.animationName.includes('onboarding-completion-out')) finalizeOnboarding();
  };

  const githubAccount = pickDefaultGitHubAccount(accounts);
  const hostLabel = pendingHost ?? 'GitHub.com';
  const enterpriseShortcut = 'Mod+e';
  const shortcutLabel = `, ${MOD_KEY_LABEL} + d`;
  const errorBanner = authError && step !== 'welcome' && step !== 'enterprise' ? authError : null;

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-default text-default" data-testid="onboarding">
      <div className="h-[52px] w-full shrink-0 z-[60]" data-tauri-drag-region="" />
      <div className="flex flex-1 items-start justify-center overflow-y-auto overflow-x-hidden px-9">
        <div
          className={`w-full pt-4 pb-34 opacity-0 animate-[fade-in_700ms_ease-out_forwards] md:pt-[min(10vh,90px)] md:pb-18 lg:pt-[min(12vh,120px)] ${
            step === 'repositories' ? 'max-w-[1200px]' : 'max-w-[654px]'
          }`}
        >
          {headerVisible && (
            <div className="mb-4 md:mb-6 opacity-0 animate-onboarding-word-reveal">
              <OnboardingWaveCanvas animate={step === 'welcome'} className="size-8 md:size-12" />
            </div>
          )}
          <div
            key={step}
            className={`${stageClass}${completing ? ' pointer-events-none' : ''}`}
            onAnimationEnd={handleStageAnimationEnd}
            aria-busy={completing || undefined}
          >
            {step === 'welcome' && (
              <WelcomeStep
                account={githubAccount}
                onContinueAsUser={() => {
                  accountStore.getState().clearAuthFlow();
                  goTo('repositories');
                }}
                onSignIn={() => enterAuthorize()}
                onEnterpriseSignIn={() => goTo('enterprise')}
                onSignedIn={handleBrowserSignedIn}
                onHeadlineRevealed={() => setHeadlineRevealed(true)}
                headlineRevealed={headlineRevealed}
                shortcutLabel={shortcutLabel}
                enterpriseShortcut={enterpriseShortcut}
              />
            )}
            {step === 'enterprise' && (
              <EnterpriseStep
                onBack={() => goTo('welcome')}
                onHeadlineRevealed={() => setHeadlineRevealed(true)}
                onStartDeviceAuth={(host) => {
                  enterAuthorize(host);
                }}
              />
            )}
            {step === 'authorize' && (
              <AuthorizeStep
                hostLabel={hostLabel}
                deviceCode={userCode ?? undefined}
                verificationUri={verificationUri ?? undefined}
                authorized={authorized}
                requestFailed={Boolean(authError) && !userCode}
                onCancel={cancelAuthorize}
                onRetry={() => enterAuthorize(pendingHost ?? undefined)}
                onOpenBrowser={() => {
                  const target = verificationUri ?? accountStore.getState().verificationUri;
                  if (target) void openExternalUrl(target).catch(() => {});
                }}
                onHeadlineRevealed={() => setHeadlineRevealed(true)}
                headlineRevealed={headlineRevealed}
              />
            )}
            {step === 'repositories' && (
              <RepositoriesStep
                isSignedIn={Boolean(githubAccount)}
                onContinue={() => finishOnboarding()}
                onSkip={() => finishOnboarding()}
                onRunHealthCheck={() => goTo('health-check')}
                onUseDifferentAccount={() => enterAuthorize()}
                onHeadlineRevealed={() => setHeadlineRevealed(true)}
              />
            )}
            {step === 'health-check' && (
              <HealthCheckStep
                onBack={() => {
                  setStep('repositories');
                }}
                onContinue={() => finishOnboarding()}
                onHeadlineRevealed={() => setHeadlineRevealed(true)}
                headlineRevealed={headlineRevealed}
              />
            )}
            {step === 'missing-features' && (
              <MissingFeaturesStep
                onHeadlineRevealed={() => setHeadlineRevealed(true)}
                headlineRevealed={headlineRevealed}
                onSignOut={() => {
                  void requestLogoutGithub()
                    .catch(() => {})
                    .finally(() => setStep('welcome'));
                }}
              />
            )}
            {step === 'missing-subscription' && (
              <MissingSubscriptionStep
                onHeadlineRevealed={() => setHeadlineRevealed(true)}
                headlineRevealed={headlineRevealed}
                onSignOut={() => {
                  void requestLogoutGithub()
                    .catch(() => {})
                    .finally(() => setStep('welcome'));
                }}
              />
            )}
          </div>
        </div>
      </div>
      {errorBanner && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 rounded-medium border border-danger-muted bg-danger-muted px-4 py-2 text-body-ui text-default flex items-center gap-3">
          <span>{errorBanner}</span>
          {step !== 'health-check' && (
            <button
              type="button"
              onClick={() => goTo('health-check')}
              className="show-underlines-target shrink-0 text-body-ui font-medium underline-offset-2 cursor-pointer bg-transparent border-none p-0 hover:underline hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
            >
              Run health check
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const BUTTON_MOBILE_CLASS =
  'max-md:h-8 max-md:px-3 max-md:text-body-ui md:[&>[data-component=content]]:auto-cols-auto';

const HEADLINE_CLASS =
  'font-[family-name:var(--font-sans-display)] text-title-medium leading-[32px] lg:text-title-large lg:leading-[44px] font-medium tracking-[-0.5px]';

function WelcomeStep({
  account,
  onContinueAsUser,
  onSignIn,
  onEnterpriseSignIn,
  onSignedIn,
  onHeadlineRevealed,
  headlineRevealed,
  shortcutLabel,
  enterpriseShortcut,
}: {
  account: Account | undefined;
  onContinueAsUser: () => void;
  onSignIn: () => void;
  onEnterpriseSignIn: () => void;
  onSignedIn: () => void;
  onHeadlineRevealed: () => void;
  headlineRevealed: boolean;
  shortcutLabel: string;
  enterpriseShortcut: string;
}) {
  const descriptionId = useId();
  const segments = [
    { text: 'GitHub', className: 'text-default font-medium' },
    { text: ', the fastest way from idea to done. Run sessions in parallel, track your progress, and keep your work moving.', className: 'text-muted' },
  ];
  const isSignedIn = Boolean(account);
  const note = isSignedIn
    ? 'Signing in with a different account opens your default browser.'
    : 'Sign-in opens your default browser.';

  return (
    <div className="flex flex-col gap-4 md:gap-6 max-w-[654px]">
      <p aria-hidden="true" className={HEADLINE_CLASS}>
        <WordReveal wordDelay={40} baseDelay={1000} onComplete={onHeadlineRevealed}>
          {segments}
        </WordReveal>
      </p>
      <div className={`flex flex-col gap-3 self-start w-full ${headlineRevealed ? 'opacity-0 animate-onboarding-cta-reveal' : 'opacity-0'}`}>
        {isSignedIn && account ? (
          <>
            <div className="flex items-center gap-3 max-md:flex-col max-md:items-stretch">
              <Button
                variant="primary"
                size="large"
                onClick={onContinueAsUser}
                className={BUTTON_MOBILE_CLASS}
                aria-label={`Continue as @${account.login || '…'}${shortcutLabel}`}
              >
                <span className="flex items-center gap-2">
                  {account.avatarUrl && <img src={account.avatarUrl} alt="" className="size-5 rounded-full" />}
                  Continue as @{account.login || '…'}
                </span>
              </Button>
              <Button
                variant="default"
                size="large"
                onClick={onSignIn}
                className={BUTTON_MOBILE_CLASS}
                aria-label={`Use a different account, Mod + d. Opens in a new browser tab.`}
                aria-describedby={descriptionId}
                trailingVisual={<ArrowUpRightIcon size={16} />}
              >
                Use a different account
              </Button>
            </div>
            <p className="text-body-ui text-muted">
              Or{' '}
              <button
                type="button"
                onClick={onEnterpriseSignIn}
                className="show-underlines-target text-body-ui text-default underline-offset-2 cursor-pointer hover:underline hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default bg-transparent border-none p-0"
              >
                sign in with GitHub Enterprise Cloud (*.ghe.com)
              </button>
            </p>
            <p id={descriptionId} className="text-body-ui text-muted">
              {note} Authorize the app there, then return here to continue.
            </p>
            <div className="border-t border-muted pt-4 flex flex-col gap-4">
              <GitHubBrowserLogin onSignedIn={onSignedIn} />
              <CloudBrowserLogin onSignedIn={onSignedIn} />
            </div>
          </>
        ) : (
          <>
            <GitHubBrowserLogin onSignedIn={onSignedIn} />
            <p id={descriptionId} className="text-body-ui text-muted">
              {note} Authorize the app there, then return here to continue.
            </p>
            <div className="border-t border-muted pt-4 flex flex-col gap-4">
              <div className="flex items-center gap-3 max-md:flex-col max-md:items-stretch">
                <Button
                  variant="default"
                  size="large"
                  onClick={onSignIn}
                  className={BUTTON_MOBILE_CLASS}
                  aria-label="Sign in to GitHub, Mod + d. Opens in a new browser tab."
                  aria-describedby={descriptionId}
                  trailingVisual={<ArrowUpRightIcon size={16} />}
                >
                  Sign in to GitHub
                </Button>
                <Button
                  variant="default"
                  size="large"
                  onClick={onEnterpriseSignIn}
                  className={BUTTON_MOBILE_CLASS}
                  aria-label={`Sign in to GitHub Enterprise Cloud (*.ghe.com), ${MOD_KEY_LABEL} + e`}
                  data-shortcut={enterpriseShortcut}
                >
                  Sign in to GitHub Enterprise Cloud (*.ghe.com)
                </Button>
              </div>
              <CloudBrowserLogin onSignedIn={onSignedIn} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function EnterpriseStep({
  onBack,
  onStartDeviceAuth,
  onHeadlineRevealed,
}: {
  onBack: () => void;
  onStartDeviceAuth: (host: string) => void;
  onHeadlineRevealed: () => void;
}) {
  const [address, setAddress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [blurError, setBlurError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const headlineSegments = [
    { text: 'Enter your server address', className: 'text-default font-medium' },
    { text: ' to connect your GitHub Enterprise Cloud account.', className: 'text-muted' },
  ];

  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    },
    [],
  );

  const validateField = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      setBlurError(null);
      return;
    }
    try {
      validateEnterpriseCloudUrl(trimmed);
      setBlurError(null);
    } catch (caught) {
      if (caught instanceof InvalidUrlError || caught instanceof InvalidProtocolError) setBlurError(caught.message);
      else setBlurError('Please enter a valid URL');
    }
  };

  const validateForSubmit = (value: string): string | null => {
    if (value.trim().length === 0) return 'Please enter a server address';
    try {
      validateEnterpriseCloudUrl(value);
      return null;
    } catch (caught) {
      if (caught instanceof InvalidUrlError || caught instanceof InvalidProtocolError) return caught.message;
      return 'An unexpected error occurred. Please try again.';
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setError(null);
    const validationError = validateForSubmit(address);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (isGitHubComAddress(address)) {
      setError('To sign in to GitHub.com, use the regular sign-in flow instead of GitHub Enterprise Cloud.');
      return;
    }
    const normalized = validateEnterpriseCloudUrl(address);
    onStartDeviceAuth(new URL(normalized).host);
  };

  const invalid = Boolean(error) || Boolean(blurError);
  const empty = address.trim().length === 0;

  return (
    <div className="flex flex-col gap-4 md:gap-6 max-w-[654px]">
      <p aria-hidden="true" className={HEADLINE_CLASS}>
        <WordReveal wordDelay={50} baseDelay={200} onComplete={onHeadlineRevealed}>
          {headlineSegments}
        </WordReveal>
      </p>
      <div className={`flex flex-col gap-4 ${invalid ? '' : ''}`}>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <input
              id="onboarding-enterprise-address"
              type="url"
              value={address}
              onChange={(event) => {
                const value = event.target.value;
                setAddress(value);
                if (blurError) setBlurError(null);
                if (error) setError(null);
                if (debounceRef.current) clearTimeout(debounceRef.current);
                debounceRef.current = setTimeout(() => validateField(value), 1800);
              }}
              onBlur={(event) => {
                if (debounceRef.current) clearTimeout(debounceRef.current);
                validateField(event.target.value);
              }}
              placeholder="https://example.ghe.com"
              spellCheck={false}
              aria-labelledby="headline-enterprise"
              aria-required="true"
              aria-invalid={invalid}
              aria-describedby={error ? 'onboarding-enterprise-url-error' : blurError ? 'onboarding-enterprise-url-blur-error' : undefined}
              className="w-full rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
            />
            <p id="headline-enterprise" className="sr-only">
              Enter your server address to connect your GitHub Enterprise Cloud account.
            </p>
            {error && (
              <p id="onboarding-enterprise-url-error" className="text-body-small text-danger">
                Error: {error}
              </p>
            )}
            {blurError && !error && (
              <output id="onboarding-enterprise-url-blur-error" className="text-body-small text-danger" aria-live="polite" aria-atomic="true">
                Error: {blurError}
              </output>
            )}
            <div aria-live="assertive" className="sr-only" data-testid="onboarding-enterprise-url-announcer" />
          </div>
          <div className="flex items-center gap-3 self-start">
            <Button
              type="submit"
              variant="primary"
              size="large"
              aria-disabled={empty || undefined}
              className={BUTTON_MOBILE_CLASS}
              aria-label="Continue, Enter"
            >
              Continue
            </Button>
            <Button variant="default" size="large" onClick={onBack} className={BUTTON_MOBILE_CLASS} aria-label="Cancel">
              Cancel
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

const WAITING_TIMEOUT_MS = 120000;
const OPEN_DELAY_MS = 250;
const CODE_JITTER_MS = 50;
const CODE_JITTER_STEPS = 8;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789';
const PLACEHOLDER_CODE = '---------';

function randomCode(): string {
  const char = () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return `${char()}${char()}${char()}${char()}-${char()}${char()}${char()}${char()}`;
}

function useCodeJitter(finalCode: string | undefined): { display: string; settled: boolean } {
  const [display, setDisplay] = useState(PLACEHOLDER_CODE);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (!finalCode) {
      setDisplay(PLACEHOLDER_CODE);
      setSettled(false);
      return;
    }
    let steps = 0;
    const interval = setInterval(() => {
      steps += 1;
      if (steps >= CODE_JITTER_STEPS) {
        clearInterval(interval);
        setDisplay(finalCode);
        setSettled(true);
        return;
      }
      setDisplay(randomCode());
    }, CODE_JITTER_MS);
    return () => clearInterval(interval);
  }, [finalCode]);

  return { display, settled };
}

function useWaitingFlag(active: boolean, delayMs: number): boolean {
  const [flag, setFlag] = useState(false);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setFlag(true), delayMs);
    return () => clearTimeout(timer);
  }, [active, delayMs]);
  return active && flag;
}

function openInBrowser(verificationUri: string | undefined): void {
  if (!verificationUri) return;
  void openExternalUrl(verificationUri).catch(() => {
    window.open(verificationUri, '_blank', 'noopener,noreferrer');
  });
}

function AuthorizeStep({
  hostLabel,
  deviceCode,
  verificationUri,
  authorized,
  requestFailed,
  onCancel,
  onRetry,
  onOpenBrowser,
  onHeadlineRevealed,
  headlineRevealed,
}: {
  hostLabel: string;
  deviceCode: string | undefined;
  verificationUri: string | undefined;
  authorized: boolean;
  requestFailed: boolean;
  onCancel: () => void;
  onRetry: () => void;
  onOpenBrowser: () => void;
  onHeadlineRevealed: () => void;
  headlineRevealed: boolean;
}) {
  const descriptionId = useId();
  const { display, settled } = useCodeJitter(deviceCode);
  const { copied, handleCopy } = useCopyFeedback(deviceCode);
  const { copied: linkCopied, handleCopy: handleCopyLink } = useCopyFeedback(verificationUri);
  const { autoCopyStatus } = useAutoCopyStatus(deviceCode);
  const [stage, setStage] = useState<'copying' | 'copied' | 'opening' | 'opened' | 'waiting'>('copying');
  const [browserReadyCode, setBrowserReadyCode] = useState<string | undefined>(undefined);

  useDeviceLoginPolling(Boolean(deviceCode));

  const autoStartRef = useRef(false);

  useEffect(() => {
    if (autoStartRef.current) return;
    autoStartRef.current = true;
    const state = accountStore.getState();
    if (!state.userCode && !state.isAuthenticating && !state.authError) onRetry();
  }, []);

  useEffect(() => {
    if (!deviceCode) return;
    setStage('copying');
    setBrowserReadyCode(undefined);
    const toCopied = setTimeout(() => setStage('copied'), 800);
    const toOpening = setTimeout(() => setStage('opening'), 1600);
    const ready = setTimeout(() => setBrowserReadyCode(deviceCode), 2500);
    return () => {
      clearTimeout(toCopied);
      clearTimeout(toOpening);
      clearTimeout(ready);
    };
  }, [deviceCode]);

  useEffect(() => {
    if (stage !== 'opening' || browserReadyCode !== deviceCode || autoCopyStatus === 'pending') return;
    const timer = setTimeout(() => {
      setStage('opened');
      if (claimBrowserOpenedOnce(deviceCode)) onOpenBrowser();
    }, OPEN_DELAY_MS);
    return () => clearTimeout(timer);
  }, [autoCopyStatus, browserReadyCode, deviceCode, stage, onOpenBrowser]);

  useEffect(() => {
    if (stage !== 'opened') return;
    const timer = setTimeout(() => setStage('waiting'), 400);
    return () => clearTimeout(timer);
  }, [stage]);

  const waitingTooLong = useWaitingFlag(stage === 'waiting' && !authorized && !onRetry, WAITING_TIMEOUT_MS);
  const showWaiting = (stage === 'waiting' || stage === 'opened') && !onRetry;
  const showActions = (stage === 'waiting' && !authorized && !onRetry) || requestFailed || Boolean(onRetry);
  const headlineKey = stage === 'waiting' || authorized ? 'authorize' : 'opening';
  const headlineSegments =
    stage === 'waiting' || authorized
      ? [
          { text: 'Authorize the app in your browser', className: 'text-default font-medium' },
          { text: ' using this code.', className: 'text-muted' },
        ]
      : [
          { text: `Opening ${hostLabel}`, className: 'text-default font-medium' },
          { text: ' in your browser to authorize...', className: 'text-muted' },
        ];

  const copyStatusIcon =
    stage === 'copying' || autoCopyStatus === 'pending' ? (
      <SpinnerIcon size={16} className="shrink-0" aria-hidden="true" />
    ) : autoCopyStatus === 'failed' ? (
      <CautionIcon size={16} className="shrink-0" />
    ) : (
      <CheckIcon size={16} className="text-muted shrink-0" />
    );
  const copyStatusText =
    stage === 'copying' || autoCopyStatus === 'pending'
      ? 'Copying code to clipboard...'
      : autoCopyStatus === 'failed'
        ? "Couldn't copy the code automatically"
        : 'Code copied to clipboard';

  return (
    <div className="flex flex-col gap-4 md:gap-6 max-w-[654px]">
      <div className="flex flex-col gap-2">
        <p aria-hidden="true" className={HEADLINE_CLASS}>
          <WordReveal key={headlineKey} wordDelay={60} baseDelay={100} onComplete={onHeadlineRevealed}>
            {headlineSegments}
          </WordReveal>
        </p>
        {!authorized && (
          <p id={descriptionId} className="text-body-medium text-muted opacity-0 animate-onboarding-cta-reveal [animation-delay:400ms]">
            Enter this code in your browser to authorize the app, then return here to continue.
          </p>
        )}
      </div>
      <div className="self-start opacity-0 animate-onboarding-cta-reveal [animation-delay:500ms]">
        <button
          type="button"
          onClick={() => void handleCopy()}
          disabled={!deviceCode}
          aria-label={`${deviceCode ?? PLACEHOLDER_CODE}. Copy device code to clipboard`}
          aria-describedby={authorized ? undefined : descriptionId}
          title={copied ? 'Copied!' : 'Copy to clipboard'}
          className="group inline-flex items-center gap-2 cursor-pointer rounded-medium px-3 pt-3 pb-1.5 -mx-3 -mt-3 -mb-1.5 transition-colors hover:bg-button-invisible-hover active:bg-button-invisible-active disabled:cursor-default disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
        >
          <span
            aria-hidden="true"
            className={`font-mono text-[24px] lg:text-[30px] leading-[1] font-medium tracking-[0.12em] lg:tracking-[0.16em] transition-colors duration-300 ${
              settled ? 'text-default' : 'text-muted'
            }`}
          >
            {display}
          </span>
          <span className="relative w-4 h-4 -translate-y-[4px]">
            <CheckIcon size={16} className={`absolute inset-0 text-default transition-opacity duration-200 ${copied ? 'opacity-100' : 'opacity-0'}`} />
            <CopyIcon size={16} className={`absolute inset-0 text-muted transition-opacity duration-200 ${copied ? 'opacity-0' : 'opacity-100'}`} />
          </span>
        </button>
      </div>
      <div className="flex flex-col gap-2 opacity-0 animate-onboarding-cta-reveal [animation-delay:600ms]">
        <div className="flex items-center gap-2 text-muted text-body-medium">
          {copyStatusIcon}
          <span>{copyStatusText}</span>
        </div>
        {stage !== 'copying' && (
          <div className="flex items-center gap-2 text-muted text-body-medium opacity-0 animate-onboarding-cta-reveal">
            {stage === 'copied' || stage === 'opening' ? (
              <SpinnerIcon size={16} className="shrink-0" aria-hidden="true" />
            ) : (
              <ArrowUpRightIcon size={16} className="shrink-0" />
            )}
            <span>{stage === 'copied' || stage === 'opening' ? `Opening ${hostLabel} in your browser...` : `Opened ${hostLabel} in your browser`}</span>
          </div>
        )}
        {showWaiting && (
          <div className="flex items-center gap-2 text-muted text-body-medium opacity-0 animate-onboarding-cta-reveal">
            {authorized ? (
              <CheckIcon size={16} className="text-muted shrink-0" />
            ) : waitingTooLong ? (
              <CautionIcon size={16} className="shrink-0" />
            ) : (
              <SpinnerIcon size={16} className="shrink-0" aria-hidden="true" />
            )}
            <span>
              {authorized ? (
                'Authorization complete'
              ) : waitingTooLong ? (
                <>
                  Issues with authorization?{' '}
                  <button
                    type="button"
                    onClick={onRetry}
                    className="cursor-pointer bg-transparent border-none p-0 text-body-medium text-muted hover:text-default transition-colors underline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                  >
                    Try again
                  </button>
                </>
              ) : (
                'Waiting for authorization...'
              )}
            </span>
          </div>
        )}
      </div>
      {showActions && (
        <div className="flex flex-wrap gap-3 items-center opacity-0 animate-onboarding-cta-reveal [animation-delay:500ms]">
          {onRetry && (
            <Button variant="primary" size="large" onClick={onRetry} className={BUTTON_MOBILE_CLASS}>
              Try again
            </Button>
          )}
          {stage === 'waiting' && !authorized && !onRetry && (
            <>
              <Button
                variant="primary"
                size="large"
                onClick={onOpenBrowser}
                className={BUTTON_MOBILE_CLASS}
                aria-label="Open browser, Mod + b. Opens in a new browser tab."
                aria-describedby={descriptionId}
                leadingVisual={<ArrowUpRightIcon size={16} />}
              >
                Open browser
              </Button>
              {verificationUri && (
                <Button variant="default" size="large" onClick={() => void handleCopyLink()} className={BUTTON_MOBILE_CLASS}>
                  <span className="flex items-center gap-1.5">
                    {linkCopied ? <CheckIcon size={16} /> : <CopyIcon size={16} />}
                    Copy link
                  </span>
                </Button>
              )}
            </>
          )}
          <Button variant="default" size="large" onClick={onCancel} className={BUTTON_MOBILE_CLASS} aria-label="Cancel, Escape">
            Cancel
          </Button>
        </div>
      )}
    </div>
  );
}

interface RepositoryRow {
  fullName: string;
  description: string;
  language: string;
  isPrivate: boolean;
}

function parseRepositoryRows(result: unknown): RepositoryRow[] {
  const list = Array.isArray(result)
    ? result
    : typeof result === 'object' && result !== null && Array.isArray((result as Record<string, unknown>).repositories)
      ? ((result as Record<string, unknown>).repositories as unknown[])
      : [];
  const rows: RepositoryRow[] = [];
  for (const item of list) {
    if (typeof item !== 'object' || item === null) continue;
    const raw = item as Record<string, unknown>;
    const name = typeof raw.name === 'string' ? raw.name : '';
    const owner = typeof raw.owner === 'string' ? raw.owner : '';
    const fullName = typeof raw.fullName === 'string' ? raw.fullName : owner && name ? `${owner}/${name}` : name;
    if (!fullName) continue;
    rows.push({
      fullName,
      description: typeof raw.description === 'string' ? raw.description : '',
      language: typeof raw.language === 'string' ? raw.language : '',
      isPrivate: raw.isPrivate === true,
    });
  }
  return rows;
}

function RepositoriesStep({
  isSignedIn,
  onContinue,
  onSkip,
  onRunHealthCheck,
  onUseDifferentAccount,
  onHeadlineRevealed,
}: {
  isSignedIn: boolean;
  onContinue: () => void;
  onSkip: () => void;
  onRunHealthCheck: () => void;
  onUseDifferentAccount: () => void;
  onHeadlineRevealed: () => void;
}) {
  const [cloneLocation, setCloneLocation] = useState('~/Copilot');
  const [repositories, setRepositories] = useState<RepositoryRow[]>([]);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const loadRepositories = useCallback(async () => {
    setLoadingRepos(true);
    setError(null);
    try {
      const result = await wsInvoke<unknown>('list_repositories', {}, { queueIfDisconnected: false });
      setRepositories(parseRepositoryRows(result));
    } catch (caught) {
      setRepositories([]);
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setLoadingRepos(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    wsInvoke<{ path?: string }>(ACCOUNT_COMMANDS.getStorageLocation, {}, { queueIfDisconnected: false })
      .then((result) => {
        if (cancelled) return;
        if (typeof result?.path === 'string' && result.path.length > 0) setCloneLocation(result.path);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    void loadRepositories();
  }, [loadRepositories]);

  useEffect(() => {
    const timer = setTimeout(onHeadlineRevealed, 900);
    return () => clearTimeout(timer);
  }, [onHeadlineRevealed]);

  const toggleRepository = (fullName: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(fullName)) next.delete(fullName);
      else next.add(fullName);
      return next;
    });
  };

  const chooseFolder = async () => {
    setLocating(true);
    try {
      const result = await wsInvoke<{ path?: string }>(ACCOUNT_COMMANDS.getStorageLocation, {}, { queueIfDisconnected: false });
      if (typeof result?.path === 'string' && result.path.length > 0) setCloneLocation(result.path);
    } catch {
      setError("Couldn't load repositories.");
    } finally {
      setLocating(false);
    }
  };

  const headlineSegments = [
    { text: 'Connect your ', className: 'text-muted' },
    { text: 'work', className: 'text-default font-medium', icon: <FolderIcon className="size-5 lg:size-6" /> },
    { text: '. Start with a local folder or a repository.', className: 'text-muted' },
  ];

  const resultAnnouncement = loadingRepos
    ? 'Loading repositories…'
    : error
      ? 'Could not load repositories.'
      : repositories.length === 0
        ? 'No repositories found.'
        : repositories.length === 1
          ? '1 repository available.'
          : `${repositories.length} repositories available.`;

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <div className="min-w-0 flex flex-col gap-4 md:gap-6 md:col-start-1 md:row-start-1">
        <p aria-hidden="true" className={HEADLINE_CLASS}>
          <WordReveal wordDelay={50} baseDelay={200}>
            {headlineSegments}
          </WordReveal>
        </p>
        <div className="flex items-center gap-1.5 flex-wrap min-w-0 text-body-small text-muted opacity-0 animate-onboarding-cta-reveal [animation-delay:150ms]">
          <span>Clone location</span>
          <Button
            variant="invisible"
            size="small"
            leadingVisual={<FolderIcon size={14} />}
            aria-label={`${cloneLocation}, change clone location`}
            onClick={() => void chooseFolder()}
            disabled={locating}
            className="min-w-0 max-w-full"
          >
            <span className="truncate">{cloneLocation}</span>
          </Button>
        </div>
      </div>
      <div className="min-w-0 flex flex-col gap-6 lg:gap-8 lg:pt-2 md:col-start-2 md:row-start-1 md:row-end-3 opacity-0 animate-onboarding-cta-reveal [animation-delay:100ms]">
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => {
              setPickerOpen((open) => !open);
              if (!pickerOpen) void loadRepositories();
            }}
            className="flex w-full items-center justify-between gap-3 rounded-medium border border-default px-4 py-3 text-left hover:bg-neutral-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
          >
            <span className="text-body-ui font-medium text-default">Browse GitHub...</span>
            <ArrowUpRightIcon size={16} />
          </button>
          {pickerOpen && (
            <div className="rounded-medium border border-muted p-3 text-body-small text-muted">
              <div role="status" className="flex items-center gap-2">
                {loadingRepos && <SpinnerIcon size={16} className="shrink-0" aria-hidden="true" />}
                <p>{resultAnnouncement}</p>
              </div>
              {!loadingRepos && error && (
                <div role="alert" className="mt-2 flex items-center gap-2 text-danger">
                  <span data-selectable="true">{error}</span>
                  <Button variant="default" size="medium" onClick={() => void loadRepositories()}>
                    Retry
                  </Button>
                </div>
              )}
              {!loadingRepos && !error && repositories.length === 0 && (
                <p className="mt-2">{isSignedIn ? 'No repositories were returned for your GitHub account.' : 'Sign in to GitHub to load your repositories.'}</p>
              )}
              {!loadingRepos && !error && repositories.length > 0 && (
                <ul role="list" className="mt-2 flex max-h-[260px] flex-col gap-1 overflow-y-auto">
                  {repositories.map((repo) => {
                    const checked = selected.has(repo.fullName);
                    return (
                      <li key={repo.fullName}>
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={checked}
                          onClick={() => toggleRepository(repo.fullName)}
                          className="flex w-full items-start gap-2.5 rounded-medium border border-muted px-3 py-2 text-left hover:bg-neutral-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                        >
                          <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-small border border-default">
                            {checked && <CheckIcon size={12} />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-body-ui font-medium text-default">
                              {repo.fullName}
                              {repo.isPrivate ? ' · Private' : ''}
                            </span>
                            {repo.description && <span className="block text-body-small text-muted">{repo.description}</span>}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2 text-body-small text-muted">
                <button
                  type="button"
                  onClick={() => void loadRepositories()}
                  className="show-underlines-target text-default underline-offset-2 cursor-pointer hover:underline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                >
                  Show sample repositories
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={onRunHealthCheck}
                  className="show-underlines-target text-default underline-offset-2 cursor-pointer hover:underline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                >
                  Run health check
                </button>
              </div>
            </div>
          )}
          <div className="flex flex-col">
            <h2 className="mb-2 text-body-medium leading-body-medium font-semibold text-default">Local folders and repositories</h2>
            <p className="mb-3 text-body-small text-muted">Work with your documents, research, or code. Any folder works.</p>
            <button
              type="button"
              onClick={onUseDifferentAccount}
              className="show-underlines-target self-start cursor-pointer text-body-small text-default hover:underline"
            >
              Use a different account
            </button>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-3 items-start md:col-start-1 md:row-start-3">
        <Button variant="primary" size="large" onClick={onContinue} className={BUTTON_MOBILE_CLASS}>
          Continue
        </Button>
        <Button variant="invisible" size="large" onClick={onSkip} className={BUTTON_MOBILE_CLASS}>
          Skip
        </Button>
      </div>
    </div>
  );
}

type HealthStatus = 'ok' | 'error' | 'loading';

interface HealthRow {
  label: string;
  status: HealthStatus;
  value: string;
}

const CHECKING_ROWS: HealthRow[] = [
  { label: 'Copilot Runtime', status: 'loading', value: 'Checking…' },
  { label: 'GitHub auth', status: 'loading', value: 'Checking…' },
  { label: 'Git', status: 'loading', value: 'Checking…' },
  { label: 'Storage', status: 'loading', value: 'Checking…' },
];

function HealthCheckStep({
  onBack,
  onContinue,
  onHeadlineRevealed,
}: {
  onBack: () => void;
  onContinue: () => void;
  onHeadlineRevealed: () => void;
  headlineRevealed: boolean;
}) {
  const [checking, setChecking] = useState(true);
  const [rows, setRows] = useState<HealthRow[]>(CHECKING_ROWS);
  const [checkError, setCheckError] = useState<string | null>(null);
  const defaultAccount = useAccountStore((state) => state.accounts).filter((account) => account.kind === 'github').find((account) => account.isDefault);
  const headlineSegments = [
    { text: 'Running a quick ', className: 'text-muted' },
    { text: 'health check.', className: 'text-default font-medium' },
  ];

  const runCheck = useCallback(async () => {
    setChecking(true);
    setCheckError(null);
    setRows(CHECKING_ROWS);
    try {
      await requestAccountsList();
    } catch (caught) {
      setCheckError(caught instanceof Error ? caught.message : String(caught));
    }
    let storageOk = false;
    try {
      await wsInvoke<{ path?: string }>(ACCOUNT_COMMANDS.getStorageLocation, {}, { queueIfDisconnected: false });
      storageOk = true;
    } catch {
      storageOk = false;
    }
    const currentAccount = pickDefaultGitHubAccount(accountStore.getState().accounts);
    setRows([
      { label: 'Copilot Runtime', status: 'error', value: 'Not found' },
      { label: 'GitHub auth', status: currentAccount ? 'ok' : 'error', value: currentAccount ? `Signed in as @${currentAccount.login}` : 'Not signed in' },
      { label: 'Git', status: 'error', value: 'Not found' },
      { label: 'Storage', status: storageOk ? 'ok' : 'error', value: storageOk ? 'Writable' : 'Not writable' },
    ]);
    setChecking(false);
  }, []);

  useEffect(() => {
    void runCheck();
  }, [runCheck]);

  const allPassed = rows.every((row) => row.status === 'ok');
  const allSettled = rows.every((row) => row.status !== 'loading');
  const notice = checkError
    ? 'Unable to run diagnostics. Check again to retry.'
    : !checking && allSettled
      ? allPassed
        ? 'All health checks passed.'
        : 'Some health checks need attention.'
      : null;

  return (
    <div className="flex flex-col gap-5">
      <p aria-hidden="true" className={HEADLINE_CLASS}>
        <WordReveal wordDelay={50} baseDelay={200} onComplete={onHeadlineRevealed}>
          {headlineSegments}
        </WordReveal>
      </p>
      {notice && <div className="rounded-medium border border-muted px-4 py-3 text-body-medium text-muted">{notice}</div>}
      <dl className="flex flex-col gap-0 rounded-medium border border-muted overflow-hidden">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center gap-4 border-b border-muted px-4 py-3 last:border-b-0">
            <dt className="flex shrink-0 items-center gap-2">
              {row.status === 'ok' ? (
                <CheckIcon size={16} className="shrink-0 text-muted" />
              ) : row.status === 'loading' ? (
                <SpinnerIcon size={16} className="shrink-0" aria-hidden="true" />
              ) : (
                <CautionIcon size={16} className="shrink-0 text-muted" />
              )}
              <span className="text-body-medium font-medium text-default">{row.label}</span>
            </dt>
            <dd className="min-w-0 text-body-medium text-muted break-words" data-selectable={row.status === 'error' ? 'true' : undefined}>
              {row.status === 'ok' && <span className="sr-only">Passed, </span>}
              {row.status === 'error' && <span className="sr-only">Failed, </span>}
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
      {!defaultAccount && (
        <p className="text-body-small text-muted">{checkError ? `Could not reach the backend: ${checkError}` : 'Sign in to GitHub to enable repositories, pull requests, and issues.'}</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" size="large" onClick={onContinue} className={BUTTON_MOBILE_CLASS}>
          Continue
        </Button>
        <Button variant="default" size="large" onClick={onBack} className={BUTTON_MOBILE_CLASS}>
          Back
        </Button>
        <Button variant="invisible" size="large" onClick={() => void runCheck()} className={BUTTON_MOBILE_CLASS}>
          Check again
        </Button>
      </div>
    </div>
  );
}

function MissingFeaturesStep({
  onSignOut,
  onHeadlineRevealed,
}: {
  onSignOut: () => void;
  onHeadlineRevealed: () => void;
  headlineRevealed: boolean;
}) {
  const headlineSegments = [
    { text: 'Your administrator needs to enable the ', className: 'text-muted' },
    { text: 'GitHub Copilot app', className: 'text-default font-medium' },
    { text: '.', className: 'text-muted' },
  ];
  return (
    <div className="flex flex-col gap-4 md:gap-6 max-w-[654px]">
      <p aria-hidden="true" className={HEADLINE_CLASS}>
        <WordReveal wordDelay={50} baseDelay={200} onComplete={onHeadlineRevealed}>
          {headlineSegments}
        </WordReveal>
      </p>
      <div className="flex flex-row gap-3 items-center self-start">
        <Button
          variant="primary"
          size="large"
          trailingVisual={<ArrowUpRightIcon size={16} />}
          className={BUTTON_MOBILE_CLASS}
          onClick={() => {
            const account = pickDefaultGitHubAccount(accountStore.getState().accounts);
            const host = account?.host || 'github.com';
            void openExternalUrl(`https://${host}/settings/copilot/features`).catch(() => {});
          }}
          aria-label="Open Copilot settings, Ctrl + o. Opens in a new browser tab."
        >
          Open Copilot settings
        </Button>
        <Button variant="default" size="large" onClick={onSignOut} className={BUTTON_MOBILE_CLASS} aria-label="Sign out">
          Sign out
        </Button>
      </div>
    </div>
  );
}

function MissingSubscriptionStep({
  onSignOut,
  onHeadlineRevealed,
}: {
  onSignOut: () => void;
  onHeadlineRevealed: () => void;
  headlineRevealed: boolean;
}) {
  const headlineSegments = [
    { text: 'You need an active', className: 'text-muted' },
    { text: ' GitHub Copilot', className: 'text-default font-medium' },
    { text: ' subscription to use the app.', className: 'text-muted' },
  ];
  return (
    <div className="flex flex-col gap-4 md:gap-6 max-w-[654px]">
      <p aria-hidden="true" className={HEADLINE_CLASS}>
        <WordReveal wordDelay={50} baseDelay={200} onComplete={onHeadlineRevealed}>
          {headlineSegments}
        </WordReveal>
      </p>
      <div className="flex flex-row gap-3 items-center self-start">
        <Button
          variant="primary"
          size="large"
          trailingVisual={<ArrowUpRightIcon size={16} />}
          className={BUTTON_MOBILE_CLASS}
          onClick={() => {
            void openExternalUrl('https://gh.io/github-app-plans').catch(() => {});
          }}
          aria-label="See subscriptions, Ctrl + o. Opens in a new browser tab."
        >
          See subscriptions
        </Button>
        <Button variant="default" size="large" onClick={onSignOut} className={BUTTON_MOBILE_CLASS} aria-label="Sign out">
          Sign out
        </Button>
      </div>
    </div>
  );
}
