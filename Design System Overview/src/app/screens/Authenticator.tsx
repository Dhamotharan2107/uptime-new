import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  Check, Copy, Plus, QrCode, Search, Star, Trash2, X,
  Upload, Download, ShieldCheck, Clock, RefreshCw,
  Globe, Briefcase, Wallet, Users, ShoppingCart, Gamepad2,
  LayoutGrid, List, Key, Eye, EyeOff, Command, ArrowUpDown,
  Monitor, Smartphone, Table2, FileJson, AlertTriangle,
  Wifi, WifiOff, ChevronRight, ExternalLink, PanelRightClose,
  Settings, Palette, Layers, Bell, SlidersHorizontal,
  Sun, Moon, Bookmark, Sparkles, MoveLeft, Timer,
} from 'lucide-react';
import BottomNav from '../components/BottomNav';
import QRScanner from '../components/QRScanner';
import { useTheme } from '../context/ThemeContext';

type AuthAccount = {
  id: number;
  name?: string;
  issuer?: string;
  secret?: string;
  category?: string;
  favorite?: number;
  current_code?: string;
  remaining?: number;
  period?: number;
  algorithm?: string;
  digits?: number;
};

type Toast = { id: number; message: string; type?: 'success' | 'error' | 'info' };
type ViewMode = 'compact' | 'grid' | 'list' | 'stacked';
type DragStatus = 'idle' | 'dragging' | 'processing' | 'error' | 'success';

const BACKUP_KEY = 'auth_last_backup';
const BACKUP_INTERVAL_DAYS = 7;

const CATEGORIES = [
  { key: 'All', icon: LayoutGrid, color: '#6D4AFF' },
  { key: 'Personal', icon: Users, color: '#00D26A' },
  { key: 'Work', icon: Briefcase, color: '#3182CE' },
  { key: 'Finance', icon: Wallet, color: '#FFB020' },
  { key: 'Social', icon: Globe, color: '#00B5D8' },
  { key: 'Shopping', icon: ShoppingCart, color: '#DD6B20' },
  { key: 'Gaming', icon: Gamepad2, color: '#D53F8C' },
];

const GRADIENTS: [string, string][] = [
  ['#6D4AFF', '#8B5CF6'], ['#FF5C7A', '#FF8A9E'], ['#00D26A', '#34D399'],
  ['#FFB020', '#FFD666'], ['#3182CE', '#60A5FA'], ['#D53F8C', '#F472B6'],
  ['#DD6B20', '#FB923C'], ['#00B5D8', '#22D3EE'], ['#38A169', '#4ADE80'],
  ['#7C3AED', '#A78BFA'], ['#EC4899', '#F9A8D4'], ['#14B8A6', '#5EEAD4'],
];

const VIEW_OPTIONS: { key: ViewMode; icon: any; label: string }[] = [
  { key: 'compact', icon: Table2, label: 'Compact' },
  { key: 'grid', icon: LayoutGrid, label: 'Grid' },
  { key: 'list', icon: List, label: 'List' },
  { key: 'stacked', icon: Layers, label: 'Stacked' },
];

function serviceGradient(name = ''): [string, string] {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return GRADIENTS[Math.abs(h) % GRADIENTS.length];
}

function fmtCode(code = '') {
  const c = code.replace(/\s/g, '');
  if (c.length === 6) return `${c.slice(0,3)} ${c.slice(3)}`;
  if (c.length === 8) return `${c.slice(0,4)} ${c.slice(4)}`;
  return code;
}

function ServiceAvatar({ name, issuer, size = 'md' }: { name?: string; issuer?: string; size?: 'sm' | 'md' | 'lg' }) {
  const svc = (issuer || name || '').trim();
  const domain = svc.toLowerCase().replace(/[^a-z0-9]/g, '') + '.com';
  const initial = (name || issuer || '?')[0].toUpperCase();
  const [gradFrom, gradTo] = serviceGradient(svc);
  const dims = size === 'sm' ? 'h-9 w-9 text-sm' : size === 'lg' ? 'h-14 w-14 text-xl' : 'h-12 w-12 text-lg';
  const iconPad = size === 'sm' ? 'p-1.5' : size === 'lg' ? 'p-3' : 'p-2.5';
  return (
    <div
      className={`relative flex ${dims} shrink-0 items-center justify-center rounded-2xl text-white font-bold shadow-lg overflow-hidden ring-2 ring-white/10`}
      style={{ background: `linear-gradient(135deg, ${gradFrom}, ${gradTo})` }}
    >
      <span className="relative z-10 drop-shadow-sm">{initial}</span>
      {svc && (
        <img
          src={`https://www.google.com/s2/favicons?sz=32&domain=${domain}`}
          alt=""
          className={`absolute inset-0 w-full h-full ${iconPad} object-contain bg-white/20 backdrop-blur-sm`}
          onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
        />
      )}
    </div>
  );
}

function CountdownRing({ remaining, period, size = 'md' }: { remaining: number; period: number; size?: 'sm' | 'md' }) {
  const dim = size === 'sm' ? 36 : 52;
  const r = size === 'sm' ? 12 : 18;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - Math.max(0, remaining) / period);
  const urgent = remaining <= 5;
  const pct = remaining / period;
  const strokeColor = urgent ? '#FF5C7A' : pct < 0.25 ? '#FFB020' : '#6D4AFF';
  return (
    <div style={{ width: dim, height: dim }} className={`relative flex items-center justify-center ${urgent ? 'animate-pulse' : ''}`}>
      <svg width={dim} height={dim} viewBox={`0 0 ${dim} ${dim}`} className="absolute inset-0 -rotate-90">
        <circle cx={dim/2} cy={dim/2} r={r} fill="none" strokeWidth="3" className="stroke-white/8" />
        <circle
          cx={dim/2} cy={dim/2} r={r} fill="none" strokeWidth="3"
          stroke={strokeColor}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 0.9s linear', filter: `drop-shadow(0 0 4px ${strokeColor}40)` }}
        />
      </svg>
      <span className={`relative z-10 text-[10px] font-bold tabular-nums ${urgent ? 'text-[#FF5C7A]' : 'text-[#A0A4B8]'}`}>
        {Math.max(0, Math.round(remaining))}
      </span>
    </div>
  );
}

