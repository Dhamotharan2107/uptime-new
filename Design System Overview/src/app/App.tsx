import { useEffect } from 'react';
import { RouterProvider } from 'react-router';
import { router } from './routes.tsx';
import { ThemeProvider } from './context/ThemeContext';
import PWAInstall from './components/PWAInstall';

const _origFetch = window.fetch.bind(window);
window.fetch = async (...args) => {
  const res = await _origFetch(...args);
  const url = typeof args[0] === 'string' ? args[0] : (args[0] as Request).url;
  if (res.status === 423 && url.startsWith('/api/') && window.location.pathname !== '/lock') {
    window.location.href = '/lock?next=' + encodeURIComponent(window.location.pathname);
  }
  if (res.status === 401) {
    if (url.startsWith('/api/')) {
      localStorage.removeItem('isLoggedIn');
      if (!window.location.pathname.startsWith('/login') && !window.location.pathname.startsWith('/register')) {
        window.location.href = '/login';
      }
    }
  }
  return res;
};

export default function App() {
  useEffect(() => {
    return () => {};
  }, []);

  return (
    <ThemeProvider>
      <RouterProvider router={router} />
      <PWAInstall />
    </ThemeProvider>
  );
}
