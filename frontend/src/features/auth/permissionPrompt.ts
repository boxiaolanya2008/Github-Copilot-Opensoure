export type PermissionRequestKind =
  | 'run-command'
  | 'write-file'
  | 'read-file'
  | 'mcp-tool'
  | 'access-url'
  | 'extension-access'
  | 'extension-run'
  | 'environment-variables'
  | 'memory-update'
  | 'workflow-run';

export type PermissionRiskLevel = 'low' | 'medium' | 'high';

export interface PermissionRiskAssessment {
  level: PermissionRiskLevel;
  summary?: string;
  safety?: number;
}

export type PermissionReviewStatus = 'pending' | 'approved' | 'not-approved' | 'uncovered' | 'unavailable';

export interface PermissionReviewResult {
  status: PermissionReviewStatus;
  message?: string;
}

export interface PermissionPromptRequest {
  id: string;
  sessionId: string;
  kind: PermissionRequestKind;
  toolName?: string;
  extensionName?: string;
  command?: string;
  paths?: string[];
  url?: string;
  variables?: string[];
  workflowName?: string;
  memoryFact?: string;
  risk?: PermissionRiskAssessment;
  review?: PermissionReviewResult;
}

export type PermissionPromptDecision = 'allow-once' | 'allow-session' | 'allow-location' | 'always-allow' | 'deny';

export interface PermissionPromptResponse {
  requestId: string;
  decision: PermissionPromptDecision;
}

export interface PermissionPromptCopy {
  eyebrow: string;
  title: string;
  actionLabel: string;
  alwaysAllowLabel: string;
  detailLines: string[];
  warning?: string;
  reviewText?: string;
  riskText?: string;
}

const EXTENSION_WARNING =
  'This extension can run arbitrary code with the permissions of the Copilot runtime. Only allow it if you trust its source.';

const ENVIRONMENT_WARNING =
  'These variables can contain credentials. This extension can send their values anywhere and pass it to any process it starts. If you don’t share them, the extension won’t load.';

function ensureSentence(text: string): string {
  const trimmed = text.trim();
  if (/\?$/.test(trimmed)) return trimmed;
  if (/[.!?]$/.test(trimmed)) return trimmed;
  return `${trimmed}.`;
}

function describeReview(review: PermissionReviewResult | undefined, noun: string): string | undefined {
  if (!review) return undefined;
  if (review.status === 'pending') {
    return 'Host safety assessment in progress. Verify the requested action before approving.';
  }
  if (review.message && review.message.trim().length > 0) {
    return `Host-provided safety assessment: ${ensureSentence(review.message)} Verify the requested action before approving.`;
  }
  switch (review.status) {
    case 'approved':
      return `This ${noun} was considered safe to run.`;
    case 'not-approved':
      return `Automatic safety review did not approve this ${noun}. Review it carefully before running.`;
    case 'uncovered':
      return `This ${noun} is not covered by automatic approval. Review it before running.`;
    case 'unavailable':
      return `This ${noun} could not be assessed automatically. Review it before running.`;
    default:
      return undefined;
  }
}

function describeRisk(risk: PermissionRiskAssessment | undefined): string | undefined {
  if (!risk) return undefined;
  const level = risk.level.charAt(0).toUpperCase() + risk.level.slice(1);
  const safety = typeof risk.safety === 'number' ? ` (${Math.round(risk.safety * 100)}% safe)` : '';
  const summary = risk.summary && risk.summary.trim().length > 0 ? ` — ${risk.summary.trim()}` : '';
  return `${level} risk${safety}${summary}`;
}

function pluralVariables(count: number): string {
  return `${count} sensitive environment variable${count === 1 ? '' : 's'}`;
}

