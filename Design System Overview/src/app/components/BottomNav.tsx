import { Home, Monitor, Lock, Settings as SettingsIcon, StickyNote, ShieldCheck, Server } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router';

const navItems = [
  { path: '/dashboard', icon: Home, label: 'Home' },
  { path: '/monitors', icon: Monitor, label: 'Monitors' },
  { path: '/servers', icon: Server, label: 'Servers' },
  { path: '/notes', icon: StickyNote, label: 'Notes' },
  { path: '/vault', icon: Lock, label: 'Vault' },
  { path: '/authenticator', icon: ShieldCheck, label: '2FA' },
  { path: '/settings', icon: SettingsIcon, label: 'Settings' },
];

export default function BottomNav() {
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <nav className="fixed inset-x-0 bottom-0 z-[100] pb-[env(safe-area-inset-bottom)]">
      <div className="mx-3 mb-3 rounded-2xl border border-white/10 bg-card/80 shadow-[0_8px_32px_rgba(0,0,0,0.35)] backdrop-blur-xl">
        <div className="flex items-center justify-around px-1 py-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;

            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                className="relative flex flex-col items-center justify-center gap-0.5 px-2 py-1.5 transition-all"
              >
                {isActive && (
                  <span className="absolute inset-0 rounded-xl bg-primary/15" />
                )}
                <span className={`relative z-10 flex items-center justify-center rounded-lg p-1 transition-all ${isActive ? 'text-primary' : 'text-muted-foreground'}`}>
                  <Icon size={20} strokeWidth={isActive ? 2.5 : 1.8} />
                </span>
                <span className={`relative z-10 text-[10px] font-medium leading-none transition-all ${isActive ? 'text-primary' : 'text-muted-foreground/70'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