function SkeletonCard({ variant = 'grid' }: { variant?: 'compact' | 'grid' | 'list' | 'stacked' }) {
  if (variant === 'compact') {
    return (
      <div className="flex items-center gap-2.5 rounded-xl bg-card/40 border border-white/5 p-3 animate-pulse">
        <div className="h-9 w-9 rounded-xl bg-white/5" />
        <div className="flex-1 space-y-1.5">
          <div className="h-2.5 w-20 rounded-full bg-white/5" />
          <div className="h-5 w-28 rounded-full bg-white/5" />
        </div>
        <div className="h-9 w-9 rounded-full bg-white/5" />
      </div>
    );
  }
  return (
    <div className="rounded-2xl bg-card/40 border border-white/5 p-5 overflow-hidden relative">
      <div className="absolute inset-0 shimmer-surface" />
      <div className="relative flex items-start justify-between mb-4">
        <div className="h-12 w-12 rounded-2xl bg-white/5" />
        <div className="h-[52px] w-[52px] rounded-full bg-white/5" />
      </div>
      <div className="space-y-2 mb-4">
        <div className="h-3 w-24 rounded-full bg-white/5" />
        <div className="h-9 w-40 rounded-full bg-white/5" />
      </div>
      <div className="flex gap-2">
        {Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-8 w-8 rounded-lg bg-white/5" />)}
      </div>
    </div>
  );
}

function ToastItem({ toast, onRemove }: { toast: Toast; onRemove: (id: number) => void }) {
  useEffect(() => { const t = setTimeout(() => onRemove(toast.id), 3000); return () => clearTimeout(t); }, [toast.id, onRemove]);
  const colors: Record<string, string> = {
    success: 'border-[#00D26A]/20 bg-[#00D26A]/10 text-[#00D26A]',
    error: 'border-[#FF5C7A]/20 bg-[#FF5C7A]/10 text-[#FF5C7A]',
    info: 'border-[#6D4AFF]/20 bg-[#6D4AFF]/10 text-[#6D4AFF]',
  };
  const icons: Record<string, any> = { success: Check, error: X, info: ShieldCheck };
  const Icon = icons[toast.type || 'info'];
  return (
    <div className={`flex items-center gap-3 rounded-xl border backdrop-blur-xl px-4 py-3 shadow-2xl animate-[toastSlideIn_0.35s_cubic-bezier(0.16,1,0.3,1)] ${colors[toast.type || 'info']}`}>
      <Icon size={16} strokeWidth={2.5} />
      <span className="text-sm font-medium flex-1">{toast.message}</span>
      <button onClick={() => onRemove(toast.id)} className="opacity-40 hover:opacity-100 transition-opacity"><X size={14} /></button>
    </div>
  );
}

function BackupReminder({ onExport, onDismiss }: { onExport: () => void; onDismiss: () => void }) {
  return (
    <div className="fixed bottom-24 right-4 z-40 max-w-xs animate-[slideUp_0.35s_cubic-bezier(0.16,1,0.3,1)]">
      <div className="rounded-2xl bg-card border border-[#FFB020]/20 p-4 shadow-2xl backdrop-blur-xl">
        <div className="flex items-start gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FFB020]/15 shrink-0">
            <AlertTriangle size={15} className="text-[#FFB020]" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold mb-0.5">Backup Reminder</div>
            <p className="text-xs text-[#A0A4B8] leading-relaxed">Your last backup was over a week ago. Keep your accounts safe.</p>
            <div className="flex gap-2 mt-3">
              <button onClick={onExport} className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#6D4AFF] text-white">Export now</button>
              <button onClick={onDismiss} className="text-xs font-medium px-3 py-1.5 rounded-lg bg-white/5 text-[#A0A4B8] hover:text-foreground">Dismiss</button>
            </div>
          </div>
          <button onClick={onDismiss} className="text-[#A0A4B8] hover:text-foreground shrink-0"><X size={14} /></button>
        </div>
      </div>
    </div>
  );
}

function SyncAnimation() {
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center">
        {[0, 0.15, 0.3].map((d, i) => (
          <div key={i} className="flex items-center">
            <div
              className="h-6 w-6 rounded-full border-2 border-[#6D4AFF]/30 flex items-center justify-center"
              style={{ animation: `slideUp 0.6s cubic-bezier(0.16,1,0.3,1) ${d}s infinite` }}
            >
              <div className="h-2 w-2 rounded-full bg-[#00D26A]" />
            </div>
            {i < 2 && <div className="w-3 h-px bg-gradient-to-r from-[#6D4AFF]/40 to-transparent" />}
          </div>
        ))}
      </div>
      <span className="text-xs font-medium text-[#00D26A]">Syncing...</span>
    </div>
  );
}

function DragDropZone({ onFile }: { onFile: (text: string) => void }) {
  const [status, setStatus] = useState<DragStatus>('idle');
  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    setStatus('processing');
    try {
      const file = Array.from(e.dataTransfer.files).find(f => f.type === 'image/png' || f.type === 'image/jpeg' || f.name.endsWith('.png') || f.name.endsWith('.jpg') || f.name.endsWith('.json'));
      if (!file) { setStatus('error'); setTimeout(() => setStatus('idle'), 2000); return; }
      if (file.name.endsWith('.json')) {
        const text = await file.text();
        onFile(text);
        setStatus('success');
      } else {
        const reader = new FileReader();
        reader.onload = () => {
          setStatus('success');
          addToast('QR image detected. Use scan option.', 'info');
        };
        reader.readAsDataURL(file);
      }
    } catch { setStatus('error'); }
    setTimeout(() => setStatus('idle'), 2000);
  }, [onFile]);
  const colors: Record<string, string> = {
    dragging: 'border-[#6D4AFF]/40 bg-[#6D4AFF]/5',
    error: 'border-[#FF5C7A]/40 bg-[#FF5C7A]/5',
    success: 'border-[#00D26A]/40 bg-[#00D26A]/5',
    processing: 'border-[#6D4AFF]/30 bg-[#6D4AFF]/8',
    idle: 'border-white/5 bg-transparent',
  };
  const labels: Record<string, string> = {
    dragging: 'Drop your file here',
    error: 'Unsupported file',
    success: 'File accepted!',
    processing: 'Reading file...',
    idle: 'Drop QR or backup JSON here',
  };
  return (
    <div
      onDragOver={e => { e.preventDefault(); setStatus('dragging'); }}
      onDragLeave={() => setStatus('idle')}
      onDrop={handleDrop}
      className={`rounded-xl border-2 border-dashed ${colors[status]} p-4 text-center transition-all cursor-pointer`}
    >
      <Upload size={18} className={`mx-auto mb-1.5 ${status === 'dragging' ? 'text-[#6D4AFF]' : 'text-[#A0A4B8]'}`} />
      <p className={`text-xs font-medium ${status === 'dragging' ? 'text-[#6D4AFF]' : 'text-[#A0A4B8]'}`}>{labels[status]}</p>
    </div>
  );
}

function addToast(msg: string, type?: 'success' | 'error' | 'info') { /* will be set by parent */ }

