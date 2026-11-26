import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource/anton';
import './styles/global.css';

// The component gallery is a development tool: the dynamic import sits behind a constant condition,
// so production builds contain neither the page nor its sample data.
const Gallery = import.meta.env.DEV ? lazy(() => import('./gallery/Gallery')) : null;

function App() {
  if (Gallery && new URLSearchParams(window.location.search).has('gallery')) {
    return (
      <Suspense fallback={null}>
        <Gallery />
      </Suspense>
    );
  }
  return <main className="ds-app">The migration experience is being built.</main>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
