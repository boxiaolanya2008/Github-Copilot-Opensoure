import type { SkillOption } from './types';

export const DEFAULT_SKILLS: SkillOption[] = [
  { name: 'code-review', description: 'Review the current diff for bugs and regressions' },
  { name: 'explain', description: 'Explain how a file or symbol works' },
  { name: 'write-tests', description: 'Generate focused unit tests for a module' },
  { name: 'fix-tests', description: 'Diagnose and repair failing tests' },
  { name: 'documentation', description: 'Write or update README and docs' },
  { name: 'refactor', description: 'Simplify and restructure code without changing behavior' },
  { name: 'git-commit', description: 'Draft a commit message from staged changes' },
  { name: 'pull-request', description: 'Prepare a pull request summary and checklist' },
];

export function filterSkills(query: string, skills: SkillOption[] = DEFAULT_SKILLS): SkillOption[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return skills;
  const prefix: SkillOption[] = [];
  const contains: SkillOption[] = [];
  for (const skill of skills) {
    const name = skill.name.toLowerCase();
    if (name.startsWith(normalized)) prefix.push(skill);
    else if (name.includes(normalized) || skill.description?.toLowerCase().includes(normalized)) contains.push(skill);
  }
  return [...prefix, ...contains];
}

export function mergeSkillOptions(custom: SkillOption[] | undefined): SkillOption[] {
  if (!custom || custom.length === 0) return DEFAULT_SKILLS;
  const seen = new Set(DEFAULT_SKILLS.map((skill) => skill.name));
  return [...DEFAULT_SKILLS, ...custom.filter((skill) => !seen.has(skill.name))];
}
