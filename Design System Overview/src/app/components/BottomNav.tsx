import { Home, Monitor, Lock, Settings as SettingsIcon, StickyNote, ShieldCheck, Server, X, LayoutGrid, CalendarDays } from 'lucide-react';
import logoUrl from '../../assets/logoData';
import { useNavigate, useLocation } from 'react-router';
import { useState } from 'react';

const navItems = [
  { path: '/dashboard', icon: Home, label: 'Dashboard' },
  { path: '/monitors', icon: Monitor, label: 'Monitors' },
  { path: '/servers', icon: Server, label: 'Servers' },
  { path: '/notes', icon: StickyNote, label: 'Notes' },
  { path: '/daily', icon: CalendarDays, label: 'Daily' },
  { path: '/vault', icon: Lock, label: 'Vault' },
  { path: '/authenticator', icon: ShieldCheck, label: 'Authenticator' },
  { path: '/settings', icon: SettingsIcon, label: 'Settings' },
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
      {/* ── Desktop Sidebar ── */}
      <aside className="hidden md:flex fixed left-0 top-0 h-full w-64 flex-col bg-card border-r border-border z-50 shadow-sm">
        {/* Brand */}
        <div className="px-5 py-4 border-b border-border flex-shrink-0">
          <div className="flex items-center gap-3">
            <img src={logoUrl} alt="OpenTrack" className="h-10 w-10 rounded-xl object-cover flex-shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-foreground">OpenTrack</div>
              <div className="text-[10px] text-muted-foreground font-medium leading-tight">by OpenDrap</div>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.path;
            return (
              <button
                key={item.path}
                onClick={() => go(item.path)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all group ${
                  active
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                }`}
              >
                <Icon size={20} strokeWidth={active ? 2.5 : 1.8} className="flex-shrink-0" />
                <span className={`text-sm flex-1 ${active ? 'font-semibold' : 'font-medium'}`}>{item.label}</span>
                {active && <div className="w-1.5 h-1.5 rounded-full bg-primary flex-shrink-0" />}
              </button>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-border flex-shrink-0">
          <a href="https://opendrap.website" target="_blank" rel="noopener noreferrer" className="block text-[10px] text-muted-foreground font-medium text-center hover:text-primary transition-colors">opendrap.website</a>
        </div>
      </aside>

      {/* ── Mobile Arc FAB ── */}
      {open && (
        <div
          className="fixed inset-0 z-[90] bg-black/30 backdrop-blur-sm md:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <div
        className="fixed bottom-7 left-1/2 z-[100] -translate-x-1/2 md:hidden"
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
              <Icon size={22} strokeWidth={active ? 2.5 : 1.8} />
            </button>
          );
        })}

        <button
          onClick={() => setOpen(v => !v)}
          className={`absolute inset-0 z-[1] flex items-center justify-center rounded-full border border-white/20 shadow-[0_8px_32px_rgba(0,0,0,0.35)] transition-all duration-300 ${
            open ? 'bg-card text-foreground scale-95' : 'bg-primary text-white scale-100'
          }`}
        >
          {open ? <X size={22} /> : <LayoutGrid size={22} />}
        </button>
      </div>
    </>
  );
}
