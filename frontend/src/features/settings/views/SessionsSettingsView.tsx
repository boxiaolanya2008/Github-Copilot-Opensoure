import { useNavigate } from 'react-router-dom';
import { updateSetting, useSetting } from '@/stores/settingsStore';
import { SettingsSection } from '../SettingsSection';
import { SettingsRow } from '../SettingsRow';
import {
  SettingsButton,
  SettingsSegmentedControl,
  SettingsSelect,
  SettingsSwitch,
  SettingsTextArea,
  SettingsTextInput,
} from '../SettingsControls';
import { sectionMeta } from '../meta';

const VERBOSITY_OPTIONS = [
  { value: 'minimal', label: 'Minimal' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'detailed', label: 'Detailed' },
] as const;

const PERMISSION_OPTIONS = [
  { value: 'manual', label: 'Ask every time' },
  { value: 'assisted', label: 'Assisted' },
  { value: 'allow-all', label: 'Approve all' },
] as const;

const REMOTE_CONTROL_OPTIONS = [
  { value: 'off', label: 'Disabled' },
  { value: 'export', label: 'View only' },
  { value: 'on', label: 'Remote control' },
] as const;

const WORKTREE_LOCATION_OPTIONS = [
  { value: 'global', label: 'Global storage' },
  { value: 'inside', label: 'Inside repository' },
  { value: 'sibling', label: 'Next to repository' },
] as const;

const MODEL_DEFAULT_OPTIONS = [
  { value: 'latest-used', label: 'Latest used' },
  { value: 'preferred', label: 'Preferred model' },
];

const CLI_DAY_VALUES = [0, 1, 7, 15, 30, 60, 90];

function cliDaysLabel(days: number): string {
  if (days <= 0) return 'Off';
  if (days === 1) return 'Last 1 day';
  return `Last ${days} days`;
}

const CLI_DAYS_OPTIONS = CLI_DAY_VALUES.map((days) => ({ value: String(days), label: cliDaysLabel(days) }));

const ARCHIVE_DAY_OPTIONS = [
  { value: '', label: 'Never' },
  { value: '1', label: 'After 1 day' },
  { value: '7', label: 'After 7 days' },
  { value: '15', label: 'After 15 days' },
  { value: '30', label: 'After 30 days' },
];

const DELETE_DAY_OPTIONS = [
  { value: '', label: 'Never' },
  { value: '1', label: 'After 1 day' },
  { value: '7', label: 'After 7 days' },
  { value: '30', label: 'After 30 days' },
  { value: '60', label: 'After 60 days' },
  { value: '90', label: 'After 90 days' },
];

const DEFAULT_AGENT_OPTIONS = [
  { value: '', label: 'Default' },
  { value: 'copilot', label: 'Copilot' },
];

