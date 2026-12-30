import { Suspense, useEffect, useState } from 'react';
import { RouterProvider } from 'react-router';
import { Splash } from '@/components/ui/splash';
import { preloadOnIntent } from './page-loading';
import { AppProvider } from './provider';
import { createAppRouter, routes } from './router';

export function App() {
  const [router] = useState(createAppRouter);
  useEffect(() => preloadOnIntent(routes), []);
  return (
    <AppProvider>
      {/* While texts load, the boot screen stays instead of a blank page between two splashes. */}
      <Suspense fallback={<Splash />}>
        <RouterProvider router={router} />
      </Suspense>
    </AppProvider>
  );
}
