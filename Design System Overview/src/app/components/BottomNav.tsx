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
    <nav className="fixed inset-x-0 bottom-0 z-[100] bg-card/90 backdrop-blur-md border-t-2 border-black/5 pb-[env(safe-area-inset-bottom)]">
      <div className="flex items-center justify-around px-2 py-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;

          return (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className={`flex flex-col items-center justify-center rounded-2xl p-3 transition-colors ${
                isActive
                  ? 'text-primary bg-primary/10'
                  : 'text-muted-foreground hover:text-primary hover:bg-primary/5'
              }`}
            >
              <Icon size={22} strokeWidth={isActive ? 3 : 2} />
            </button>
          );
        })}
      </div>
    </nav>
  );
}
