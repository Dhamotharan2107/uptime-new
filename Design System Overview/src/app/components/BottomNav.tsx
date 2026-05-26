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
    <div className="fixed inset-x-0 bottom-0 z-[100] pb-[calc(env(safe-area-inset-bottom)+2rem)] pointer-events-none">
      <div className="relative flex justify-center">
        {/* Semi-circular Menu Items */}
        {navItems.map((item, index) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;
          
          // Calculate angle for half-circle (180 degrees)
          // Spread from 180 to 0 (right to left)
          const angle = 195 - (index * (210 / (navItems.length - 1)));
          const radius = 125; // Radius in pixels
          const radian = (angle * Math.PI) / 180;
          
          // Offset calculations
          const x = isOpen ? Math.cos(radian) * radius : 0;
          const y = isOpen ? -Math.sin(radian) * radius : 0;

          return (
            <button
              key={item.path}
              onClick={(e) => {
                e.stopPropagation();
                navigate(item.path);
                setIsOpen(false);
              }}
              className={`absolute pointer-events-auto flex h-14 w-14 items-center justify-center rounded-2xl transition-all duration-500 ease-[cubic-bezier(0.175,0.885,0.32,1.275)] border-4 shadow-2xl ${
                isActive 
                  ? 'bg-primary border-primary/20 text-white scale-125' 
                  : 'bg-card border-black/5 text-muted-foreground hover:text-primary'
              }`}
              style={{
                transform: `translate(${x}px, ${y}px) scale(${isOpen ? 1 : 0}) rotate(${isOpen ? 0 : -180}deg)`,
                opacity: isOpen ? 1 : 0,
                transitionDelay: `${isOpen ? index * 50 : 0}ms`,
                zIndex: 105,
              }}
            >
              <Icon size={24} strokeWidth={isActive ? 3 : 2} />
              {/* Tooltip-like Label */}
              <span className={`absolute -top-12 whitespace-nowrap rounded-lg bg-black/90 px-3 py-1.5 text-[10px] font-black uppercase tracking-widest text-white transition-all duration-300 ${
                isOpen ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-4 scale-50'
              }`}>
                {item.label}
                <div className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-black/90" />
              </span>
            </button>
          );
        })}

        {/* Main Floating Action Button */}
        <button
          onClick={toggleMenu}
          className={`pointer-events-auto relative z-[110] flex h-16 w-16 items-center justify-center rounded-[28px] bg-primary text-primary-foreground border-4 border-black/10 shadow-[0_12px_32px_rgba(139,92,246,0.4)] transition-all duration-500 active:scale-90 ${
            isOpen ? 'rotate-180 scale-90' : 'rotate-0 hover:scale-110'
          }`}
        >
          {isOpen ? <X size={32} strokeWidth={3} /> : <Menu size={32} strokeWidth={3} />}
          
          {/* Active Indicator Ring */}
          {!isOpen && (
             <div className="absolute inset-[-6px] rounded-[28px] border-4 border-primary/30 animate-ping opacity-20" />
          )}
        </button>
      </div>

      {/* Backdrop for closing when clicking outside */}
      <div 
        className={`fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm transition-opacity duration-300 pointer-events-auto ${
          isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => setIsOpen(false)}
      />
    </div>
  );
}
