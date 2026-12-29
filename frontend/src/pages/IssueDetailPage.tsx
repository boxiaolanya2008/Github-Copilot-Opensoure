import { useSearchParams, useParams } from 'react-router-dom';
import { IssueDetailView } from '@/features/workItems/IssueDetailView';

export default function IssueDetailPage() {
  const params = useParams<{ number?: string }>();
  const [searchParams] = useSearchParams();
  const repoParam = searchParams.get('repo')?.trim() ?? '';
  const [owner = '', repo = ''] = repoParam.includes('/') ? repoParam.split('/') : ['', ''];
  const parsedNumber = Number(params.number);
  const number = Number.isSafeInteger(parsedNumber) && parsedNumber > 0 ? parsedNumber : null;

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <IssueDetailView owner={owner || null} repo={repo || null} number={number} backPath="/issues" />
    </div>
  );
}
