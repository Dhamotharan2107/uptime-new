import { Home, Monitor, Lock, Shield, Settings as SettingsIcon, StickyNote } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router';

export default function BottomNav() {
  const navigate = useNavigate();
  const location = useLocation();

  const navItems = [
    { path: '/dashboard', icon: Home, label: 'Overview' },
    { path: '/monitors', icon: Monitor, label: 'Monitors' },
    { path: '/notes', icon: StickyNote, label: 'Notes' },
    { path: '/vault', icon: Lock, label: 'Vault' },
    { path: '/settings', icon: SettingsIcon, label: 'Settings' },
  ];

  return (
    <div className="fixed bottom-0 left-0 right-0 border-t border-white/10 bg-card/85 px-4 py-3 backdrop-blur-xl shadow-[0_-18px_60px_rgba(0,0,0,0.35)]">
      <div className="mx-auto flex max-w-md items-center justify-around rounded-[22px] border border-white/10 bg-white/[0.05] px-3 py-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;
          return (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className={`flex min-w-[60px] flex-col items-center gap-1 rounded-[16px] px-3 py-2 transition-all duration-300 ${
                isActive
                  ? 'bg-white text-background shadow-[0_0_24px_rgba(255,255,255,0.18)]'
                  : 'text-muted hover:bg-white/[0.08] hover:text-foreground'
              }`}
            >
              <Icon
                size={24}
                className={isActive ? 'text-background' : 'text-current'}
              />
              <span
                className={`text-xs ${
                  isActive ? 'text-background' : 'text-current'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