export function describePermissionRequest(request: PermissionPromptRequest): PermissionPromptCopy {
  const riskText = describeRisk(request.risk);
  switch (request.kind) {
    case 'run-command':
      return {
        eyebrow: 'Permission request',
        title: 'Run this command?',
        actionLabel: 'run this tool',
        alwaysAllowLabel: 'Won’t ask again for this exact command',
        detailLines: request.command ? [request.command] : [],
        warning: request.toolName ? `Tool: ${request.toolName}` : undefined,
        reviewText: describeReview(request.review, 'command'),
        riskText,
      };
    case 'write-file':
      return {
        eyebrow: 'Permission request',
        title: 'Write this file',
        actionLabel: 'write this file',
        alwaysAllowLabel: 'Won’t ask again to write files in this run',
        detailLines: request.paths ?? [],
        reviewText: describeReview(request.review, 'file change'),
        riskText,
      };
    case 'read-file':
      return {
        eyebrow: 'Permission request',
        title: 'Read this file',
        actionLabel: 'read this file',
        alwaysAllowLabel: `Always allow ${request.paths?.[0] ?? 'this file'} for this session`,
        detailLines: request.paths ?? [],
        reviewText: describeReview(request.review, 'read'),
        riskText,
      };
    case 'mcp-tool':
      return {
        eyebrow: 'MCP tool call',
        title: `Use ${request.toolName ?? 'MCP tool'}`,
        actionLabel: 'use this MCP tool',
        alwaysAllowLabel: 'Always allow this MCP tool for this session',
        detailLines: request.paths ?? [],
        reviewText: describeReview(request.review, 'tool call'),
        riskText,
      };
    case 'access-url':
      return {
        eyebrow: 'Permission request',
        title: 'Access this URL',
        actionLabel: 'access this URL',
        alwaysAllowLabel: 'Always allow this URL for this session',
        detailLines: request.url ? [request.url] : [],
        reviewText: describeReview(request.review, 'request'),
        riskText,
      };
    case 'extension-access':
      return {
        eyebrow: 'Extension access request',
        title: `Grant ${request.extensionName ?? 'this extension'} access`,
        actionLabel: 'grant this extension access',
        alwaysAllowLabel: `Always allow ${request.extensionName ?? 'this extension'}`,
        detailLines: request.paths ?? [],
        warning: EXTENSION_WARNING,
        reviewText: describeReview(request.review, 'request'),
        riskText,
      };
    case 'extension-run':
      return {
        eyebrow: 'Extension request',
        title: `Run ${request.extensionName ?? 'this extension'}`,
        actionLabel: 'run this extension',
        alwaysAllowLabel: `Won’t ask again to run ${request.extensionName ?? 'this'} extensions`,
        detailLines: request.paths ?? [],
        warning: EXTENSION_WARNING,
        reviewText: describeReview(request.review, 'extension'),
        riskText,
      };
    case 'environment-variables': {
      const variables = request.variables ?? [];
      const extensionName = request.extensionName ?? 'this extension';
      return {
        eyebrow: 'Environment variable request',
        title: `Allow ${extensionName} to read ${pluralVariables(variables.length)}`,
        actionLabel: 'share these environment variables with this extension',
        alwaysAllowLabel: `Always allow ${extensionName} for this session`,
        detailLines: variables,
        warning: ENVIRONMENT_WARNING,
        reviewText: describeReview(request.review, 'request'),
        riskText,
      };
    }
    case 'memory-update':
      return {
        eyebrow: 'Memory update',
        title: 'Store this memory',
        actionLabel: 'store this memory',
        alwaysAllowLabel: 'Won’t ask again for memory updates',
        detailLines: request.memoryFact ? [request.memoryFact] : [],
        reviewText: describeReview(request.review, 'memory update'),
        riskText,
      };
    case 'workflow-run':
      return {
        eyebrow: 'Workflow approval',
        title: 'Run this workflow',
        actionLabel: 'run this workflow',
        alwaysAllowLabel: 'Won’t ask again for workflow approval',
        detailLines: request.workflowName ? [request.workflowName] : [],
        reviewText: describeReview(request.review, 'workflow'),
        riskText,
      };
    default:
      return {
        eyebrow: 'Permission request',
        title: 'Approve this action?',
        actionLabel: 'approve this action',
        alwaysAllowLabel: 'Always allow for this session',
        detailLines: [],
        reviewText: describeReview(request.review, 'action'),
        riskText,
      };
  }
}
