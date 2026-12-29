import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { wsInvoke } from '@/protocol/client';
import {
  accountStore,
  bindAccountEvents,
  requestAccountsList,
  requestCancelLogin,
  requestLogoutGithub,
  useAccountStore,
} from '@/stores/accountStore';
import { SignIn } from '@/features/auth/SignIn';
import { Button } from '@/features/auth/Button';
import { ArrowUpRightIcon, CheckIcon, FolderIcon, SpinnerIcon } from '@/features/auth/icons';
import { InvalidProtocolError, InvalidUrlError, isGitHubComAddress, validateEnterpriseCloudUrl } from '@/features/auth/enterpriseUrl';
import { OnboardingWaveCanvas } from '@/features/onboarding/OnboardingWaveCanvas';
import { WordReveal } from '@/features/onboarding/WordReveal';
import { onboardingStore } from '@/features/onboarding/onboardingStore';
import { ACCOUNT_COMMANDS, pickDefaultGitHubAccount, type Account } from '@shared/domain/accounts';

type OnboardingStep =
  | 'welcome'
  | 'enterprise'
  | 'authorize'
  | 'repositories'
  | 'health-check'
  | 'missing-features'
  | 'complete';

const VALID_STEPS: OnboardingStep[] = ['welcome', 'enterprise', 'authorize', 'repositories', 'health-check', 'missing-features'];

function resolveInitialStep(queryStep: string | null): OnboardingStep {
  if (queryStep && (VALID_STEPS as string[]).includes(queryStep)) return queryStep as OnboardingStep;
  return 'welcome';
}

