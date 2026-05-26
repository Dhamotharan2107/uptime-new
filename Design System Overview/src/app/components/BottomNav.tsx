import { useEffect, useState } from 'react';
import { Home, Monitor, Lock, Settings as SettingsIcon, ShieldCheck, StickyNote } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router';

export default function BottomNav() {
  const navigate = useNavigate();
  const location = useLocation();
  const [raised, setRaised] = useState(false);

  useEffect(() => {
    const onScroll = () => setRaised(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navItems = [
    { path: '/dashboard', icon: Home, label: 'Overview' },
    { path: '/monitors', icon: Monitor, label: 'Monitors' },
    { path: '/notes', icon: StickyNote, label: 'Notes' },
    { path: '/vault', icon: Lock, label: 'Vault' },
    { path: '/settings', icon: SettingsIcon, label: 'Settings' },
  ];

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-50 px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] transition-all duration-300 ${
        raised ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-95'
      }`}
    >
      <div className="mx-auto flex max-w-xl items-center justify-around rounded-[28px] border border-white/12 bg-[rgba(10,14,30,0.88)] px-2 py-2 shadow-[0_-18px_60px_rgba(0,0,0,0.45)] backdrop-blur-2xl">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;
          return (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className={`pointer-events-auto flex min-w-[56px] flex-1 flex-col items-center gap-1 rounded-[18px] px-2 py-2 transition-all duration-300 ${
                isActive
                  ? 'bg-gradient-to-b from-white/95 to-white/75 text-background shadow-[0_0_24px_rgba(255,255,255,0.2)]'
                  : 'text-muted hover:bg-white/[0.08] hover:text-foreground'
              }`}
            >
              <Icon
                size={22}
                className={isActive ? 'text-background' : 'text-current'}
              />
              <span
                className={`hidden text-[10px] font-semibold tracking-[0.06em] sm:block ${
                  isActive ? 'text-background' : 'text-current'
                }`}
              >
                {item.label}
              </span>
              {isActive && <span className="h-1 w-1 rounded-full bg-background sm:hidden" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
