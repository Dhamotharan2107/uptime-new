import { Home, Monitor, Lock, Settings as SettingsIcon, StickyNote, ShieldCheck, Server, X, LayoutGrid } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router';
import { useState } from 'react';

const navItems = [
  { path: '/dashboard', icon: Home },
  { path: '/monitors', icon: Monitor },
  { path: '/servers', icon: Server },
  { path: '/notes', icon: StickyNote },
  { path: '/vault', icon: Lock },
  { path: '/authenticator', icon: ShieldCheck },
  { path: '/settings', icon: SettingsIcon },
];

const N = navItems.length;
const R = 112;

export default function BottomNav() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const go = (path: string) => { navigate(path); setOpen(false); };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-[90] bg-black/30 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        />
      )}

      <div
        className="fixed bottom-7 left-1/2 z-[100] -translate-x-1/2"
        style={{ width: 56, height: 56 }}
      >
        {navItems.map((item, i) => {
          const Icon = item.icon;
          const deg = 180 - (i / (N - 1)) * 180;
          const rad = (deg * Math.PI) / 180;
          const tx = Math.cos(rad) * R;
          const ty = -Math.sin(rad) * R;
          const active = location.pathname === item.path;

          return (
            <button
              key={item.path}
              onClick={() => go(item.path)}
              style={{
                position: 'absolute',
                left: '50%',
                top: '50%',
                width: 44,
                height: 44,
                opacity: open ? 1 : 0,
                pointerEvents: open ? 'auto' : 'none',
                transform: open
                  ? `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px)) scale(1)`
                  : 'translate(-50%, -50%) scale(0.4)',
                transition: open
                  ? `transform 0.42s cubic-bezier(0.34,1.56,0.64,1) ${i * 0.045}s, opacity 0.2s ease ${i * 0.045}s`
                  : `transform 0.22s ease, opacity 0.15s ease`,
              }}
              className={`flex items-center justify-center rounded-full border-2 shadow-lg ${
                active
                  ? 'bg-primary text-white border-primary/40 shadow-[0_4px_20px_rgba(139,92,246,0.5)]'
                  : 'bg-card/95 text-muted-foreground border-white/20'
              }`}
            >
              <Icon size={19} strokeWidth={active ? 2.5 : 1.8} />
            </button>
          );
        })}

        <button
          onClick={() => setOpen(v => !v)}
          className={`absolute inset-0 z-[1] flex items-center justify-center rounded-full border border-white/20 shadow-[0_8px_32px_rgba(0,0,0,0.35)] transition-all duration-300 ${
            open ? 'bg-card text-foreground scale-95' : 'bg-primary text-white scale-100'
          }`}
        >
          {open
            ? <X size={22} />
            : <LayoutGrid size={22} />
          }
        </button>
      </div>
    </>
  );
}