export default function OnboardingPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const accounts = useAccountStore((state) => state.accounts);
  const [step, setStep] = useState<OnboardingStep>(() => resolveInitialStep(searchParams.get('step')));
  const [headlineRevealed, setHeadlineRevealed] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [pendingHost, setPendingHost] = useState<string | null>(null);
  const previousStepRef = useRef<OnboardingStep>(step);

  useEffect(() => {
    const unbind = bindAccountEvents();
    void requestAccountsList().catch(() => {});
    return unbind;
  }, []);

  const finishOnboarding = useCallback(() => {
    setStep('complete');
  }, []);

  useEffect(() => {
    if (step !== 'complete') return;
    onboardingStore.getState().completeOnboarding();
    const timer = setTimeout(() => {
      navigate('/', { replace: true });
    }, 360);
    return () => clearTimeout(timer);
  }, [step, navigate]);

  const goTo = useCallback(
    (next: OnboardingStep, replace = false) => {
      previousStepRef.current = step;
      setStep(next);
      void replace;
    },
    [step],
  );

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
        setPendingHost(null);
        setAuthorized(false);
        setStep('authorize');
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
  }, [navigate]);

  const cancelSignIn = () => {
    void requestCancelLogin().catch(() => {});
    accountStore.getState().clearAuthFlow();
    setPendingHost(null);
    setStep('welcome');
  };

  const headerVisible =
    step === 'welcome' || step === 'enterprise' || step === 'authorize' || step === 'health-check' || step === 'missing-features';

  const stageClass =
    step === 'complete'
      ? 'animate-onboarding-completion-out'
      : previousStepRef.current !== step
        ? 'animate-onboarding-step-in'
        : '';

  const githubAccount = pickDefaultGitHubAccount(accounts);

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
            <div
              className={`mb-4 md:mb-6 ${
                headlineRevealed ? 'opacity-0 animate-onboarding-word-reveal' : 'opacity-0 animate-onboarding-word-reveal'
              }`}
            >
              <OnboardingWaveCanvas animate={step === 'welcome'} className="size-8 md:size-12" />
            </div>
          )}
          <div className={stageClass}>
            {step === 'welcome' && (
              <WelcomeStep
                account={githubAccount}
                onContinueAsUser={() => {
                  accountStore.getState().clearAuthFlow();
                  goTo('repositories');
                }}
                onSignIn={() => {
                  accountStore.getState().clearAuthFlow();
                  setPendingHost(null);
                  setAuthorized(false);
                  goTo('authorize');
                }}
                onEnterpriseSignIn={() => goTo('enterprise')}
                onHeadlineRevealed={() => setHeadlineRevealed(true)}
                headlineRevealed={headlineRevealed}
              />
            )}
            {step === 'enterprise' && (
              <EnterpriseStep
                onBack={() => goTo('welcome')}
                onHeadlineRevealed={() => setHeadlineRevealed(true)}
                onStartDeviceAuth={(host) => {
                  setPendingHost(host);
                  setAuthorized(false);
                  goTo('authorize');
                }}
              />
            )}
            {step === 'authorize' && (
              <AuthorizeStep
                host={pendingHost ?? undefined}
                hostLabel={pendingHost ?? 'GitHub.com'}
                isSignedIn={Boolean(githubAccount)}
                authorized={authorized}
                onCancel={cancelSignIn}
                onContinue={() => {
                  accountStore.getState().clearAuthFlow();
                  goTo('repositories');
                }}
                onSignedIn={() => {
                  setAuthorized(true);
                  accountStore.getState().clearAuthFlow();
                  goTo('repositories');
                }}
              />
            )}
            {step === 'repositories' && (
              <RepositoriesStep
                isSignedIn={Boolean(githubAccount)}
                onContinue={() => finishOnboarding()}
                onSkip={() => finishOnboarding()}
                onRunHealthCheck={() => goTo('health-check')}
                onUseDifferentAccount={() => {
                  setPendingHost(null);
                  setAuthorized(false);
                  goTo('authorize');
                }}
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
              />
            )}
            {step === 'missing-features' && (
              <MissingFeaturesStep
                onOpenSettings={() => navigate('/settings')}
                onSignOut={() => {
                  void requestLogoutGithub()
                    .catch(() => {})
                    .finally(() => setStep('welcome'));
                }}
                onHeadlineRevealed={() => setHeadlineRevealed(true)}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const BUTTON_MOBILE_CLASS =
  'max-md:h-auto max-md:min-h-8 max-md:px-3 max-md:py-1.5 max-md:text-body-ui max-md:[&>[data-component=content]]:auto-cols-auto';

function WelcomeStep({
  account,
  onContinueAsUser,
  onSignIn,
  onEnterpriseSignIn,
  onHeadlineRevealed,
  headlineRevealed,
}: {
  account: Account | undefined;
  onContinueAsUser: () => void;
  onSignIn: () => void;
  onEnterpriseSignIn: () => void;
  onHeadlineRevealed: () => void;
  headlineRevealed: boolean;
}) {
  const descriptionId = useRef(`onboarding-welcome-${Math.random().toString(36).slice(2)}`).current;
  const segments = [
    { text: 'GitHub', className: 'text-default font-medium' },
    { text: ', the fastest way from idea to done. Run sessions in parallel, track your progress, and keep your work moving.', className: 'text-muted' },
  ];
  const isSignedIn = Boolean(account);
  const note = isSignedIn
    ? 'Signing in with a different account uses a device code or personal access token.'
    : 'Sign in with a device code in your browser or a personal access token.';

  return (
    <div className="flex flex-col gap-4 md:gap-6 max-w-[654px]">
      <p
        aria-hidden="true"
        className="font-[family-name:var(--font-sans-display)] text-title-medium leading-[32px] lg:text-title-large lg:leading-[44px] font-medium tracking-[-0.5px]"
      >
        <WordReveal wordDelay={40} baseDelay={1000} onComplete={onHeadlineRevealed}>
          {segments}
        </WordReveal>
      </p>
      <div className={`flex flex-col gap-3 self-start ${headlineRevealed ? 'opacity-0 animate-onboarding-cta-reveal' : 'opacity-0'}`}>
        {isSignedIn && account ? (
          <>
            <div className="flex items-center gap-3 max-md:flex-col max-md:items-stretch">
              <Button
                variant="primary"
                size="large"
                onClick={onContinueAsUser}
                className={BUTTON_MOBILE_CLASS}
                aria-label={`Continue as @${account.login || '…'}`}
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
                aria-label="Use a different account, Mod + d."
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
          </>
        ) : (
          <div className="flex items-center gap-3 max-md:flex-col max-md:items-stretch">
            <Button
              variant="primary"
              size="large"
              onClick={onSignIn}
              className={BUTTON_MOBILE_CLASS}
              aria-label="Sign in to GitHub"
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
              aria-label="Sign in to GitHub Enterprise Cloud (*.ghe.com)"
            >
              Sign in to GitHub Enterprise Cloud (*.ghe.com)
            </Button>
          </div>
        )}
        <p id={descriptionId} className="text-body-ui text-muted">
          {note}
        </p>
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
  const announcerRef = useRef<HTMLDivElement>(null);
  const headlineSegments = [
    { text: 'Enter your server address', className: 'text-default font-medium' },
    { text: ' to connect your GitHub Enterprise Cloud account.', className: 'text-muted' },
  ];

  const validate = (value: string): string | null => {
    if (value.trim().length === 0) return 'Please enter a server address';
    try {
      validateEnterpriseCloudUrl(value);
      return null;
    } catch (caught) {
      if (caught instanceof InvalidUrlError || caught instanceof InvalidProtocolError) return caught.message;
      return caught instanceof Error ? caught.message : 'An unexpected error occurred. Please try again.';
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const validationError = validate(address);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (isGitHubComAddress(address)) {
      setError('To sign in to GitHub.com, use the regular sign-in flow instead of GitHub Enterprise Cloud.');
      return;
    }
    const normalized = validateEnterpriseCloudUrl(address);
    try {
      onStartDeviceAuth(new URL(normalized).host);
    } catch {
      setError('An unexpected error occurred. Please try again.');
    }
  };

  const invalid = Boolean(error) || Boolean(blurError);

  return (
    <div className="flex flex-col gap-5">
      <p
        aria-hidden="true"
        className="font-[family-name:var(--font-sans-display)] text-title-medium leading-[32px] lg:text-title-large lg:leading-[44px] font-medium tracking-[-0.5px]"
      >
        <WordReveal wordDelay={40} baseDelay={200} onComplete={onHeadlineRevealed}>
          {headlineSegments}
        </WordReveal>
      </p>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <div className="space-y-2">
          <label htmlFor="onboarding-enterprise-url" className="block text-body-ui font-medium text-default">
            Server address
          </label>
          <input
            id="onboarding-enterprise-url"
            type="url"
            value={address}
            onChange={(event) => {
              const value = event.target.value;
              setAddress(value);
              setError(null);
              setBlurError(null);
            }}
            onBlur={() => {
              if (address.trim().length === 0) {
                setBlurError(null);
                return;
              }
              const validation = validate(address);
              if (validation) setError(validation);
            }}
            aria-required="true"
            aria-invalid={invalid}
            aria-describedby={error ? 'onboarding-enterprise-url-error' : blurError ? 'onboarding-enterprise-url-blur-error' : undefined}
            placeholder="https://example.ghe.com"
            autoFocus
            className="w-full rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
          />
          {error && (
            <p id="onboarding-enterprise-url-error" className="text-body-small text-danger">
              Error: {error}
            </p>
          )}
          {!error && blurError && (
            <output id="onboarding-enterprise-url-blur-error" className="text-body-small text-danger" aria-live="polite" aria-atomic="true">
              Error: {blurError}
            </output>
          )}
          <div ref={announcerRef} aria-live="assertive" className="sr-only" />
        </div>
        <div className="flex items-center gap-2">
          <Button type="submit" variant="primary" size="large" disabled={address.trim().length === 0}>
            Continue
          </Button>
          <Button variant="default" size="large" onClick={onBack}>
            Back
          </Button>
        </div>
      </form>
    </div>
  );
}

function AuthorizeStep({
  host,
  hostLabel,
  isSignedIn,
  authorized,
  onCancel,
  onContinue,
  onSignedIn,
}: {
  host: string | undefined;
  hostLabel: string;
  isSignedIn: boolean;
  authorized: boolean;
  onCancel: () => void;
  onContinue: () => void;
  onSignedIn: () => void;
}) {
  const headlineSegments = [
    { text: 'Sign in to GitHub.', className: 'text-default font-medium' },
    { text: ` Authorize for ${hostLabel} with a device code or a personal access token.`, className: 'text-muted' },
  ];
  return (
    <div className="flex flex-col gap-5">
      <p
        aria-hidden="true"
        className="font-[family-name:var(--font-sans-display)] text-title-medium leading-[32px] lg:text-title-large lg:leading-[44px] font-medium tracking-[-0.5px]"
      >
        <WordReveal wordDelay={40} baseDelay={200}>
          {headlineSegments}
        </WordReveal>
      </p>
      <SignIn host={host} onSignedIn={onSignedIn} />
      <div className="flex items-center gap-2">
        <Button variant="primary" size="large" onClick={onContinue} disabled={!(authorized || isSignedIn)}>
          Continue
        </Button>
        <Button variant="default" size="large" onClick={onCancel}>
          Cancel
        </Button>
      </div>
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
    { text: 'Select GitHub repositories', className: 'text-default font-medium' },
    { text: ' Clone new or select already cloned repositories.', className: 'text-muted' },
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
      <div className="min-w-0 flex flex-col gap-6 lg:gap-8 lg:pt-2 md:col-start-1 md:row-start-2">
        <div className="flex items-center gap-1.5 flex-wrap min-w-0 text-body-small text-muted opacity-0 animate-onboarding-cta-reveal [animation-delay:150ms]">
          <span>Clone location</span>
          <span className="min-w-0 truncate text-default">{cloneLocation}</span>
          <Button
            variant="invisible"
            size="small"
            leadingVisual={<FolderIcon size={16} />}
            aria-label={`${cloneLocation}, change clone location`}
            onClick={() => void chooseFolder()}
            disabled={locating}
          >
            Change
          </Button>
        </div>
        <div className="flex flex-col gap-2 opacity-0 animate-onboarding-cta-reveal [animation-delay:200ms]">
          <div className="text-body-small text-muted">
            <span>{resultAnnouncement}</span>
          </div>
          {loadingRepos && (
            <div className="flex items-center gap-2 text-body-small text-muted">
              <SpinnerIcon size={16} className="shrink-0" />
              <span>Loading repositories from GitHub…</span>
            </div>
          )}
          {!loadingRepos && error && (
            <div role="alert" className="flex items-center gap-2 text-body-small text-danger">
              <span data-selectable="true">{error}</span>
              <button type="button" onClick={() => void loadRepositories()} className="show-underlines-target cursor-pointer hover:underline">
                Retry
              </button>
            </div>
          )}
          {!loadingRepos && !error && repositories.length === 0 && (
            <div className="rounded-medium border border-muted px-3 py-3 text-body-small text-muted">
              {isSignedIn
                ? 'No repositories were returned for your GitHub account.'
                : 'Sign in to GitHub to load your repositories.'}
            </div>
          )}
          {!loadingRepos && !error && repositories.length > 0 && (
            <ul role="list" className="flex max-h-[320px] flex-col gap-1 overflow-y-auto">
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
        </div>
      </div>
      <div className="min-w-0 flex flex-col gap-6 lg:gap-8 lg:pt-2 md:col-start-1 md:row-start-1">
        <p
          aria-hidden="true"
          className="font-[family-name:var(--font-sans-display)] text-title-medium leading-[32px] lg:text-title-large lg:leading-[44px] font-medium tracking-[-0.5px]"
        >
          <WordReveal wordDelay={40} baseDelay={200}>
            {headlineSegments}
          </WordReveal>
        </p>
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => {
              setPickerOpen((open) => !open);
              if (!pickerOpen) void loadRepositories();
            }}
            className="flex w-full items-center justify-between gap-3 rounded-medium border border-default px-4 py-3 text-left hover:bg-neutral-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
          >
            <span>
              <span className="block text-body-ui font-medium text-default">Browse GitHub...</span>
              <span className="block text-body-small text-muted">Find your own repositories on GitHub.</span>
            </span>
            <ArrowUpRightIcon size={16} />
          </button>
          {pickerOpen && (
            <div className="rounded-medium border border-muted p-3 text-body-small text-muted">
              <p>{resultAnnouncement}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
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
          <p className="text-body-small text-muted">Local folders and repositories</p>
          <p className="text-body-ui text-muted">Work with your documents, research, or code. Any folder works.</p>
          <button
            type="button"
            onClick={onUseDifferentAccount}
            className="show-underlines-target self-start cursor-pointer text-body-small text-default hover:underline"
          >
            Use a different account
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-3 items-start md:col-start-1 md:row-start-3">
        <Button variant="primary" size="large" onClick={onContinue}>
          Continue
        </Button>
        <Button variant="invisible" size="large" onClick={onSkip}>
          Skip
        </Button>
      </div>
    </div>
  );
}

function HealthCheckStep({
  onBack,
  onContinue,
  onHeadlineRevealed,
}: {
  onBack: () => void;
  onContinue: () => void;
  onHeadlineRevealed: () => void;
}) {
  const accounts = useAccountStore((state) => state.accounts);
  const [checking, setChecking] = useState(true);
  const [checked, setChecked] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const headlineSegments = [
    { text: 'Running a quick', className: 'text-default font-medium' },
    { text: ' health check.', className: 'text-muted' },
  ];

  const runCheck = useCallback(async () => {
    setChecking(true);
    setCheckError(null);
    try {
      await requestAccountsList();
      setChecked(true);
    } catch (caught) {
      setCheckError(caught instanceof Error ? caught.message : String(caught));
      setChecked(true);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void runCheck();
  }, [runCheck]);

  const defaultAccount = pickDefaultGitHubAccount(accounts);
  const rows = [
    { label: 'GitHub auth', value: defaultAccount ? `Signed in as @${defaultAccount.login}` : 'Not signed in' },
    { label: 'Backend connection', value: checkError ? `Error: ${checkError}` : 'Connected' },
  ];

  return (
    <div className="flex flex-col gap-5">
      <p
        aria-hidden="true"
        className="font-[family-name:var(--font-sans-display)] text-title-medium leading-[32px] lg:text-title-large lg:leading-[44px] font-medium tracking-[-0.5px]"
      >
        <WordReveal wordDelay={40} baseDelay={200} onComplete={onHeadlineRevealed}>
          {headlineSegments}
        </WordReveal>
      </p>
      {checking ? (
        <div className="flex items-center gap-2 text-muted text-body-small">
          <SpinnerIcon size={16} className="shrink-0" />
          <span>Checking GitHub authorization and backend connection.</span>
        </div>
      ) : (
        <>
          <dl className="flex flex-col gap-0 rounded-medium border border-muted overflow-hidden">
            {rows.map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-4 border-b border-muted px-3 py-2 text-body-ui last:border-b-0">
                <dt className="text-muted">{row.label}</dt>
                <dd className="text-default">{row.value}</dd>
              </div>
            ))}
          </dl>
          {!defaultAccount && <p className="text-body-small text-attention">Sign in to GitHub to enable repositories, pull requests, and issues.</p>}
          {checkError && <p className="text-body-small text-danger">Could not reach the backend: {checkError}</p>}
        </>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" size="large" onClick={onContinue}>
          Continue
        </Button>
        <Button variant="default" size="large" onClick={onBack}>
          Back
        </Button>
        <Button variant="invisible" size="large" onClick={() => void runCheck()}>
          {checked ? 'Check again' : 'Run health check'}
        </Button>
      </div>
    </div>
  );
}

function MissingFeaturesStep({
  onOpenSettings,
  onSignOut,
  onHeadlineRevealed,
}: {
  onOpenSettings: () => void;
  onSignOut: () => void;
  onHeadlineRevealed: () => void;
}) {
  const headlineSegments = [
    { text: 'You need an active', className: 'text-default font-medium' },
    { text: ' GitHub Copilot', className: 'text-default font-medium' },
    { text: ' subscription to use the app.', className: 'text-muted' },
  ];
  return (
    <div className="flex flex-col gap-5 max-w-[654px]">
      <p
        aria-hidden="true"
        className="font-[family-name:var(--font-sans-display)] text-title-medium leading-[32px] lg:text-title-large lg:leading-[44px] font-medium tracking-[-0.5px]"
      >
        <WordReveal wordDelay={40} baseDelay={200} onComplete={onHeadlineRevealed}>
          {headlineSegments}
        </WordReveal>
      </p>
      <p className="text-body-ui text-muted">
        Open GitHub Copilot settings to manage your subscription, or sign out and use a different account to get started.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          size="large"
          trailingVisual={<ArrowUpRightIcon size={16} />}
          onClick={onOpenSettings}
          aria-label="Open Copilot settings. Opens in a new browser tab."
        >
          Open Copilot settings
        </Button>
        <Button variant="default" size="large" onClick={onSignOut}>
          Sign out
        </Button>
      </div>
    </div>
  );
}
