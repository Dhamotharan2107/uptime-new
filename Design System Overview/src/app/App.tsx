import { useEffect } from 'react';
import { RouterProvider } from 'react-router';
import { router } from './routes.tsx';
import { ThemeProvider } from './context/ThemeContext';
import PWAInstall from './components/PWAInstall';

const _origFetch = window.fetch.bind(window);

const isLoggedIn = () => localStorage.getItem('isLoggedIn') === 'true';

async function refreshSession(): Promise<boolean> {
  try {
    const r = await _origFetch('/api/refresh', { method: 'POST' });
    if (r.ok) {
      const d = await r.json().catch(() => ({}));
      return !!d.ok;
    }
    return false;
  } catch {
    return false;
  }
}

window.fetch = async (...args) => {
  let res = await _origFetch(...args);
  const url = typeof args[0] === 'string' ? args[0] : (args[0] as Request).url;
  if (res.status === 423 && url.startsWith('/api/') && window.location.pathname !== '/lock') {
    window.location.href = '/lock?next=' + encodeURIComponent(window.location.pathname);
  }
  if (res.status === 401 && url.startsWith('/api/') && !url.endsWith('/api/refresh')) {
    // The session cookie may be expired but still refreshable. Try to renew it
    // once and silently retry the original request before logging the user out.
    const refreshed = await refreshSession();
    if (refreshed) {
      res = await _origFetch(...args);
    } else {
      localStorage.removeItem('isLoggedIn');
      localStorage.removeItem('userName');
      if (!window.location.pathname.startsWith('/login') && !window.location.pathname.startsWith('/register')) {
        window.location.href = '/login';
      }
    }
  }
  return res;
};

export default function App() {
  useEffect(() => {
    // Proactively renew the session on load and periodically while the user is
    // active, so an idle/reopened tab never falls out of a valid session.
    if (isLoggedIn()) refreshSession();
    const timer = setInterval(() => {
      if (isLoggedIn() && document.visibilityState === 'visible') refreshSession();
    }, 6 * 60 * 60 * 1000);
    return () => {
      clearInterval(timer);
    };
  }, []);

  return (
    <ThemeProvider>
      <RouterProvider router={router} />
      <PWAInstall />
    </ThemeProvider>
  );
}
