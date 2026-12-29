import { NavigationHost } from '@/features/navigation';
import { AppRoutes } from './router/routes';
import { AppShell } from './shell';

export default function App() {
  return (
    <AppShell>
      <AppRoutes />
      <NavigationHost />
    </AppShell>
  );
}
