import { useLocation, useParams } from 'react-router-dom';
import { SoftwareFactoryView } from '@/features/softwareFactories/SoftwareFactoryView';

const SECTION_LABELS: Record<string, string> = {
  overview: 'Overview',
  runs: 'Runs',
  configuration: 'Configuration',
};

export default function SoftwareFactoriesPage() {
  const params = useParams<{ automationId?: string; factoryId?: string; section?: string }>();
  const location = useLocation();
  const segments = location.pathname.split('/').filter(Boolean);
  const afterBase = segments.slice(1);
  const id = params.automationId ?? params.factoryId ?? afterBase[0];
  const sectionKey = params.section ?? (afterBase[0] && SECTION_LABELS[afterBase[0]] ? afterBase[0] : afterBase[1]);
  return <SoftwareFactoryView factoryId={id} section={sectionKey ? SECTION_LABELS[sectionKey] ?? sectionKey : undefined} />;
}
