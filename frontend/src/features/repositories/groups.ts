export type RepositoryGroupColor = 'neutral' | 'blue' | 'green' | 'orange' | 'pink' | 'violet' | 'red' | 'yellow';

export interface RepositoryGroupMember {
  id: string;
  name: string;
  description: string;
  trigger: string;
  status: 'enabled' | 'paused' | 'draft';
  lastRunAt: string;
  successRate: number;
}

export interface RepositoryGroupDetails {
  groupId: string;
  title: string;
  color: RepositoryGroupColor;
  description: string;
  members: RepositoryGroupMember[];
}

const GROUP_COLORS: RepositoryGroupColor[] = ['neutral', 'blue', 'green', 'orange', 'pink', 'violet', 'red', 'yellow'];

const MEMBER_BLUEPRINTS: Array<{ suffix: string; description: string; trigger: string }> = [
  { suffix: 'Nightly triage', description: 'Labels new issues and assigns an owner each night.', trigger: 'Schedule · every day at 02:00 UTC' },
  { suffix: 'Release notes', description: 'Drafts release notes whenever a version tag is pushed.', trigger: 'Tag push · v*' },
  { suffix: 'Dependency upgrades', description: 'Opens a pull request for outdated dependencies weekly.', trigger: 'Schedule · Monday 08:00 UTC' },
  { suffix: 'Docs sync', description: 'Checks documentation links after changes under docs/.', trigger: 'Pull request · docs/**' },
  { suffix: 'Test coverage', description: 'Runs the test suite and posts coverage on pull requests.', trigger: 'Pull request · opened' },
  { suffix: 'Issue labelling', description: 'Applies labels from the issue template to new issues.', trigger: 'Issue · opened' },
];

function hashText(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function buildRepositoryGroupDetails(owner: string, repo: string, groupId: string): RepositoryGroupDetails {
  const seed = hashText(`${owner}/${repo}/${groupId}`.toLowerCase());
  const color = GROUP_COLORS[seed % GROUP_COLORS.length];
  const memberCount = 3 + (seed % 2);
  const members: RepositoryGroupMember[] = [];
  for (let index = 0; index < memberCount; index += 1) {
    const blueprint = MEMBER_BLUEPRINTS[(seed + index * 3) % MEMBER_BLUEPRINTS.length];
    const statusPool: RepositoryGroupMember['status'][] = ['enabled', 'enabled', 'paused', 'enabled', 'draft'];
    const status = statusPool[(seed + index) % statusPool.length];
    const lastRun = new Date(Date.now() - ((seed + index * 7) % 72) * 60 * 60 * 1000);
    members.push({
      id: `${groupId}-${index + 1}`,
      name: `${repo} ${blueprint.suffix}`,
      description: blueprint.description,
      trigger: blueprint.trigger,
      status,
      lastRunAt: lastRun.toISOString(),
      successRate: 82 + ((seed + index * 11) % 18),
    });
  }
  return {
    groupId,
    title: groupId.replace(/[-_]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()),
    color,
    description: `An automation group that coordinates ${memberCount} workflows for ${owner}/${repo}.`,
    members,
  };
}