// ─────────────────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────────────────
export default function Authenticator() {
  const { theme, nextTheme } = useTheme();
  const [accounts, setAccounts] = useState<AuthAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [splash, setSplash] = useState(true);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [newName, setNewName] = useState('');
  const [newIssuer, setNewIssuer] = useState('');
  const [newSecret, setNewSecret] = useState('');
  const [newCategory, setNewCategory] = useState('Personal');
  const [addError, setAddError] = useState('');
  const [adding, setAdding] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [recentlyCopied, setRecentlyCopied] = useState<number[]>([]);
  const [showImport, setShowImport] = useState(false);
  const [importData, setImportData] = useState('');
  const [importError, setImportError] = useState('');
  const [importing, setImporting] = useState(false);
  const [hideCodes, setHideCodes] = useState(false);
  const [showQuickSearch, setShowQuickSearch] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const [showBackupReminder, setShowBackupReminder] = useState(false);
  const [showSyncAnim, setShowSyncAnim] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const toastId = useRef(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const quickRef = useRef<HTMLInputElement>(null);

  const addToastFn = useCallback((message: string, type?: 'success' | 'error' | 'info') => {
    const id = ++toastId.current;
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => setToasts(p => p.filter(t => t.id !== id)), 3500);
  }, []);
  const removeToast = (id: number) => setToasts(prev => prev.filter(t => t.id !== id));

  // Offline detection
  useEffect(() => {
    const go = () => setIsOffline(false);
    const goAway = () => setIsOffline(true);
    window.addEventListener('online', go);
    window.addEventListener('offline', goAway);
    return () => { window.removeEventListener('online', go); window.removeEventListener('offline', goAway); };
  }, []);

  // Splash screen
  useEffect(() => { const t = setTimeout(() => setSplash(false), 800); return () => clearTimeout(t); }, []);

  // Backup reminder
  useEffect(() => {
    if (accounts.length > 0) {
      const last = localStorage.getItem(BACKUP_KEY);
      if (!last || (Date.now() - Number(last)) > BACKUP_INTERVAL_DAYS * 86400000) {
        setShowBackupReminder(true);
      }
    }
  }, [accounts.length]);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setShowQuickSearch(true);
        setQuickQuery('');
      }
      if (e.key === 'Escape') {
        setShowQuickSearch(false);
        setShowSettings(false);
        setFabOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  useEffect(() => {
    if (showQuickSearch && quickRef.current) quickRef.current.focus();
  }, [showQuickSearch]);

  const load = async (spinner = true) => {
    if (spinner) setLoading(true);
    try {
      const r = await fetch('/api/authenticator');
      if (r.ok) setAccounts(await r.json());
    } catch {}
    if (spinner) setLoading(false);
  };

  useEffect(() => {
    load();
    const t = setInterval(() => load(false), 8000);
    return () => clearInterval(t);
  }, []);

  const copy = async (id: number, code?: string) => {
    if (!code) return;
    await navigator.clipboard.writeText(code.replace(/\s/g, ''));
    setCopiedId(id);
    setRecentlyCopied(prev => [id, ...prev.filter(c => c !== id)].slice(0, 5));
    setTimeout(() => setCopiedId(null), 1800);
    addToastFn('Copied to clipboard', 'success');
  };

  const toggleStar = async (id: number) => {
    setShowSyncAnim(true);
    const r = await fetch(`/api/authenticator/${id}/toggle-favorite`, { method: 'POST' });
    if (r.ok) {
      const data = await r.json();
      setAccounts(prev => prev.map(a => a.id === id ? { ...a, favorite: data.favorite } : a));
    }
    setTimeout(() => setShowSyncAnim(false), 1500);
    load(false);
  };

  const del = async (id: number, name?: string) => {
    if (!confirm(`Delete "${name || 'this account'}"?`)) return;
    await fetch(`/api/authenticator/${id}`, { method: 'DELETE' });
    setAccounts(prev => prev.filter(a => a.id !== id));
    addToastFn('Account deleted', 'error');
  };

  const handleScan = async (data: string) => {
    setShowScanner(false);
    setFabOpen(false);
    try {
      const match = data.match(/^otpauth:\/\/totp\/([^?]+)\?(.*)$/);
      if (!match) throw new Error('Invalid QR code');
      const label = decodeURIComponent(match[1]);
      const params = new URLSearchParams(match[2]);
      const secret = params.get('secret') || '';
      const issuer = params.get('issuer') || '';
      const name = label.includes(':') ? label.split(':')[1].trim() : label;
      const r = await fetch('/api/authenticator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, issuer, secret, category: 'Personal' }),
      });
      if (!r.ok) throw new Error('Failed to add');
      addToastFn('Account scanned & added', 'success');
      load(false);
    } catch {
      addToastFn('Could not read QR. Try manual entry.', 'error');
    }
  };

  const addManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSecret.trim()) { setAddError('Secret key is required'); return; }
    if (!newName.trim()) { setAddError('Account name is required'); return; }
    setAddError(''); setAdding(true);
    try {
      const r = await fetch('/api/authenticator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName.trim(), issuer: newIssuer.trim(), secret: newSecret.trim(), category: newCategory }),
      });
      if (!r.ok) { const b = await r.json().catch(() => ({})); throw new Error(b.detail || 'Failed to add'); }
      setNewName(''); setNewIssuer(''); setNewSecret(''); setNewCategory('Personal');
      setShowAddSheet(false); setShowManual(false); setFabOpen(false);
      addToastFn('Account added', 'success');
      load(false);
    } catch (err) { setAddError(err instanceof Error ? err.message : 'Failed to add'); }
    finally { setAdding(false); }
  };

  const handleExport = async () => {
    try {
      const r = await fetch('/api/authenticator/export');
      if (!r.ok) throw new Error('Export failed');
      const data = await r.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `authenticator-backup-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
      localStorage.setItem(BACKUP_KEY, String(Date.now()));
      setShowBackupReminder(false);
      addToastFn('Backup downloaded', 'success');
    } catch { addToastFn('Export failed', 'error'); }
  };

  const handleImport = async () => {
    if (!importData.trim()) { setImportError('Paste your backup JSON'); return; }
    setImportError(''); setImporting(true);
    try {
      const parsed = JSON.parse(importData);
      const auths = parsed.authenticator || parsed.vault || [];
      if (!Array.isArray(auths)) throw new Error('Invalid format');
      const r = await fetch('/api/authenticator/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vault: [], authenticator: auths }),
      });
      if (!r.ok) throw new Error('Import failed');
      setShowImport(false); setImportData('');
      addToastFn(`Imported ${auths.length} accounts`, 'success');
      load(false);
    } catch { setImportError('Invalid backup format'); }
    finally { setImporting(false); }
  };

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return accounts
      .map(a => ({
        ...a,
        code: fmtCode(a.current_code || ''),
        remaining: Number(a.remaining ?? a.period ?? 30),
        period: Number(a.period || 30),
      }))
      .filter(a => {
        if (activeCategory !== 'All' && (a.category || 'Personal') !== activeCategory) return false;
        if (!q) return true;
        return `${a.name} ${a.issuer} ${a.category}`.toLowerCase().includes(q);
      })
      .sort((a, b) => (b.favorite ? 1 : 0) - (a.favorite ? 1 : 0));
  }, [accounts, search, activeCategory]);

  const quickResults = useMemo(() => {
    if (!quickQuery) return filtered;
    const q = quickQuery.toLowerCase();
    return filtered.filter(a => `${a.name} ${a.issuer} ${a.category}`.toLowerCase().includes(q)).slice(0, 8);
  }, [filtered, quickQuery]);

  const recentAccounts = useMemo(
    () => recentlyCopied.map(id => accounts.find(a => a.id === id)).filter(Boolean) as AuthAccount[],
    [recentlyCopied, accounts]
  );

  const favoriteCount = accounts.filter(a => a.favorite).length;
  const catCount = new Set(accounts.map(a => a.category || 'Personal')).size;

  const closeFab = () => { if (fabOpen) setFabOpen(false); };

  const handleDragDropFile = useCallback((text: string) => {
    try {
      const parsed = JSON.parse(text);
      const items = parsed.authenticator || parsed.vault || [];
      if (Array.isArray(items) && items.length > 0) {
        setImportData(text);
        setShowImport(true);
        addToastFn('Backup file detected. Review import.', 'info');
      }
    } catch {
      addToastFn('Could not parse this file', 'error');
    }
  }, [addToastFn]);

  // ─── Splash ───
  if (splash) {
    return (
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-background">
        <div className="text-center animate-[scaleIn_0.4s_cubic-bezier(0.16,1,0.3,1)]">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6D4AFF] to-[#8B5CF6] shadow-2xl shadow-[#6D4AFF]/30">
            <ShieldCheck size={32} className="text-white" />
          </div>
          <div className="text-lg font-bold tracking-tight">Authenticator</div>
          <div className="text-sm text-[#A0A4B8] mt-1">Secured & Encrypted</div>
        </div>
      </div>
    );
  }

  // ─── RENDER ─────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-background pb-32 md:pb-8 md:ml-64 text-foreground overflow-x-hidden" onClick={closeFab}>
      {/* Offline badge */}
      {isOffline && (
        <div className="fixed top-0 left-0 right-0 z-[600] flex items-center justify-center gap-2 bg-[#FFB020]/90 backdrop-blur-md py-2 text-sm font-semibold text-black">
          <WifiOff size={14} /> You are offline — using cached data
        </div>
      )}

      {/* Toasts */}
      <div className="fixed top-4 right-4 z-[500] space-y-2 w-72 pointer-events-none">
        {toasts.map(t => (
          <div key={t.id} className="pointer-events-auto"><ToastItem toast={t} onRemove={removeToast} /></div>
        ))}
      </div>

      {/* Backup reminder */}
      {showBackupReminder && <BackupReminder onExport={handleExport} onDismiss={() => setShowBackupReminder(false)} />}

      <div className="max-w-6xl mx-auto px-4 pt-6 pb-8">
        {/* ─── Header ─── */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <div className="flex items-center gap-2.5 mb-1">
              <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#6D4AFF]/15">
                <ShieldCheck size={14} className="text-[#6D4AFF]" />
              </div>
              <span className="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#6D4AFF]">Authenticator</span>
              {!isOffline && <span className="flex items-center gap-1 text-[10px] text-[#00D26A] font-medium"><Wifi size={10} /> Online</span>}
            </div>
            <h1 className="text-2xl font-bold tracking-tight">Two-Factor Codes</h1>
            <p className="text-sm text-[#A0A4B8] mt-0.5">{accounts.length} account{accounts.length !== 1 ? 's' : ''}</p>
          </div>
          <div className="flex items-center gap-1.5">
            <button onClick={() => setShowSettings(true)} className="h-9 w-9 rounded-xl bg-card border border-white/10 flex items-center justify-center text-[#A0A4B8] hover:text-foreground hover:border-white/20 transition-all" title="Settings">
              <Settings size={16} />
            </button>
            <button onClick={() => setHideCodes(v => !v)} className={`h-9 w-9 rounded-xl border transition-all flex items-center justify-center ${hideCodes ? 'bg-[#6D4AFF]/10 border-[#6D4AFF]/20 text-[#6D4AFF]' : 'bg-card border-white/10 text-[#A0A4B8] hover:text-foreground hover:border-white/20'}`} title={hideCodes ? 'Show codes' : 'Hide codes'}>
              {hideCodes ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
            <button onClick={handleExport} className="h-9 w-9 rounded-xl bg-card border border-white/10 flex items-center justify-center text-[#A0A4B8] hover:text-foreground hover:border-white/20 transition-all" title="Export backup">
              <Download size={16} />
            </button>
            <button onClick={() => { setShowQuickSearch(true); setQuickQuery(''); }} className="hidden md:flex h-9 w-9 rounded-xl bg-card border border-white/10 items-center justify-center text-[#A0A4B8] hover:text-foreground hover:border-white/20 transition-all" title="Quick search (Cmd+K)">
              <Command size={15} />
            </button>
          </div>
        </div>

        {/* ─── Dashboard Stats ─── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          {[
            { label: 'Accounts', value: accounts.length, icon: ShieldCheck, color: '#6D4AFF' },
            { label: 'Favorites', value: favoriteCount, icon: Star, color: '#FFB020' },
            { label: 'Categories', value: catCount, icon: LayoutGrid, color: '#00D26A' },
            { label: 'Active Codes', value: accounts.filter(a => a.current_code).length, icon: Timer, color: '#00B5D8' },
          ].map((w, i) => {
            const Icon = w.icon;
            return (
              <div key={i} className="relative rounded-2xl bg-card border border-white/5 p-4 overflow-hidden group hover:border-white/10 transition-all">
                <div className={`absolute inset-0 bg-gradient-to-br from-[${w.color}]/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500`} />
                <div className="relative flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: `${w.color}12` }}>
                    <Icon size={17} style={{ color: w.color }} />
                  </div>
                  <div>
                    <div className="text-xl font-bold tracking-tight">{w.value}</div>
                    <div className="text-[11px] font-medium text-[#A0A4B8]">{w.label}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* ─── View Mode Tabs ─── */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex gap-1 bg-card border border-white/5 rounded-xl p-1">
            {VIEW_OPTIONS.map(opt => {
              const Icon = opt.icon;
              const active = viewMode === opt.key;
              return (
                <button key={opt.key} onClick={() => setViewMode(opt.key)} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${active ? 'bg-[#6D4AFF]/15 text-[#6D4AFF] shadow-sm' : 'text-[#A0A4B8] hover:text-foreground'}`}>
                  <Icon size={13} />
                  <span className="hidden sm:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            {showSyncAnim && <SyncAnimation />}
            <DragDropZone onFile={handleDragDropFile} />
          </div>
        </div>

        {/* ─── Search ─── */}
        <div className="mb-4">
          <div className="relative group">
            <div className="absolute inset-0 rounded-2xl bg-gradient-to-r from-[#6D4AFF]/10 to-[#8B5CF6]/10 opacity-0 group-focus-within:opacity-100 transition-opacity blur-xl" />
            <div className="relative flex items-center">
              <Search size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#A0A4B8]" />
              <input
                ref={searchRef}
                value={search}
                onChange={e => setSearch(e.target.value)}
                onFocus={() => setShowQuickSearch(false)}
                placeholder={`Search ${accounts.length} accounts... (⌘K)`}
                className="w-full rounded-2xl bg-card border border-white/8 py-3 pl-11 pr-24 text-sm text-foreground placeholder:text-[#A0A4B8]/50 outline-none focus:border-[#6D4AFF]/30 focus:shadow-[0_0_0_1px_rgba(109,74,255,0.15)] transition-all"
              />
              {search && (
                <button onClick={() => setSearch('')} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#A0A4B8] hover:text-foreground transition-all z-10">
                  <X size={15} />
                </button>
              )}
              <div className="absolute right-3.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5 pointer-events-none">
                <kbd className="hidden md:inline-flex text-[10px] px-1.5 py-0.5 rounded bg-white/8 text-[#A0A4B8] font-mono">⌘K</kbd>
              </div>
            </div>
          </div>
        </div>

        {/* ─── Category Pills ─── */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 mb-5 scrollbar-none">
          {CATEGORIES.map(cat => {
            const Icon = cat.icon;
            const active = activeCategory === cat.key;
            return (
              <button
                key={cat.key}
                onClick={() => setActiveCategory(cat.key)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-all flex-shrink-0 ${
                  active
                    ? 'text-white shadow-lg'
                    : 'bg-card border border-white/6 text-[#A0A4B8] hover:text-foreground hover:border-white/15'
                }`}
                style={active ? { background: `linear-gradient(135deg, ${cat.color}, ${cat.color}dd)`, boxShadow: `0 4px 16px ${cat.color}25` } : {}}
              >
                <Icon size={13} />
                {cat.key}
              </button>
            );
          })}
        </div>

        {/* ─── Recently Used ─── */}
        {recentAccounts.length > 0 && !search && activeCategory === 'All' && (
          <div className="mb-6">
            <div className="flex items-center gap-2 mb-3">
              <Clock size={13} className="text-[#A0A4B8]" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#A0A4B8]">Recently Copied</span>
            </div>
            <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-none">
              {recentAccounts.map(a => {
                const [g1, g2] = serviceGradient(a.issuer || a.name || '');
                const initial = (a.name || a.issuer || '?')[0].toUpperCase();
                return (
                  <button
                    key={a.id}
                    onClick={() => copy(a.id, a.current_code)}
                    className="flex items-center gap-2.5 rounded-xl bg-card border border-white/6 px-3.5 py-2.5 text-left flex-shrink-0 hover:border-white/15 hover:shadow-lg transition-all group"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl text-white text-sm font-bold shadow-inner" style={{ background: `linear-gradient(135deg, ${g1}, ${g2})` }}>
                      {initial}
                    </div>
                    <div>
                      <div className="text-xs font-semibold truncate max-w-[90px]">{a.issuer || a.name}</div>
                      <div className="font-mono text-sm font-bold text-[#6D4AFF] tracking-wider group-hover:text-[#8B5CF6] transition-colors">{copiedId === a.id ? 'Copied!' : fmtCode(a.current_code || '')}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ─── Loading ─── */}
        {loading && (
          <div className={viewMode === 'compact' ? 'space-y-1.5' : viewMode === 'list' ? 'space-y-2' : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3'}>
            {Array.from({ length: viewMode === 'compact' ? 8 : 6 }).map((_, i) => <SkeletonCard key={i} variant={viewMode === 'compact' ? 'compact' : 'grid'} />)}
          </div>
        )}

        {/* ─── Empty State ─── */}
        {!loading && filtered.length === 0 && (
          <div className="py-20 text-center">
            <div className="mx-auto mb-5 flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-[#6D4AFF]/20 to-[#8B5CF6]/5">
              <Key size={40} className="text-[#6D4AFF]/40" />
            </div>
            <h3 className="text-xl font-bold mb-1">
              {search || activeCategory !== 'All' ? 'Nothing found' : 'No accounts yet'}
            </h3>
            <p className="text-sm text-[#A0A4B8] mb-8 max-w-xs mx-auto leading-relaxed">
              {search || activeCategory !== 'All'
                ? 'Try a different search term or category'
                : 'Add your first two-factor account to start generating secure codes'}
            </p>
            {!search && activeCategory === 'All' && (
              <button
                onClick={() => { setShowAddSheet(true); setShowManual(false); }}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#6D4AFF] to-[#8B5CF6] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-[#6D4AFF]/20 hover:shadow-xl hover:scale-[1.02] active:scale-[0.98] transition-all"
              >
                <Sparkles size={16} /> Add your first account
              </button>
            )}
          </div>
        )}

        {/* ─── Account Cards ─── */}
        {!loading && filtered.length > 0 && (
          <>
            {/* Compact mode */}
            {viewMode === 'compact' && (
              <div className="space-y-1">
                {filtered.map((account, index) => {
                  const urgent = account.remaining <= 5;
                  return (
                    <div
                      key={account.id}
                      onClick={() => copy(account.id, account.code)}
                      className="flex items-center gap-2.5 rounded-xl bg-card/40 border border-white/5 p-2.5 cursor-pointer hover:bg-card/70 hover:border-white/10 transition-all group"
                      style={{ animation: `slideUp 0.25s cubic-bezier(0.16,1,0.3,1) ${index * 0.025}s both` }}
                    >
                      <ServiceAvatar name={account.name} issuer={account.issuer} size="sm" />
                      <div className="flex-1 min-w-0 flex items-center gap-2">
                        <div className="text-xs font-semibold truncate">{account.issuer || account.name}</div>
                        {account.favorite && <Star size={9} className="text-[#FFB020] fill-[#FFB020] shrink-0" />}
                      </div>
                      <span className={`font-mono text-base font-black tracking-[0.18em] ${copiedId === account.id ? 'text-[#00D26A]' : urgent ? 'text-[#FF5C7A]' : 'text-foreground/80'}`}>
                        {copiedId === account.id ? 'Copied!' : (account.code || '--- ---')}
                      </span>
                      <CountdownRing remaining={account.remaining} period={account.period} size="sm" />
                      <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        <span onClick={e => { e.stopPropagation(); toggleStar(account.id); }} className={`flex h-7 w-7 items-center justify-center rounded-lg ${account.favorite ? 'text-[#FFB020]' : 'text-[#A0A4B8] hover:text-foreground'}`}>
                          <Star size={10} className={account.favorite ? 'fill-[#FFB020]' : ''} />
                        </span>
                        <span onClick={e => { e.stopPropagation(); del(account.id, account.name); }} className="flex h-7 w-7 items-center justify-center rounded-lg text-[#A0A4B8] hover:text-[#FF5C7A]">
                          <Trash2 size={10} />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Grid mode */}
            {viewMode === 'grid' && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {filtered.map((account, index) => {
                  const urgent = account.remaining <= 5;
                  return (
                    <div key={account.id} onClick={() => copy(account.id, account.code)} className="group relative rounded-2xl bg-card border border-white/6 p-5 cursor-pointer transition-all duration-200 hover:border-[#6D4AFF]/15 hover:shadow-xl hover:shadow-[#6D4AFF]/5 hover:scale-[1.01] active:scale-[0.99] overflow-hidden" style={{ animation: `slideUp 0.35s cubic-bezier(0.16,1,0.3,1) ${index * 0.04}s both` }}>
                      <div className={`absolute -top-20 -right-20 w-40 h-40 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-500 blur-3xl pointer-events-none ${urgent ? 'bg-[#FF5C7A]/5' : 'bg-[#6D4AFF]/8'}`} />
                      <div className="flex items-start justify-between mb-4" onClick={e => e.stopPropagation()}>
                        <ServiceAvatar name={account.name} issuer={account.issuer} />
                        <div onClick={e => e.stopPropagation()}><CountdownRing remaining={account.remaining} period={account.period} /></div>
                      </div>
                      <div className="mb-4">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="text-sm font-semibold leading-tight truncate">{account.issuer || account.name}</div>
                          {account.favorite ? <Star size={11} className="text-[#FFB020] fill-[#FFB020] shrink-0" /> : null}
                        </div>
                        {account.issuer && account.name && <div className="text-xs text-[#A0A4B8] truncate -mt-0.5">{account.name}</div>}
                        {account.category && <span className="inline-block mt-2 text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/5 text-[#A0A4B8] border border-white/5">{account.category}</span>}
                      </div>
                      <div className="mb-4 flex items-center justify-between">
                        <div className={hideCodes ? 'blur-lg select-none' : ''}>
                          <span className={`relative inline-block font-mono text-3xl font-black tracking-[0.22em] leading-none select-all transition-all duration-200 ${copiedId === account.id ? 'text-[#00D26A] scale-105' : urgent ? 'text-[#FF5C7A]' : 'text-foreground'}`}>
                            {copiedId === account.id ? 'Copied!' : (account.code || '--- ---')}
                          </span>
                        </div>
                        <button onClick={e => { e.stopPropagation(); copy(account.id, account.code); }} className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all ${copiedId === account.id ? 'bg-[#00D26A]/15 text-[#00D26A]' : 'bg-white/5 text-[#A0A4B8] hover:text-foreground hover:bg-white/10'}`}>
                          {copiedId === account.id ? <Check size={15} strokeWidth={2.5} /> : <Copy size={15} />}
                        </button>
                      </div>
                      <div className="flex items-center gap-2 pt-3 border-t border-white/5" onClick={e => e.stopPropagation()}>
                        <button onClick={() => toggleStar(account.id)} className={`flex h-8 w-8 items-center justify-center rounded-lg transition-all ${account.favorite ? 'bg-[#FFB020]/12 text-[#FFB020]' : 'bg-white/5 text-[#A0A4B8] hover:text-foreground hover:bg-white/10'}`}>
                          <Star size={13} className={account.favorite ? 'fill-[#FFB020]' : ''} />
                        </button>
                        <span className="text-[11px] text-[#A0A4B8]/60 font-medium ml-1">{account.remaining}s</span>
                        <button onClick={() => del(account.id, account.name)} className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-[#A0A4B8] hover:text-[#FF5C7A] hover:bg-[#FF5C7A]/10 transition-all ml-auto">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* List mode */}
            {viewMode === 'list' && (
              <div className="space-y-2">
                {filtered.map((account, index) => {
                  const urgent = account.remaining <= 5;
                  return (
                    <div key={account.id} className="group relative rounded-2xl bg-card border border-white/6 transition-all duration-200 hover:border-white/12 flex items-center gap-3 px-4 py-3" style={{ animation: `slideUp 0.3s cubic-bezier(0.16,1,0.3,1) ${index * 0.03}s both` }}>
                      <ServiceAvatar name={account.name} issuer={account.issuer} size="sm" />
                      <div className="flex-1 min-w-0" onClick={() => copy(account.id, account.code)}>
                        <div className="flex items-center gap-2">
                          <div className="text-sm font-semibold truncate">{account.issuer || account.name}</div>
                          {account.favorite && <Star size={10} className="text-[#FFB020] fill-[#FFB020] shrink-0" />}
                        </div>
                        {account.issuer && account.name && <div className="text-xs text-[#A0A4B8] truncate">{account.name}</div>}
                      </div>
                      <div className={hideCodes ? 'blur-lg select-none' : ''}>
                        <span className={`font-mono text-lg font-black tracking-[0.15em] cursor-pointer select-all ${copiedId === account.id ? 'text-[#00D26A]' : urgent ? 'text-[#FF5C7A]' : 'text-foreground hover:text-[#6D4AFF]'}`} onClick={() => copy(account.id, account.code)}>
                          {copiedId === account.id ? 'Copied!' : (account.code || '--- ---')}
                        </span>
                      </div>
                      <div onClick={e => e.stopPropagation()}><CountdownRing remaining={account.remaining} period={account.period} size="sm" /></div>
                      <div className="flex gap-1" onClick={e => e.stopPropagation()}>
                        <button onClick={() => copy(account.id, account.code)} className={`flex h-7 w-7 items-center justify-center rounded-lg ${copiedId === account.id ? 'text-[#00D26A]' : 'text-[#A0A4B8] hover:text-foreground'}`}>
                          {copiedId === account.id ? <Check size={11} strokeWidth={2.5} /> : <Copy size={11} />}
                        </button>
                        <button onClick={() => toggleStar(account.id)} className={`flex h-7 w-7 items-center justify-center rounded-lg ${account.favorite ? 'text-[#FFB020]' : 'text-[#A0A4B8] hover:text-foreground'}`}>
                          <Star size={11} className={account.favorite ? 'fill-[#FFB020]' : ''} />
                        </button>
                        <button onClick={() => del(account.id, account.name)} className="flex h-7 w-7 items-center justify-center rounded-lg text-[#A0A4B8] hover:text-[#FF5C7A]">
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Stacked mode (mobile-first card stack) */}
            {viewMode === 'stacked' && (
              <div className="space-y-1">
                {filtered.map((account, index) => {
                  const urgent = account.remaining <= 5;
                  const z = filtered.length - index;
                  return (
                    <div
                      key={account.id}
                      onClick={() => copy(account.id, account.code)}
                      className="relative rounded-2xl bg-card border border-white/6 p-5 cursor-pointer transition-all duration-200 hover:border-[#6D4AFF]/15 active:scale-[0.99] overflow-hidden"
                      style={{
                        zIndex: z,
                        marginTop: index === 0 ? 0 : -8,
                        animation: `slideUp 0.3s cubic-bezier(0.16,1,0.3,1) ${index * 0.05}s both`,
                        boxShadow: index > 0 ? `0 -2px 12px rgba(0,0,0,0.05)` : undefined,
                      }}
                    >
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex items-center gap-3">
                          <ServiceAvatar name={account.name} issuer={account.issuer} size="sm" />
                          <div>
                            <div className="text-sm font-semibold">{account.issuer || account.name}</div>
                            {account.issuer && account.name && <div className="text-xs text-[#A0A4B8]">{account.name}</div>}
                            {account.category && <span className="text-[10px] font-medium text-[#A0A4B8]/70">{account.category}</span>}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <CountdownRing remaining={account.remaining} period={account.period} size="sm" />
                          {account.favorite && <Star size={12} className="text-[#FFB020] fill-[#FFB020]" />}
                        </div>
                      </div>
                      <div className={hideCodes ? 'blur-lg select-none' : ''}>
                        <span className={`font-mono text-2xl font-black tracking-[0.22em] ${copiedId === account.id ? 'text-[#00D26A]' : urgent ? 'text-[#FF5C7A]' : 'text-foreground'}`}>
                          {copiedId === account.id ? 'Copied!' : (account.code || '--- ---')}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ─── Sync Footer ─── */}
        {!loading && accounts.length > 0 && (
          <div className="mt-8 rounded-2xl bg-card/40 border border-white/5 p-4 flex items-center justify-between backdrop-blur-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#00D26A]/8">
                <RefreshCw size={15} className={`text-[#00D26A] ${showSyncAnim ? 'animate-spin' : ''}`} />
              </div>
              <div>
                <div className="text-sm font-semibold">End-to-End Encrypted</div>
                <div className="text-xs text-[#A0A4B8]">{accounts.length} accounts • {isOffline ? 'Offline mode' : 'Auto-sync every 8s'}</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className={`absolute inset-0 rounded-full ${isOffline ? 'bg-[#A0A4B8]' : 'bg-[#00D26A]'} animate-ping ${isOffline ? 'opacity-20' : 'opacity-40'}`} />
                <span className={`relative rounded-full h-2 w-2 ${isOffline ? 'bg-[#A0A4B8]' : 'bg-[#00D26A]'}`} />
              </span>
              <span className={`text-xs font-medium ${isOffline ? 'text-[#A0A4B8]' : 'text-[#00D26A]'}`}>
                {isOffline ? 'Offline' : 'Secured'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* ─── Desktop FAB ─── */}
      <div className="hidden md:block fixed bottom-8 right-8 z-40">
        {fabOpen && (
          <div className="absolute bottom-16 right-0 space-y-2 min-w-[200px]">
            {[
              { label: 'Scan QR Code', icon: QrCode, desc: 'Quick & automatic', action: () => { setShowAddSheet(false); setShowScanner(true); setFabOpen(false); } },
              { label: 'Manual Entry', icon: Key, desc: 'Type secret key', action: () => { setShowAddSheet(true); setShowManual(true); setFabOpen(false); } },
              { label: 'Import Backup', icon: Upload, desc: 'Restore from file', action: () => { setShowImport(true); setFabOpen(false); } },
              { label: 'Quick Search', icon: Command, desc: 'Cmd+K to open', action: () => { setShowQuickSearch(true); setQuickQuery(''); setFabOpen(false); } },
            ].map((item, i) => {
              const Icon = item.icon;
              return (
                <button key={item.label} onClick={item.action} className="flex items-center gap-3 w-full rounded-2xl bg-card/90 border border-white/10 px-4 py-3 shadow-2xl backdrop-blur-2xl hover:border-[#6D4AFF]/30 hover:bg-card transition-all" style={{ animation: `slideUp 0.2s cubic-bezier(0.16,1,0.3,1) ${i * 0.05}s both` }}>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#6D4AFF]/15 to-[#8B5CF6]/15">
                    <Icon size={16} className="text-[#6D4AFF]" />
                  </div>
                  <div className="text-left">
                    <div className="text-sm font-semibold">{item.label}</div>
                    <div className="text-[11px] text-[#A0A4B8]">{item.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
        <button
          onClick={e => { e.stopPropagation(); setFabOpen(v => !v); }}
          className="relative flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#6D4AFF] to-[#8B5CF6] text-white shadow-xl shadow-[#6D4AFF]/30 hover:shadow-2xl hover:shadow-[#6D4AFF]/40 hover:scale-105 active:scale-95 transition-all duration-200"
        >
          <div className={`absolute inset-0 rounded-full bg-white/10 opacity-0 ${fabOpen ? 'opacity-100' : ''} transition-opacity`} />
          {fabOpen ? <X size={22} className="relative" /> : <Plus size={22} className="relative" />}
        </button>
      </div>

      {/* ─── Quick Search Popup (Cmd+K) ─── */}
      {showQuickSearch && (
        <div className="fixed inset-0 z-[400] flex items-start justify-center pt-[15vh] bg-black/50 backdrop-blur-sm" onClick={() => setShowQuickSearch(false)}>
          <div className="w-full max-w-lg rounded-2xl bg-card border border-white/10 shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()} style={{ animation: `scaleIn 0.15s cubic-bezier(0.16,1,0.3,1)` }}>
            <div className="flex items-center gap-3 px-4 py-3 border-b border-white/5">
              <Search size={16} className="text-[#A0A4B8] shrink-0" />
              <input
                ref={quickRef}
                value={quickQuery}
                onChange={e => setQuickQuery(e.target.value)}
                placeholder="Search accounts..."
                className="flex-1 bg-transparent text-sm text-foreground placeholder:text-[#A0A4B8]/60 outline-none"
              />
              <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-white/8 text-[#A0A4B8] font-mono">ESC</kbd>
            </div>
            <div className="max-h-72 overflow-y-auto p-2">
              {quickResults.length === 0 ? (
                <div className="py-8 text-center text-sm text-[#A0A4B8]">No results found</div>
              ) : (
                quickResults.map(a => {
                  const [g1, g2] = serviceGradient(a.issuer || a.name || '');
                  const initial = (a.name || a.issuer || '?')[0].toUpperCase();
                  return (
                    <button
                      key={a.id}
                      onClick={() => { copy(a.id, a.current_code); setShowQuickSearch(false); }}
                      className="flex items-center gap-3 w-full rounded-xl px-3 py-2.5 text-left hover:bg-white/5 transition-all group"
                    >
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl text-white text-sm font-bold shrink-0" style={{ background: `linear-gradient(135deg, ${g1}, ${g2})` }}>
                        {initial}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold truncate">{a.issuer || a.name}</div>
                        {a.issuer && a.name && <div className="text-xs text-[#A0A4B8] truncate">{a.name}</div>}
                      </div>
                      <span className="font-mono text-base font-black tracking-[0.15em] text-foreground/80">{fmtCode(a.current_code || '')}</span>
                      <span className="text-[10px] text-[#A0A4B8]">{a.remaining}s</span>
                    </button>
                  );
                })
              )}
            </div>
            <div className="px-4 py-2 border-t border-white/5 flex gap-4 text-[10px] text-[#A0A4B8]">
              <span><kbd className="px-1 py-0.5 rounded bg-white/8 font-mono mr-1">↑↓</kbd> Navigate</span>
              <span><kbd className="px-1 py-0.5 rounded bg-white/8 font-mono mr-1">⏎</kbd> Copy</span>
              <span><kbd className="px-1 py-0.5 rounded bg-white/8 font-mono mr-1">ESC</kbd> Close</span>
            </div>
          </div>
        </div>
      )}

      {/* ─── Settings Panel ─── */}
      {showSettings && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={() => setShowSettings(false)}>
          <div className="w-full max-w-md rounded-[28px] bg-card border border-white/10 p-6 shadow-2xl" onClick={e => e.stopPropagation()} style={{ animation: `scaleIn 0.2s cubic-bezier(0.16,1,0.3,1)` }}>
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-lg font-bold">Settings</h3>
                <p className="text-xs text-[#A0A4B8] mt-0.5">Customize your authenticator</p>
              </div>
              <button onClick={() => setShowSettings(false)} className="rounded-xl bg-white/5 p-2 text-[#A0A4B8] hover:text-foreground transition-all"><X size={18} /></button>
            </div>
            <div className="space-y-4">
              {/* Theme */}
              <div className="flex items-center justify-between rounded-xl bg-white/5 px-4 py-3">
                <div className="flex items-center gap-3">
                  <Sun size={16} className="text-[#FFB020]" />
                  <div>
                    <div className="text-sm font-semibold">Theme</div>
                    <div className="text-xs text-[#A0A4B8] capitalize">{theme}</div>
                  </div>
                </div>
                <button onClick={nextTheme} className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#6D4AFF]/10 text-[#6D4AFF] hover:bg-[#6D4AFF]/20 transition-all">Toggle</button>
              </div>
              {/* Hide codes */}
              <div className="flex items-center justify-between rounded-xl bg-white/5 px-4 py-3">
                <div className="flex items-center gap-3">
                  <Eye size={16} className="text-[#A0A4B8]" />
                  <div>
                    <div className="text-sm font-semibold">Hide Codes</div>
                    <div className="text-xs text-[#A0A4B8]">Blur all OTP codes for privacy</div>
                  </div>
                </div>
                <button onClick={() => setHideCodes(v => !v)} className={`relative h-6 w-11 rounded-full transition-colors ${hideCodes ? 'bg-[#6D4AFF]' : 'bg-white/10'}`}>
                  <div className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${hideCodes ? 'translate-x-5.5' : 'translate-x-0.5'}`} />
                </button>
              </div>
              {/* View mode */}
              <div className="rounded-xl bg-white/5 px-4 py-3">
                <div className="flex items-center gap-3 mb-3">
                  <LayoutGrid size={16} className="text-[#00B5D8]" />
                  <div>
                    <div className="text-sm font-semibold">Default View</div>
                    <div className="text-xs text-[#A0A4B8]">Choose how accounts are displayed</div>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  {VIEW_OPTIONS.map(opt => {
                    const Icon = opt.icon;
                    const active = viewMode === opt.key;
                    return (
                      <button key={opt.key} onClick={() => setViewMode(opt.key)} className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all ${active ? 'bg-[#6D4AFF]/15 text-[#6D4AFF]' : 'bg-white/5 text-[#A0A4B8] hover:text-foreground'}`}>
                        <Icon size={13} />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              {/* Export */}
              <button onClick={() => { handleExport(); setShowSettings(false); }} className="flex items-center gap-3 w-full rounded-xl bg-white/5 px-4 py-3 hover:bg-white/10 transition-all">
                <Download size={16} className="text-[#00D26A]" />
                <div className="text-left flex-1">
                  <div className="text-sm font-semibold">Export Backup</div>
                  <div className="text-xs text-[#A0A4B8]">Download encrypted backup JSON</div>
                </div>
                <ChevronRight size={14} className="text-[#A0A4B8]" />
              </button>
              {/* Keyboard shortcuts */}
              <div className="rounded-xl bg-white/5 px-4 py-3">
                <div className="flex items-center gap-3 mb-2">
                  <Command size={16} className="text-[#A0A4B8]" />
                  <div className="text-sm font-semibold">Keyboard Shortcuts</div>
                </div>
                <div className="space-y-1.5 text-xs text-[#A0A4B8]">
                  <div className="flex justify-between"><span>Quick search</span><kbd className="px-1.5 py-0.5 rounded bg-white/8 font-mono">⌘K</kbd></div>
                  <div className="flex justify-between"><span>Close popup</span><kbd className="px-1.5 py-0.5 rounded bg-white/8 font-mono">ESC</kbd></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── Add Sheet ─── */}
      {showAddSheet && (
        <div className="fixed inset-0 z-[200] flex items-end bg-black/50 backdrop-blur-sm" onClick={() => { setShowAddSheet(false); setShowManual(false); }}>
          <div className="w-full animate-[sheetUp_0.35s_cubic-bezier(0.16,1,0.3,1)] rounded-t-[28px] bg-card border-t border-white/10 p-6 shadow-2xl max-w-lg mx-auto" onClick={e => e.stopPropagation()}>
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold">{showManual ? 'Manual Entry' : 'Add Account'}</h3>
                <p className="text-xs text-[#A0A4B8] mt-0.5">{showManual ? 'Enter your secret key below' : 'Choose how to add your account'}</p>
              </div>
              <button onClick={() => { setShowAddSheet(false); setShowManual(false); }} className="rounded-xl bg-white/5 p-2 text-[#A0A4B8] hover:text-foreground hover:bg-white/10 transition-all">
                <X size={18} />
              </button>
            </div>
            {!showManual ? (
              <div className="space-y-3 pb-2">
                <AddOptionButton icon={QrCode} color="#6D4AFF" title="Scan QR Code" desc="Fast and automatic — point your camera" onClick={() => { setShowAddSheet(false); setShowScanner(true); }} />
                <AddOptionButton icon={Key} color="#00D26A" title="Manual Entry" desc="Type or paste the secret key" onClick={() => setShowManual(true)} />
                <AddOptionButton icon={Upload} color="#FFB020" title="Import from Backup" desc="Restore accounts from JSON" onClick={() => { setShowImport(true); setShowAddSheet(false); }} />
                <DragDropZone onFile={handleDragDropFile} />
              </div>
            ) : (
              <form onSubmit={addManual} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#A0A4B8]">Account name *</label>
                    <input type="text" value={newName} onChange={e => setNewName(e.target.value)} placeholder="Gmail" className="w-full rounded-xl border border-white/8 bg-white/5 px-3.5 py-3 text-sm text-foreground placeholder:text-[#A0A4B8]/50 outline-none focus:border-[#6D4AFF]/30 transition-all" />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#A0A4B8]">Issuer</label>
                    <input type="text" value={newIssuer} onChange={e => setNewIssuer(e.target.value)} placeholder="Google" className="w-full rounded-xl border border-white/8 bg-white/5 px-3.5 py-3 text-sm text-foreground placeholder:text-[#A0A4B8]/50 outline-none focus:border-[#6D4AFF]/30 transition-all" />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#A0A4B8]">Secret key *</label>
                  <div className="relative">
                    <input type="text" value={newSecret} onChange={e => setNewSecret(e.target.value)} placeholder="JBSWY3DPEHPK3PXP" className="w-full rounded-xl border border-white/8 bg-white/5 px-3.5 py-3 font-mono text-sm text-foreground placeholder:text-[#A0A4B8]/50 outline-none focus:border-[#6D4AFF]/30 transition-all tracking-wider" />
                    <Key size={14} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#A0A4B8]/30" />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#A0A4B8]">Category</label>
                  <div className="flex gap-1.5 flex-wrap">
                    {['Personal', 'Work', 'Finance', 'Social', 'Shopping', 'Gaming'].map(c => (
                      <button key={c} type="button" onClick={() => setNewCategory(c)} className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${newCategory === c ? 'bg-[#6D4AFF] text-white border-[#6D4AFF]' : 'bg-white/5 text-[#A0A4B8] border-white/8 hover:text-foreground'}`}>
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
                {addError && <p className="text-xs text-[#FF5C7A] bg-[#FF5C7A]/5 rounded-lg px-3 py-2">{addError}</p>}
                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={() => setShowManual(false)} className="flex-1 rounded-xl border border-white/8 bg-white/5 py-3 text-sm font-semibold text-foreground hover:bg-white/10 transition-all">Back</button>
                  <button type="submit" disabled={adding} className="flex-1 rounded-xl bg-gradient-to-r from-[#6D4AFF] to-[#8B5CF6] py-3 text-sm font-semibold text-white disabled:opacity-50 shadow-lg shadow-[#6D4AFF]/20">
                    {adding ? 'Adding...' : 'Add Account'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ─── Import Modal ─── */}
      {showImport && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={() => { setShowImport(false); setImportError(''); }}>
          <div className="w-full max-w-lg rounded-[28px] bg-card border border-white/10 p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold">Import Backup</h3>
                <p className="text-xs text-[#A0A4B8] mt-0.5">Paste your backup JSON</p>
              </div>
              <button onClick={() => { setShowImport(false); setImportError(''); }} className="rounded-xl bg-white/5 p-2 text-[#A0A4B8] hover:text-foreground transition-all"><X size={18} /></button>
            </div>
            <DragDropZone onFile={handleDragDropFile} />
            <textarea
              value={importData}
              onChange={e => setImportData(e.target.value)}
              placeholder='{"version":1,"authenticator":[...]}'
              rows={4}
              className="w-full rounded-xl border border-white/8 bg-white/5 px-4 py-3 text-xs font-mono text-foreground placeholder:text-[#A0A4B8]/40 outline-none focus:border-[#6D4AFF]/30 transition-all resize-none mt-3"
            />
            {importError && <p className="text-xs text-[#FF5C7A] mt-2 bg-[#FF5C7A]/5 rounded-lg px-3 py-2">{importError}</p>}
            <div className="flex gap-3 mt-4">
              <button onClick={() => { setShowImport(false); setImportError(''); }} className="flex-1 rounded-xl border border-white/8 bg-white/5 py-3 text-sm font-semibold text-foreground hover:bg-white/10 transition-all">Cancel</button>
              <button onClick={handleImport} disabled={importing} className="flex-1 rounded-xl bg-gradient-to-r from-[#6D4AFF] to-[#8B5CF6] py-3 text-sm font-semibold text-white disabled:opacity-50 shadow-lg shadow-[#6D4AFF]/20">
                {importing ? 'Importing...' : 'Import'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── QR Scanner ─── */}
      {showScanner && <QRScanner onScan={handleScan} onClose={() => setShowScanner(false)} />}

      <BottomNav />
    </div>
  );
}

function AddOptionButton({ icon: Icon, color, title, desc, onClick }: { icon: any; color: string; title: string; desc: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-4 rounded-2xl border border-white/6 bg-white/[0.02] p-4 text-left transition-all hover:border-white/15 hover:bg-white/[0.04] active:scale-[0.99] group">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl shrink-0 transition-all group-hover:scale-105" style={{ backgroundColor: `${color}10` }}>
        <Icon size={22} style={{ color }} />
      </div>
      <div>
        <div className="font-semibold text-sm">{title}</div>
        <div className="text-xs text-[#A0A4B8]">{desc}</div>
      </div>
    </button>
  );
}
