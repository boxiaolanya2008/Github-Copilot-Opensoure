import type { OnboardingRepository } from '@shared/domain/accounts';

export const SAMPLE_REPOSITORIES: OnboardingRepository[] = [
  {
    id: 'repo-github-docs',
    owner: 'github',
    name: 'docs',
    fullName: 'github/docs',
    description: 'The open-source repo for docs.github.com.',
    isPrivate: false,
    defaultBranch: 'main',
    language: 'Markdown',
    stars: 17600,
    suggested: true,
  },
  {
    id: 'repo-github-awesome-copilot',
    owner: 'github',
    name: 'awesome-copilot',
    fullName: 'github/awesome-copilot',
    description: 'Community-contributed instructions, prompts, and configurations to help you make the most of GitHub Copilot.',
    isPrivate: false,
    defaultBranch: 'main',
    language: 'JavaScript',
    stars: 11200,
    suggested: true,
  },
  {
    id: 'repo-octocat-hello-world',
    owner: 'octocat',
    name: 'Hello-World',
    fullName: 'octocat/Hello-World',
    description: 'My first repository on GitHub!',
    isPrivate: false,
    defaultBranch: 'master',
    language: 'Markdown',
    stars: 2900,
    suggested: true,
  },
  {
    id: 'repo-github-gitignore',
    owner: 'github',
    name: 'gitignore',
    fullName: 'github/gitignore',
    description: 'A collection of useful .gitignore templates.',
    isPrivate: false,
    defaultBranch: 'main',
    language: 'Shell',
    stars: 165000,
    suggested: true,
  },
  {
    id: 'repo-github-opensource-guide',
    owner: 'github',
    name: 'opensource.guide',
    fullName: 'github/opensource.guide',
    description: 'Community guides for open source creators.',
    isPrivate: false,
    defaultBranch: 'main',
    language: 'HTML',
    stars: 14600,
    suggested: true,
  },
  {
    id: 'repo-github-explore',
    owner: 'github',
    name: 'explore',
    fullName: 'github/explore',
    description: 'Community-curated topic and collection pages on GitHub.',
    isPrivate: false,
    defaultBranch: 'main',
    language: 'Ruby',
    stars: 4600,
    suggested: false,
  },
];

export function filterSampleRepositories(query: string): OnboardingRepository[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return SAMPLE_REPOSITORIES;
  return SAMPLE_REPOSITORIES.filter((repository) =>
    `${repository.fullName} ${repository.description} ${repository.language}`.toLowerCase().includes(needle),
  );
}

export function sampleRepositoriesByIds(ids: string[]): OnboardingRepository[] {
  const wanted = new Set(ids);
  return SAMPLE_REPOSITORIES.filter((repository) => wanted.has(repository.id));
}
