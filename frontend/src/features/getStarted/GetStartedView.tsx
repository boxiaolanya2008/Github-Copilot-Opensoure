import { useNavigate } from 'react-router-dom';
import { Button } from '@/features/auth/Button';
import { OnboardingWaveCanvas } from '@/features/onboarding/OnboardingWaveCanvas';
import { GET_STARTED_ITEM_META } from './checklistConfig';
import { GetStartedChecklist, useGetStartedProgress } from './GetStartedChecklist';

export function GetStartedView() {
  const navigate = useNavigate();
  const { remaining } = useGetStartedProgress();
  const nextTarget = remaining.length > 0 ? GET_STARTED_ITEM_META[remaining[0].id]?.path : undefined;

  const handleBack = () => {
    const index = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (index > 0) navigate(-1);
    else navigate('/');
  };

  const handleContinue = () => {
    navigate(nextTarget ?? '/');
  };

  return (
    <div className="relative h-full" data-get-started-view="">
      <div className="relative flex h-full flex-col overflow-y-auto" data-get-started-scroll-container="">
        <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-8 py-10 @container">
          <div className="flex items-start gap-4">
            <OnboardingWaveCanvas animate className="size-8 shrink-0 md:size-12" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <h1 className="text-title-large font-semibold text-default">Get started</h1>
              <p className="text-body-small text-muted">Getting started checklist</p>
            </div>
          </div>
          <GetStartedChecklist />
          <div className="flex items-center gap-2">
            <Button variant="default" onClick={handleBack}>
              Back
            </Button>
            <Button variant="primary" onClick={handleContinue}>
              Continue
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default GetStartedView;