export function SessionsSettingsView() {
  const navigate = useNavigate();
  const defaultModel = useSetting<string>('sessions.defaultModel');
  const verbosity = useSetting<string>('conversation.verbosity');
  const cliDays = useSetting<number>('sessions.cliSessionsDays');
  const defaultAgent = useSetting<string | null>('sessions.defaultAgent');
  const instructions = useSetting<string>('sessions.instructions');
  const imageWatermark = useSetting<boolean>('sessions.imageWatermark');
  const autoApprove = useSetting<string>('sessions.autoApprove');
  const prAssessment = useSetting<boolean>('sessions.prAssessment');
  const agentMergeByline = useSetting<boolean>('sessions.agentMerge.replyByline');
  const commitAttribution = useSetting<boolean>('sessions.commitAttribution');
  const memoryEnabled = useSetting<boolean>('sessions.memoryEnabled');
  const remoteControl = useSetting<string>('sessions.remoteControl');
  const branchPrefix = useSetting<string>('sessions.branchPrefix');
  const worktreeLocationMode = useSetting<string>('sessions.worktreeLocationMode');
  const skipDeleteSession = useSetting<boolean>('confirmations.skipDeleteSession');
  const skipArchiveSession = useSetting<boolean>('confirmations.skipArchiveSession');
  const skipCloseTerminal = useSetting<boolean>('confirmations.skipCloseTerminal');
  const skipEditMessage = useSetting<boolean>('confirmations.skipEditMessage');
  const skipRetryResponse = useSetting<boolean>('confirmations.skipRetryResponse');
  const archiveAfterDays = useSetting<number | null>('sessions.lifecycle.archiveAfterDays');
  const deleteAfterDays = useSetting<number | null>('sessions.lifecycle.deleteAfterDays');

  return (
    <div className="space-y-9">
      <SettingsSection meta={sectionMeta('sessions-default-model')}>
        <div className="mt-5">
          <SettingsRow
            title="Default model for new sessions"
            description="Choose whether new sessions use the latest model selected in any session or a preferred model. An organization default can override this setting for Copilot models."
          >
            {(descriptionId) => (
              <SettingsSelect
                label="Default model for new sessions"
                value={defaultModel}
                describedBy={descriptionId}
                options={MODEL_DEFAULT_OPTIONS}
                onChange={(value) => void updateSetting('sessions.defaultModel', value)}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>

      <SettingsSection
        meta={sectionMeta('sessions-manage-sessions')}
        control={<SettingsButton onClick={() => navigate('/chats')}>Manage sessions</SettingsButton>}
      />

      <SettingsSection meta={sectionMeta('sessions-verbosity')}>
        <div className="mt-5">
          <SettingsRow
            title="Verbosity"
            description="Choose how much detail sessions show in the conversation view."
          >
            {(descriptionId) => (
              <SettingsSegmentedControl
                label="Verbosity"
                value={verbosity as 'minimal' | 'balanced' | 'detailed'}
                describedBy={descriptionId}
                options={VERBOSITY_OPTIONS}
                onChange={(value) => void updateSetting('conversation.verbosity', value)}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>

      <SettingsSection
        meta={sectionMeta('sessions-cli-sessions')}
        control={(descriptionId) => (
          <SettingsSelect
            label="Show Copilot CLI Session"
            value={String(cliDays)}
            describedBy={descriptionId}
            options={CLI_DAYS_OPTIONS}
            onChange={(value) => void updateSetting('sessions.cliSessionsDays', Number(value))}
          />
        )}
      />

      <SettingsSection meta={sectionMeta('sessions-default-agent')}>
        <div className="mt-5">
          <SettingsRow title="Default agent" description="Start new sessions with this agent automatically. A per-session pick or /agent still overrides it for that session.">
            {(descriptionId) => (
              <SettingsSelect
                label="Default agent"
                value={defaultAgent ?? ''}
                describedBy={descriptionId}
                options={DEFAULT_AGENT_OPTIONS}
                onChange={(value) => void updateSetting('sessions.defaultAgent', value === '' ? null : value)}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('sessions-instructions')}>
        <div className="mt-5">
          <SettingsRow title="Instructions" description="App-managed and file-backed preferences that apply across repositories.">
            {() => (
              <SettingsTextArea
                label="Instructions"
                value={instructions}
                rows={3}
                onValueChange={(value) => void updateSetting('sessions.instructions', value)}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('sessions-image-generation-watermark')}>
        <div className="mt-4">
          <SettingsSwitch
            label="Add 'Made with AI' label to generated images"
            checked={imageWatermark}
            onCheckedChange={(checked) => void updateSetting('sessions.imageWatermark', checked)}
          />
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('sessions-auto-approve')}>
        <div className="mt-5">
          <SettingsRow title="Tool permissions" description="Choose when new local sessions ask before running tools.">
            {(descriptionId) => (
              <SettingsSegmentedControl
                label="Tool permissions"
                value={autoApprove as 'manual' | 'assisted' | 'allow-all'}
                describedBy={descriptionId}
                options={PERMISSION_OPTIONS}
                onChange={(value) => void updateSetting('sessions.autoApprove', value)}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('sessions-pr-assessment')}>
        <div className="mt-4">
          <SettingsSwitch
            label="Agent assessment"
            checked={prAssessment}
            onCheckedChange={(checked) => void updateSetting('sessions.prAssessment', checked)}
          />
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('sessions-agent-merge-byline')}>
        <div className="mt-4">
          <SettingsSwitch
            label="Agent merge reply attribution"
            checked={agentMergeByline}
            onCheckedChange={(checked) => void updateSetting('sessions.agentMerge.replyByline', checked)}
          />
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('sessions-commit-attribution')}>
        <div className="mt-4">
          <SettingsSwitch
            label="Commit attribution"
            checked={commitAttribution}
            onCheckedChange={(checked) => void updateSetting('sessions.commitAttribution', checked)}
          />
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('sessions-memory')}>
        <div className="mt-4">
          <SettingsSwitch
            label="Memory"
            checked={memoryEnabled}
            onCheckedChange={(checked) => void updateSetting('sessions.memoryEnabled', checked)}
          />
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('sessions-remote-default')}>
        <div className="mt-5">
          <SettingsRow title="New sessions remote access" description="Choose the default remote access for new sessions.">
            {(descriptionId) => (
              <SettingsSegmentedControl
                label="New sessions remote access"
                value={remoteControl as 'off' | 'export' | 'on'}
                describedBy={descriptionId}
                options={REMOTE_CONTROL_OPTIONS}
                onChange={(value) => void updateSetting('sessions.remoteControl', value)}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('sessions-branch-prefix')}>
        <div className="mt-5">
          <SettingsRow title="Default branch prefix" description="Prefix added to generated branch names. Use %username% for your GitHub login.">
            {() => (
              <SettingsTextInput
                label="Default branch prefix"
                value={branchPrefix}
                className="w-56"
                onValueChange={(value) => void updateSetting('sessions.branchPrefix', value)}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('sessions-worktree-location')}>
        <div className="mt-5">
          <SettingsRow title="Worktree location" description="Choose where new worktrees are stored.">
            {(descriptionId) => (
              <SettingsSegmentedControl
                label="Worktree location"
                value={worktreeLocationMode as 'global' | 'inside' | 'sibling'}
                describedBy={descriptionId}
                options={WORKTREE_LOCATION_OPTIONS}
                onChange={(value) => void updateSetting('sessions.worktreeLocationMode', value)}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('sessions-delete-confirmation')}>
        <div className="mt-4">
          <SettingsSwitch
            label="Delete sessions without confirmation"
            checked={skipDeleteSession}
            onCheckedChange={(checked) => void updateSetting('confirmations.skipDeleteSession', checked)}
          />
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('sessions-archive-confirmation')}>
        <div className="mt-4">
          <SettingsSwitch
            label="Archive sessions without confirmation"
            checked={skipArchiveSession}
            onCheckedChange={(checked) => void updateSetting('confirmations.skipArchiveSession', checked)}
          />
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('sessions-close-terminal-confirmation')}>
        <div className="mt-4">
          <SettingsSwitch
            label="Close terminals without confirmation"
            checked={skipCloseTerminal}
            onCheckedChange={(checked) => void updateSetting('confirmations.skipCloseTerminal', checked)}
          />
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('sessions-edit-message-confirmation')}>
        <div className="mt-4">
          <SettingsSwitch
            label="Edit messages without confirmation"
            checked={skipEditMessage}
            onCheckedChange={(checked) => void updateSetting('confirmations.skipEditMessage', checked)}
          />
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('sessions-retry-response-confirmation')}>
        <div className="mt-4">
          <SettingsSwitch
            label="Retry responses without confirmation"
            checked={skipRetryResponse}
            onCheckedChange={(checked) => void updateSetting('confirmations.skipRetryResponse', checked)}
          />
        </div>
      </SettingsSection>

      <SettingsSection meta={sectionMeta('sessions-session-lifecycle')}>
        <div className="mt-5 space-y-5">
          <SettingsRow
            title="Archive merged sessions"
            description="Move inactive sessions to archive after their pull request has been merged."
            subSettingId="archive-merged-sessions"
          >
            {(descriptionId) => (
              <SettingsSelect
                label="Archive merged sessions"
                value={archiveAfterDays == null ? '' : String(archiveAfterDays)}
                describedBy={descriptionId}
                options={ARCHIVE_DAY_OPTIONS}
                onChange={(value) => void updateSetting('sessions.lifecycle.archiveAfterDays', value === '' ? null : Number(value))}
              />
            )}
          </SettingsRow>
          <SettingsRow
            title="Delete archived sessions"
            description="Permanently delete archived sessions after this amount of time. This also deletes workflow runs."
            subSettingId="delete-archived-sessions"
          >
            {(descriptionId) => (
              <SettingsSelect
                label="Delete archived sessions"
                value={deleteAfterDays == null ? '' : String(deleteAfterDays)}
                describedBy={descriptionId}
                options={DELETE_DAY_OPTIONS}
                onChange={(value) => void updateSetting('sessions.lifecycle.deleteAfterDays', value === '' ? null : Number(value))}
              />
            )}
          </SettingsRow>
        </div>
      </SettingsSection>
    </div>
  );
}

export default SessionsSettingsView;
