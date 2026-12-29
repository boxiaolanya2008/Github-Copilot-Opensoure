export interface StartupLoaderProps {
  label?: string;
}

export function StartupLoader({ label = 'Loading GitHub Copilot…' }: StartupLoaderProps) {
  return (
    <div className="startup-loader" role="status" aria-live="polite">
      <span className="startup-loader-drag-region" aria-hidden="true" />
      <span className="startup-loader-label">{label}</span>
      <span className="startup-loader-mark" aria-hidden="true">
        ◈
      </span>
    </div>
  );
}
