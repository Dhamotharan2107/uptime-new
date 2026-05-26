import { useState } from 'react';
import { Home, Monitor, Lock, Settings as SettingsIcon, StickyNote, ShieldCheck, Server, Menu, X } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router';

export default function BottomNav() {
  const navigate = useNavigate();
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);

  const navItems = [
    { path: '/dashboard', icon: Home, label: 'Home' },
    { path: '/monitors', icon: Monitor, label: 'Monitors' },
    { path: '/servers', icon: Server, label: 'Servers' },
    { path: '/notes', icon: StickyNote, label: 'Notes' },
    { path: '/vault', icon: Lock, label: 'Vault' },
    { path: '/authenticator', icon: ShieldCheck, label: 'Auth' },
    { path: '/settings', icon: SettingsIcon, label: 'Settings' },
  ];

  const toggleMenu = () => setIsOpen(!isOpen);

  return (
    <div className="fixed inset-x-0 bottom-0 z-[100] pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pointer-events-none">
      <div className="relative flex justify-center">
        {/* Semi-circular Menu Items */}
        {navItems.map((item, index) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;
          
          // Calculate angle for half-circle (180 degrees)
          // Spread from 180 to 0 (right to left)
          const angle = 180 - (index * (180 / (navItems.length - 1)));
          const radius = 100; // Radius in pixels
          const radian = (angle * Math.PI) / 180;
          
          // Offset calculations
          const x = isOpen ? Math.cos(radian) * radius : 0;
          const y = isOpen ? -Math.sin(radian) * radius : 0;

          return (
            <button
              key={item.path}
              onClick={() => {
                navigate(item.path);
                setIsOpen(false);
              }}
              className={`absolute pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full transition-all duration-500 ease-[cubic-bezier(0.175,0.885,0.32,1.275)] ${
                isActive ? 'bg-primary text-primary-foreground' : 'bg-card text-muted hover:text-foreground'
              } border border-white/10 shadow-lg`}
              style={{
                transform: `translate(${x}px, ${y}px) scale(${isOpen ? 1 : 0})`,
                opacity: isOpen ? 1 : 0,
                transitionDelay: `${isOpen ? index * 40 : 0}ms`,
              }}
            >
              <Icon size={20} />
              {/* Tooltip-like Label */}
              <span className={`absolute -top-8 whitespace-nowrap rounded bg-black/80 px-2 py-1 text-[10px] font-medium text-white transition-opacity duration-300 ${isOpen ? 'opacity-100' : 'opacity-0'}`}>
                {item.label}
              </span>
            </button>
          );
        })}

        {/* Main Floating Action Button */}
        <button
          onClick={toggleMenu}
          className={`pointer-events-auto relative z-[101] flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_8px_32px_rgba(139,92,246,0.35)] transition-all duration-300 active:scale-90 ${
            isOpen ? 'rotate-90' : 'rotate-0'
          }`}
        >
          {isOpen ? <X size={28} /> : <Menu size={28} />}
          
          {/* Active Indicator Ring */}
          {!isOpen && (
             <div className="absolute inset-[-4px] rounded-full border-2 border-primary/30 animate-ping opacity-20" />
          )}
        </button>
      </div>

      {/* Backdrop for closing when clicking outside */}
      {isOpen && (
        <div 
          className="fixed inset-0 z-[99] bg-black/20 backdrop-blur-[2px] pointer-events-auto"
          onClick={() => setIsOpen(false)}
        />
      )}
    </div>
  );
}
