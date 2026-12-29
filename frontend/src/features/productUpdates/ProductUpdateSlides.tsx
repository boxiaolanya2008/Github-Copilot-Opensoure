import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, EmptyState, ErrorState, Spinner } from '@/components/ui';
import type { ProductUpdateArtwork, ProductUpdateSlide } from '@shared/domain/diagnostics';
import { useRpcQuery } from '@/features/diagnostics';
import { cx } from '@/lib/utils';
import './productUpdates.css';

function SlideArtwork({ artwork }: { artwork: ProductUpdateArtwork }) {
  if (artwork === 'year-in-review') {
    return (
      <svg viewBox="0 0 320 200" role="img" aria-label="Year in review recap">
        <rect x="16" y="16" width="288" height="168" rx="16" fill="currentColor" opacity="0.12" />
        <rect x="32" y="96" width="36" height="64" rx="6" fill="currentColor" opacity="0.55" />
        <rect x="80" y="72" width="36" height="88" rx="6" fill="currentColor" opacity="0.7" />
        <rect x="128" y="110" width="36" height="50" rx="6" fill="currentColor" opacity="0.45" />
        <rect x="176" y="48" width="36" height="112" rx="6" fill="currentColor" opacity="0.85" />
        <rect x="224" y="84" width="36" height="76" rx="6" fill="currentColor" opacity="0.6" />
        <circle cx="262" cy="44" r="10" fill="currentColor" opacity="0.9" />
      </svg>
    );
  }
  if (artwork === 'extensions') {
    return (
      <svg viewBox="0 0 320 200" role="img" aria-label="Extensions and MCP servers">
        <rect x="36" y="36" width="72" height="72" rx="14" fill="currentColor" opacity="0.75" />
        <rect x="124" y="36" width="72" height="72" rx="14" fill="currentColor" opacity="0.45" />
        <rect x="212" y="36" width="72" height="72" rx="14" fill="currentColor" opacity="0.62" />
        <rect x="36" y="124" width="160" height="40" rx="12" fill="currentColor" opacity="0.3" />
        <circle cx="248" cy="144" r="20" fill="currentColor" opacity="0.8" />
      </svg>
    );
  }
  if (artwork === 'auto-tiers') {
    return (
      <svg viewBox="0 0 320 200" role="img" aria-label="Auto tiers">
        <rect x="40" y="132" width="240" height="16" rx="8" fill="currentColor" opacity="0.25" />
        <circle cx="104" cy="140" r="18" fill="currentColor" opacity="0.9" />
        <circle cx="176" cy="140" r="18" fill="currentColor" opacity="0.6" />
        <circle cx="232" cy="140" r="14" fill="currentColor" opacity="0.4" />
        <rect x="56" y="44" width="92" height="56" rx="12" fill="currentColor" opacity="0.3" />
        <rect x="164" y="60" width="100" height="40" rx="10" fill="currentColor" opacity="0.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 320 200" role="img" aria-label="Voice control">
      <circle cx="160" cy="112" r="52" fill="currentColor" opacity="0.18" />
      <rect x="146" y="56" width="28" height="64" rx="14" fill="currentColor" opacity="0.9" />
      <path d="M122 112a38 38 0 0 0 76 0" fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round" opacity="0.7" />
      <path d="M160 150v22" stroke="currentColor" strokeWidth="8" strokeLinecap="round" opacity="0.7" />
      <path d="M124 92a50 50 0 0 1 0-0" stroke="currentColor" strokeWidth="6" strokeLinecap="round" opacity="0.5" />
      <path d="M96 76a76 76 0 0 1 128 0" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" opacity="0.35" />
    </svg>
  );
}

export interface ProductUpdateSlidesProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slides?: ProductUpdateSlide[];
  onComplete?: () => void;
}

export function ProductUpdateSlides({ open, onOpenChange, slides: providedSlides, onComplete }: ProductUpdateSlidesProps) {
  const navigate = useNavigate();
  const query = useRpcQuery<ProductUpdateSlide[]>('productUpdates.list', undefined, open && !providedSlides);
  const slides = providedSlides ?? query.data ?? [];
  const [index, setIndex] = useState(0);
  const error = !providedSlides ? query.error : null;
  const loading = !providedSlides && query.data === null && error === null;

  const close = useCallback(() => onOpenChange(false), [onOpenChange]);
  const finish = useCallback(() => {
    onComplete?.();
    close();
  }, [close, onComplete]);

  useEffect(() => {
    if (open) setIndex(0);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
      else if (event.key === 'ArrowRight') setIndex((current) => Math.min(current + 1, Math.max(slides.length - 1, 0)));
      else if (event.key === 'ArrowLeft') setIndex((current) => Math.max(current - 1, 0));
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, close, slides.length]);

  useEffect(() => {
    if (slides.length > 0 && index > slides.length - 1) setIndex(slides.length - 1);
  }, [slides.length, index]);

  if (!open) return null;

  const slide = slides[Math.min(index, Math.max(slides.length - 1, 0))];
  const isLast = slides.length === 0 || index >= slides.length - 1;

  return (
    <div
      className="pup-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="pup-dialog" role="dialog" aria-modal="true" aria-label="What's new">
        <header className="pup-header">
          <span className="pup-header-title">What&apos;s new</span>
          <button type="button" className="pup-close" aria-label="Close product updates" onClick={close}>
            ✕
          </button>
        </header>

        <div className="pup-body">
          {loading && (
            <div className="pup-state" aria-busy="true">
              <Spinner size="lg" />
              <p>Loading product updates…</p>
            </div>
          )}

          {error && !loading && (
            <ErrorState title="Couldn't load product updates" description={error} onRetry={query.refresh} />
          )}

          {!loading && !error && slides.length === 0 && (
            <EmptyState title="You're all caught up" description="New features will show up here when they ship." />
          )}

          {!loading && !error && slide && (
            <article key={slide.id} className={cx('pup-slide', `pup-slide--${slide.tone}`)}>
              <div className="pup-artwork">
                <SlideArtwork artwork={slide.artwork} />
              </div>
              <div className="pup-copy">
                <span className="pup-eyebrow">{slide.eyebrow}</span>
                <h2 className="pup-title">{slide.title}</h2>
                <p className="pup-description">{slide.description}</p>
                <div className="pup-actions">
                  <Button
                    variant="primary"
                    onClick={() => {
                      navigate(slide.actionRoute);
                      finish();
                    }}
                  >
                    {slide.actionLabel}
                  </Button>
                  {!isLast && <Button onClick={() => setIndex(index + 1)}>Next</Button>}
                </div>
              </div>
            </article>
          )}
        </div>

        <footer className="pup-footer">
          <Button size="sm" disabled={index === 0 || slides.length === 0} onClick={() => setIndex((current) => Math.max(current - 1, 0))}>
            Back
          </Button>
          <div className="pup-dots" role="tablist" aria-label="Product update slides">
            {slides.map((item, dotIndex) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={dotIndex === index}
                aria-label={`Slide ${dotIndex + 1}: ${item.title}`}
                className={cx('pup-dot', dotIndex === index && 'is-active')}
                onClick={() => setIndex(dotIndex)}
              />
            ))}
          </div>
          {isLast ? (
            <Button size="sm" variant="primary" disabled={slides.length === 0} onClick={finish}>
              Done
            </Button>
          ) : (
            <Button size="sm" variant="primary" onClick={() => setIndex(index + 1)}>
              Next
            </Button>
          )}
        </footer>
      </div>
    </div>
  );
}
