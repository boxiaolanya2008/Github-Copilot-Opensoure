import { SKILL_SCOPE_LABELS, type SkillRecord } from '@shared/domain/extensions';
import { selectItem, setExtensionEnabled, useExtensionStore } from '@/stores/extensionStore';
import { initialOf, matchesQuery } from './presentation';

export function SkillsPanel() {
  const skills = useExtensionStore((state) => state.skills);
  const selectedSlug = useExtensionStore((state) => state.selectedByTab.skills);
  const query = useExtensionStore((state) => state.query);
  const filtered = skills.filter((skill) => matchesQuery(skill, query));
  const selected = skills.find((skill) => skill.slug === selectedSlug) ?? null;

  if (skills.length === 0) {
    return (
      <div className="ext-empty">
        <strong>No skills</strong>
        <span>Skills that expand how Copilot works will appear here.</span>
      </div>
    );
  }

  if (filtered.length === 0) {
    return (
      <div className="ext-empty">
        <strong>No results</strong>
        <span>No skills match your search.</span>
      </div>
    );
  }

  return (
    <div className="ext-layout">
      <div className="ext-list" role="listbox" aria-label="Skills">
        {filtered.map((skill) => (
          <button
            key={skill.id}
            type="button"
            role="option"
            aria-selected={skill.slug === selectedSlug}
            className={`ext-list-item${skill.slug === selectedSlug ? ' is-selected' : ''}`}
            onClick={() => selectItem('skills', skill.slug)}
          >
            <span className="ext-list-icon" aria-hidden="true">
              {initialOf(skill.name)}
            </span>
            <span className="ext-list-body">
              <span className="ext-list-name">
                {skill.name}
                <span className={`ui-badge ${skill.enabled ? 'ui-badge--success' : ''}`}>
                  {skill.enabled ? 'Enabled' : 'Disabled'}
                </span>
              </span>
              <span className="ext-list-desc">{skill.description}</span>
              <span className="ext-list-meta">
                {SKILL_SCOPE_LABELS[skill.scope]} · {skill.publisher}
              </span>
            </span>
          </button>
        ))}
      </div>
      {selected ? (
        <SkillDetail skill={selected} />
      ) : (
        <div className="ext-empty">
          <strong>Select a skill</strong>
          <span>Choose a skill from the list to view details.</span>
        </div>
      )}
    </div>
  );
}

function SkillDetail({ skill }: { skill: SkillRecord }) {
  const pendingKeys = useExtensionStore((state) => state.pendingKeys);
  const toggling = pendingKeys.includes(`toggle:${skill.slug}`);
  const tags = Array.isArray(skill.config.tags)
    ? skill.config.tags.filter((tag): tag is string => typeof tag === 'string' && tag.length > 0)
    : [];
  const scopeTone = skill.scope === 'builtin' ? 'ui-badge--accent' : skill.scope === 'user' ? 'ui-badge--purple' : '';

  return (
    <aside className="ext-detail" aria-label={`${skill.name} details`}>
      <div className="ext-detail-header">
        <span className="ext-list-icon" aria-hidden="true">
          {initialOf(skill.name)}
        </span>
        <div className="grow stack">
          <h2 className="ext-detail-title">{skill.name}</h2>
          <div className="row-wrap">
            <span className="muted">{skill.publisher}</span>
            <span className={`ui-badge ${scopeTone}`}>{SKILL_SCOPE_LABELS[skill.scope]}</span>
            {skill.version ? <span className="ui-badge">v{skill.version}</span> : null}
            <span className={`ui-badge ${skill.enabled ? 'ui-badge--success' : 'ui-badge--warning'}`}>
              {skill.enabled ? 'Enabled' : 'Disabled'}
            </span>
          </div>
        </div>
      </div>

      <p className="ext-detail-description">{skill.description || 'No description provided.'}</p>

      {skill.slashCommand ? (
        <div className="ext-detail-section">
          <h3 className="ext-detail-section-title">Slash command</h3>
          <div className="ext-code-block">
            /{skill.slashCommand}
            {skill.argumentHint ? ` ${skill.argumentHint}` : ''}
          </div>
        </div>
      ) : null}

      {tags.length > 0 ? (
        <div className="ext-tag-row">
          {tags.map((tag) => (
            <span className="ui-badge" key={tag}>
              {tag}
            </span>
          ))}
        </div>
      ) : null}

      <div className="ext-actions">
        <span className="ext-switch-row">
          <button
            type="button"
            role="switch"
            aria-checked={skill.enabled}
            aria-label={skill.enabled ? 'Disable skill' : 'Enable skill'}
            className={`ui-switch${skill.enabled ? ' is-on' : ''}`}
            disabled={toggling}
            onClick={() => void setExtensionEnabled(skill.slug, !skill.enabled)}
          />
          <span>{toggling ? 'Updating…' : skill.enabled ? 'Enabled' : 'Disabled'}</span>
        </span>
      </div>
    </aside>
  );
}
