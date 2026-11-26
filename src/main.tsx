import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource/anton';
import './styles/global.css';
import './app/app.css';
import { App } from './app/App';

// The component gallery is a development tool: the dynamic import sits behind a constant condition,
// so production builds contain neither the page nor its sample data.
const Gallery = import.meta.env.DEV ? lazy(() => import('./gallery/Gallery')) : null;

function Root() {
  if (Gallery && new URLSearchParams(window.location.search).has('gallery')) {
    return (
      <Suspense fallback={null}>
        <Gallery />
      </Suspense>
    );
  }
  return <App />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
