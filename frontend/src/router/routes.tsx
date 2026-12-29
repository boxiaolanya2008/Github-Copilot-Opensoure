import { Route, Routes } from 'react-router-dom';

function Placeholder({ title }: { title: string }) {
  return (
    <div style={{ padding: 24 }}>
      <h1>{title}</h1>
    </div>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="*" element={<Placeholder title="Copilot" />} />
    </Routes>
  );
}
