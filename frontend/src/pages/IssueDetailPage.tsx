import { useSearchParams, useParams } from 'react-router-dom';
import { MyWorkDetailPane } from '@/features/myWork/MyWorkDetailPane';
import { IssueDetailView } from '@/features/workItems/IssueDetailView';

export default function IssueDetailPage() {
  const params = useParams<{ number?: string; owner?: string; repo?: string }>();
  const [searchParams] = useSearchParams();
  const routeOwner = params.owner?.trim() ?? '';
  const routeRepo = params.repo?.trim() ?? '';
  const repoParam = searchParams.get('repo')?.trim() ?? '';
  const [queryOwner = '', queryRepo = ''] = repoParam.includes('/') ? repoParam.split('/') : ['', ''];
  const owner = routeOwner || queryOwner;
  const repo = routeRepo || queryRepo;
  const parsedNumber = Number(params.number);
  const number = Number.isSafeInteger(parsedNumber) && parsedNumber > 0 ? parsedNumber : null;
  const backPath = owner && repo ? `/${owner}/${repo}/issues` : '/issues';

  return (
    <MyWorkDetailPane itemType="issue" className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <IssueDetailView owner={owner || null} repo={repo || null} number={number} backPath={backPath} />
    </MyWorkDetailPane>
  );
}
