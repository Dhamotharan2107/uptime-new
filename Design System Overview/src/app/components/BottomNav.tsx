import { useEffect, useState } from 'react';
import { Home, Monitor, Lock, Settings as SettingsIcon, StickyNote, ShieldCheck, Server } from 'lucide-react';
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
    { path: '/dashboard', icon: Home, label: 'Home', emoji: '🏠' },
    { path: '/monitors', icon: Monitor, label: 'Monitors', emoji: '📡' },
    { path: '/servers', icon: Server, label: 'Servers', emoji: '🖥️' },
    { path: '/notes', icon: StickyNote, label: 'Notes', emoji: '📝' },
    { path: '/vault', icon: Lock, label: 'Vault', emoji: '🔐' },
    { path: '/authenticator', icon: ShieldCheck, label: 'Auth', emoji: '🔑' },
    { path: '/settings', icon: SettingsIcon, label: 'Settings', emoji: '⚙️' },
  ];

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-50 px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] transition-all duration-300 ${
        raised ? 'translate-y-0 opacity-100' : 'translate-y-0.5 opacity-95'
      }`}
    >
      <div className="mx-auto flex max-w-xl items-center justify-around rounded-[28px] border border-pink-100 bg-white/90 px-2 py-2 shadow-[0_-4px_30px_rgba(244,114,182,0.18)] backdrop-blur-2xl">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;
          return (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className={`pointer-events-auto flex min-w-[56px] flex-1 flex-col items-center gap-1 rounded-2xl px-2 py-2 transition-all duration-200 ${
                isActive
                  ? 'bg-gradient-to-b from-pink-100 to-purple-100 text-pink-600 shadow-sm'
                  : 'text-gray-400 hover:text-gray-600 hover:bg-gray-50'
              }`}
            >
              <Icon
                size={21}
                strokeWidth={isActive ? 2.2 : 1.8}
                className={isActive ? 'text-pink-500' : 'text-current'}
              />
              <span
                className={`text-[10px] font-semibold tracking-wide ${
                  isActive ? 'text-pink-500' : 'text-current'
                }`}
              >
                {item.label}
              </span>
              {isActive && <span className="h-1 w-4 rounded-full bg-gradient-to-r from-pink-400 to-purple-400" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
