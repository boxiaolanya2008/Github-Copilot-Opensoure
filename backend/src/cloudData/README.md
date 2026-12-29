# backend/src/cloudData

Local persistence + kcool.work proxy for cloud business data (projects, workflows, runs, Takeoff, Dreaming,
Software Factories). Used by `backend/src/commands/cloudProjects.ts` (R2-11) and covered by
`backend/test/cloud-data.test.ts`.

## Storage

Records live in the SQLite `records` table (`backend/src/db.ts`) under these collections:

| Resource | Collection |
|---|---|
| projects | `cloud:projects` |
| workflows | `cloud:workflows` |
| runs | `cloud:runs` |
| takeoff | `cloud:takeoff` |
| dreams | `cloud:dreams` |
| factories | `cloud:factories` |

When a collection is empty and seeding is enabled (the default), `list`/`get`/`start` calls insert deterministic
demo records that satisfy the shared types in `shared/src/domain/cloud.ts` (`CloudProject`, `CloudWorkflow`,
`CloudWorkflowRun`, `CloudTakeoffProject`, `CloudDreamRun`, `CloudFactory`).

The cloud session is read from the `kv` table key `cloud_session` (written by `backend/src/cloud/store.ts`):
`{ token, account, expiresAt?, baseUrl? }`. Expired or missing sessions disable the proxy.

## Proxy behaviour

When a bearer token is available (explicit `options.token`, or stored `cloud_session` that has not expired) and
`options.proxy !== false`, each method first forwards to the cloud API:

- base URL: `options.baseUrl` → session `baseUrl` → `CLOUD_API_BASE` env → `http://kcool.work`
- endpoint: `GET|POST <base>/api/<resource>.php` (resource = `projects`, `workflows`, `runs`, `takeoff`,
  `dreams`, `factories`); on HTTP 404/405 it retries `<base>/api/<resource>`
- headers: `Authorization: Bearer <token>`, `Accept: application/json`, plus `Content-Type: application/json`
  for POST bodies
- GET lists send `query`, `limit`, `cursor`; GET items send `id`; POST bodies use snake_case (`workflow_id`,
  `branch`, `prompt`)

Response unwrapping accepts a raw array/object, `{ items }`, `{ item }`, `{ data: ... }`, `{ project }`,
`{ workflow }`, `{ run }`, `{ dream }`, `{ factory }`, `{ takeoff_project }` and their two-level combinations.

Any cloud failure (network error, timeout, non-2xx, unparsable shape) is swallowed and the call falls back to
the local store. Every result carries `source: 'cloud' | 'local'`.

## Exports (`backend/src/cloudData/store.ts`)

```ts
export const CLOUD_DATA_COLLECTIONS: { projects: 'cloud:projects'; workflows: 'cloud:workflows'; runs: 'cloud:runs'; takeoff: 'cloud:takeoff'; dreams: 'cloud:dreams'; factories: 'cloud:factories' };
export type CloudDataResource = keyof typeof CLOUD_DATA_COLLECTIONS;
export const CLOUD_SESSION_KV_KEY = 'cloud_session';
export const CLOUD_BASE_URL_ENV = 'CLOUD_API_BASE';
export const DEFAULT_CLOUD_DATA_BASE_URL = 'http://kcool.work';
export const DEFAULT_CLOUD_PROXY_TIMEOUT_MS = 4000;
export const CLOUD_DATA_ERROR_CODES: {
  invalidRequest: 'invalid_request';
  projectNotFound: 'project_not_found';
  workflowNotFound: 'workflow_not_found';
  takeoffProjectNotFound: 'takeoff_project_not_found';
  dreamNotFound: 'dream_not_found';
  factoryNotFound: 'factory_not_found';
  cloudUnavailable: 'cloud_unavailable';
  invalidResponse: 'invalid_response';
  timeout: 'timeout';
};
export class CloudDataError extends Error { readonly code: CloudDataErrorCode; readonly status?: number }
export function seedCloudData(db: DatabaseSync, resource?: CloudDataResource): void;

export type CloudDataFetch = (input: string, init?: RequestInit) => Promise<Response>;
export interface CloudDataOptions {
  fetchImpl?: CloudDataFetch;
  baseUrl?: string | null;   // overrides session/env/default
  token?: string | null;     // when the key is present it replaces the stored session token (null = no proxy)
  now?: () => string;        // clock injection for tests
  seed?: boolean;            // default true
  proxy?: boolean;           // default true
  proxyTimeoutMs?: number;   // default 4000
  accountId?: string | null; // account id used for locally created records
  env?: Record<string, string | undefined>; // defaults to process.env
}
export function createCloudDataStore(db: DatabaseSync, options?: CloudDataOptions): CloudDataStore;
```

`CloudDataStore` methods (all async, return the shared `CloudListResult<T>` / `CloudItemResult<T>` shapes
`{ items, source, total }` / `{ item, source }`):

```ts
listProjects(params?: CloudListQuery): Promise<CloudProjectListResult>
createProject(input: CloudCreateProjectInput): Promise<CloudProjectResult>
getProject(id: string): Promise<CloudProjectResult>
listWorkflows(params?: CloudListQuery): Promise<CloudWorkflowListResult>
getWorkflow(id: string): Promise<CloudWorkflowResult>
startWorkflowRun(input: CloudStartWorkflowRunInput): Promise<CloudWorkflowRunResult>
listTakeoffProjects(params?: CloudListQuery): Promise<CloudTakeoffProjectListResult>
getTakeoffProject(id: string): Promise<CloudTakeoffProjectResult>
listDreams(params?: CloudListQuery): Promise<CloudDreamRunListResult>
startDream(input?: CloudStartDreamInput): Promise<CloudDreamRunResult>
listFactories(params?: CloudListQuery): Promise<CloudFactoryListResult>
createFactory(input: CloudCreateFactoryInput): Promise<CloudFactoryResult>
getFactory(id: string): Promise<CloudFactoryResult>
```

Notes:

- `list*` accepts `{ query?, limit?, cursor? }`; `query` matches case-insensitively across the serialized record.
- `createProject` requires `name`; optional `repository: { owner, name }` becomes a `CloudProjectRepository`.
- `startWorkflowRun` requires an existing, enabled local workflow when the cloud is unavailable; unknown id
  throws `workflow_not_found`, disabled throws `invalid_request`.
- `startDream` defaults to `scope: 'personal'`, `kind: 'memory_curation'`, `status: 'running'`, `outcome: 'unknown'`.
- `createFactory` requires `name` and `repository: { owner, name }`.
- Missing records throw `CloudDataError` with `project_not_found` / `workflow_not_found` /
  `takeoff_project_not_found` / `factory_not_found`; bad input throws `invalid_request`.

## Usage in commands

```ts
import { createCloudDataStore } from '../cloudData/store';

const cloudData = createCloudDataStore(db);
const { items, source } = await cloudData.listProjects();
```

`CloudDataError` is a plain `Error` with a `code` property, so command handlers can rethrow it as-is and let
`server.ts` emit `{ error, error_code }` (or map the code to their own command error class).
