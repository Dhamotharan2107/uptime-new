import { Home, Monitor, Lock, Settings as SettingsIcon, StickyNote, ShieldCheck, Server } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router';

const navItems = [
  { path: '/dashboard', icon: Home },
  { path: '/monitors', icon: Monitor },
  { path: '/servers', icon: Server },
  { path: '/notes', icon: StickyNote },
  { path: '/vault', icon: Lock },
  { path: '/authenticator', icon: ShieldCheck },
  { path: '/settings', icon: SettingsIcon },
];

export default function BottomNav() {
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <nav className="fixed inset-x-0 bottom-0 z-[100] pb-[env(safe-area-inset-bottom)]">
      <div className="mx-3 mb-3 rounded-2xl border border-white/10 bg-card/80 shadow-[0_8px_32px_rgba(0,0,0,0.35)] backdrop-blur-xl">
        <div className="flex items-center justify-around py-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;

            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                className={`relative flex h-10 w-10 items-center justify-center rounded-xl transition-all ${
                  isActive ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-primary'
                }`}
              >
                <Icon size={20} strokeWidth={isActive ? 2.5 : 1.8} />
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
