import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  Check, Copy, Plus, QrCode, Search, Star, Trash2, X,
  Upload, Download, ShieldCheck,
  LayoutGrid, List, Key, Eye, EyeOff, Command,
  WifiOff, ChevronRight,
  Settings, Sun,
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
type ViewMode = 'grid' | 'list';

const BACKUP_KEY = 'auth_last_backup';
const BACKUP_INTERVAL_DAYS = 7;

const GRADIENTS: [string, string][] = [
  ['#6D4AFF', '#8B5CF6'], ['#FF5C7A', '#FF8A9E'], ['#00D26A', '#34D399'],
  ['#FFB020', '#FFD666'], ['#3182CE', '#60A5FA'], ['#D53F8C', '#F472B6'],
  ['#DD6B20', '#FB923C'], ['#00B5D8', '#22D3EE'], ['#38A169', '#4ADE80'],
  ['#7C3AED', '#A78BFA'], ['#EC4899', '#F9A8D4'], ['#14B8A6', '#5EEAD4'],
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
  const initial = (name || issuer || '?')[0].toUpperCase();
  const [gradFrom, gradTo] = serviceGradient(svc);
  const dims = size === 'sm' ? 'h-9 w-9 text-sm' : size === 'lg' ? 'h-14 w-14 text-lg' : 'h-10 w-10 text-base';
  return (
    <div
      className={`relative flex ${dims} shrink-0 items-center justify-center rounded-full text-white font-bold shadow-sm overflow-hidden`}
      style={{ background: `linear-gradient(135deg, ${gradFrom}, ${gradTo})` }}
    >
      <span className="relative z-10 drop-shadow-sm">{initial}</span>
    </div>
  );
}

function CountdownText({ remaining }: { remaining: number }) {
  const urgent = remaining <= 5;
  return (
    <span className={`text-xs font-mono tabular-nums ${urgent ? 'text-[#FF5C7A] font-bold' : 'text-[#A0A4B8]'}`}>
      {remaining}s
    </span>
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

function SkeletonCard() {
  return (
    <div className="rounded-2xl bg-card/40 border border-white/5 p-5 animate-pulse">
      <div className="flex items-center gap-3 mb-3">
        <div className="h-10 w-10 rounded-full bg-white/5 shrink-0" />
        <div className="space-y-2 flex-1">
          <div className="h-3 w-20 rounded-full bg-white/5" />
          <div className="h-3 w-28 rounded-full bg-white/5" />
        </div>
      </div>
      <div className="h-8 w-40 rounded-lg bg-white/5" />
    </div>
  );
}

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
  const [viewMode, setViewMode] = useState<ViewMode>('list');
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
  const [showSettings, setShowSettings] = useState(false);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const toastId = useRef(0);
  const quickRef = useRef<HTMLInputElement>(null);

  const addToastFn = useCallback((message: string, type?: 'success' | 'error' | 'info') => {
    const id = ++toastId.current;
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => setToasts(p => p.filter(t => t.id !== id)), 3500);
  }, []);
  const removeToast = (id: number) => setToasts(prev => prev.filter(t => t.id !== id));

  useEffect(() => {
    const go = () => setIsOffline(false);
    const goAway = () => setIsOffline(true);
    window.addEventListener('online', go);
    window.addEventListener('offline', goAway);
    return () => { window.removeEventListener('online', go); window.removeEventListener('offline', goAway); };
  }, []);

  useEffect(() => { const t = setTimeout(() => setSplash(false), 800); return () => clearTimeout(t); }, []);

  useEffect(() => {
    if (accounts.length > 0) {
      const last = localStorage.getItem(BACKUP_KEY);
      if (!last || (Date.now() - Number(last)) > BACKUP_INTERVAL_DAYS * 86400000) {
        addToastFn('Backup reminder: export your accounts', 'info');
        localStorage.setItem(BACKUP_KEY, String(Date.now()));
      }
    }
  }, [accounts.length, addToastFn]);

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
    const r = await fetch(`/api/authenticator/${id}/toggle-favorite`, { method: 'POST' });
    if (r.ok) {
      const data = await r.json();
      setAccounts(prev => prev.map(a => a.id === id ? { ...a, favorite: data.favorite } : a));
    }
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

  const closeFab = () => { if (fabOpen) setFabOpen(false); };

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
    <div className="min-h-screen bg-background pb-[calc(7.5rem+env(safe-area-inset-bottom))] text-foreground overflow-x-hidden lg:ml-72 lg:pb-12" onClick={closeFab}>
      {/* Offline badge */}
      {isOffline && (
        <div className="fixed top-0 left-0 right-0 z-[600] flex items-center justify-center gap-2 bg-[#FFB020]/90 backdrop-blur-md py-2 text-sm font-semibold text-black">
          <WifiOff size={14} /> You are offline — showing cached data
        </div>
      )}

      {/* Toasts */}
      <div className="fixed top-4 right-4 z-[500] space-y-2 w-72 pointer-events-none">
        {toasts.map(t => (
          <div key={t.id} className="pointer-events-auto"><ToastItem toast={t} onRemove={removeToast} /></div>
        ))}
      </div>

      <div className="mx-auto w-full max-w-4xl px-4 pb-8 pt-7 sm:px-6 lg:px-10 lg:pt-10">
        {/* ─── Header ─── */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Authenticator</h1>
            <span className="mt-2 block h-1 w-12 rounded-full gradient-brand" />
            {!loading && accounts.length > 0 && (
              <p className="text-xs text-[#A0A4B8] mt-0.5">{accounts.length} account{accounts.length !== 1 ? 's' : ''}</p>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => { setShowQuickSearch(true); setQuickQuery(''); }}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#A0A4B8] hover:text-foreground hover:bg-white/5 transition-all"
              title="Search (Cmd+K)"
            >
              <Search size={16} />
            </button>
            <button
              onClick={() => setHideCodes(v => !v)}
              className={`flex h-8 w-8 items-center justify-center rounded-full transition-all ${
                hideCodes
                  ? 'text-[#6D4AFF] bg-[#6D4AFF]/10'
                  : 'text-[#A0A4B8] hover:text-foreground hover:bg-white/5'
              }`}
              title={hideCodes ? 'Show codes' : 'Hide codes'}
            >
              {hideCodes ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
            <button
              onClick={() => setShowSettings(true)}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#A0A4B8] hover:text-foreground hover:bg-white/5 transition-all"
              title="Settings"
            >
              <Settings size={16} />
            </button>
          </div>
        </div>

        {/* ─── Search ─── */}
        <div className="mb-3">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#A0A4B8]" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search accounts..."
              className="w-full rounded-xl bg-card/60 border border-white/6 py-2.5 pl-9 pr-9 text-sm text-foreground placeholder:text-[#A0A4B8]/50 outline-none focus:border-white/15 transition-all"
            />
            {search && (
              <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A0A4B8] hover:text-foreground">
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* ─── Segmented Toggle ─── */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex gap-1 bg-card/60 border border-white/6 rounded-lg p-0.5">
            {(['list', 'grid'] as ViewMode[]).map(mode => {
              const Icon = mode === 'grid' ? LayoutGrid : List;
              const active = viewMode === mode;
              return (
                <button
                  key={mode}
                  onClick={() => setViewMode(mode)}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-all ${
                    active
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-[#A0A4B8] hover:text-foreground'
                  }`}
                >
                  <Icon size={13} />
                  {mode === 'list' ? 'List' : 'Grid'}
                </button>
              );
            })}
          </div>
          {search && (
            <button onClick={() => setSearch('')} className="text-xs text-[#A0A4B8] hover:text-foreground transition-colors">
              Clear
            </button>
          )}
        </div>

        {/* ─── Loading ─── */}
        {loading && (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)}
          </div>
        )}

        {/* ─── Empty State ─── */}
        {!loading && filtered.length === 0 && (
          <div className="py-20 text-center">
            <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-[#6D4AFF]/20 to-[#8B5CF6]/5">
              <Key size={34} className="text-[#6D4AFF]/40" />
            </div>
            <h3 className="text-lg font-bold mb-1">
              {search || activeCategory !== 'All' ? 'Nothing found' : 'No accounts yet'}
            </h3>
            <p className="text-sm text-[#A0A4B8] mb-6 max-w-xs mx-auto leading-relaxed">
              {search || activeCategory !== 'All'
                ? 'Try a different search or category'
                : 'Add your first two-factor account to start generating codes'}
            </p>
            {!search && activeCategory === 'All' && (
              <button
                onClick={() => { setShowAddSheet(true); setShowManual(false); }}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#6D4AFF] to-[#8B5CF6] px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[#6D4AFF]/20 hover:shadow-xl hover:scale-[1.02] active:scale-[0.98] transition-all"
              >
                <Plus size={15} /> Add Account
              </button>
            )}
          </div>
        )}

        {/* ─── Account Cards ─── */}
        {!loading && filtered.length > 0 && (
          <>
            {/* Grid view — Authy-style card grid */}
            {viewMode === 'grid' && (
              <div className="grid grid-cols-2 gap-3">
                {filtered.map((account, index) => {
                  const urgent = account.remaining <= 5;
                  return (
                    <div
                      key={account.id}
                      onClick={() => !hideCodes && copy(account.id, account.code)}
                      className="group relative rounded-2xl bg-card border border-white/6 p-5 cursor-pointer transition-all duration-200 hover:border-white/12 hover:shadow-sm active:scale-[0.97]"
                      style={{ animation: `slideUp 0.3s cubic-bezier(0.16,1,0.3,1) ${index * 0.04}s both` }}
                    >
                      <div className="flex flex-col items-center text-center gap-2.5">
                        <ServiceAvatar name={account.name} issuer={account.issuer} size="md" />
                        <div className="min-w-0 w-full">
                          <div className="flex items-center justify-center gap-1">
                            <div className="text-sm font-semibold truncate">{account.issuer || account.name}</div>
                            {account.favorite && <Star size={9} className="text-[#FFB020] fill-[#FFB020] shrink-0" />}
                          </div>
                          {account.issuer && account.name && (
                            <div className="text-[11px] text-[#A0A4B8] truncate">{account.name}</div>
                          )}
                        </div>
                        <div className={`w-full ${hideCodes ? 'blur-lg select-none' : ''}`}>
                          <span className={`block font-mono text-2xl font-black tracking-[0.2em] leading-none transition-all duration-200 ${
                            copiedId === account.id ? 'text-[#00D26A]' : urgent ? 'text-[#FF5C7A]' : 'text-foreground'
                          }`}>
                            {copiedId === account.id ? 'Copied!' : (account.code || '--- ---')}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <CountdownText remaining={account.remaining} />
                          {account.favorite && <Star size={11} className="text-[#FFB020] fill-[#FFB020]" />}
                          <button
                            onClick={(e) => { e.stopPropagation(); del(account.id, account.name); }}
                            className="text-[#A0A4B8]/40 hover:text-[#FF5C7A] transition-colors"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* List view — Authy-style rows */}
            {viewMode === 'list' && (
              <div className="divide-y divide-white/5">
                {filtered.map((account, index) => {
                  const urgent = account.remaining <= 5;
                  return (
                    <div
                      key={account.id}
                      onClick={() => !hideCodes && copy(account.id, account.code)}
                      className="flex items-center gap-3 px-4 -mx-4 py-3.5 cursor-pointer transition-all duration-150 hover:bg-white/[0.02] active:bg-white/[0.04]"
                      style={{ animation: `slideUp 0.25s cubic-bezier(0.16,1,0.3,1) ${index * 0.025}s both` }}
                    >
                      <ServiceAvatar name={account.name} issuer={account.issuer} size="sm" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <div className="text-sm font-semibold truncate">{account.issuer || account.name}</div>
                          {account.favorite && <Star size={8} className="text-[#FFB020] fill-[#FFB020] shrink-0" />}
                        </div>
                        {account.issuer && account.name && (
                          <div className="text-[11px] text-[#A0A4B8] truncate">{account.name}</div>
                        )}
                      </div>
                      <div className={`flex items-center gap-3 ${hideCodes ? 'blur-lg select-none' : ''}`}>
                        <span className={`font-mono text-lg font-bold tracking-[0.18em] transition-all duration-200 ${
                          copiedId === account.id ? 'text-[#00D26A]' : urgent ? 'text-[#FF5C7A]' : 'text-foreground'
                        }`}>
                          {copiedId === account.id ? 'Copied!' : (account.code || '--- ---')}
                        </span>
                        <CountdownText remaining={account.remaining} />
                      </div>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={(e) => { e.stopPropagation(); toggleStar(account.id); }}
                          className={`flex h-7 w-7 items-center justify-center rounded-lg transition-all ${
                            account.favorite ? 'text-[#FFB020]' : 'text-[#A0A4B8] hover:text-foreground hover:bg-white/5'
                          }`}
                        >
                          <Star size={11} className={account.favorite ? 'fill-[#FFB020]' : ''} />
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); del(account.id, account.name); }}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-[#A0A4B8] hover:text-[#FF5C7A] hover:bg-[#FF5C7A]/8 transition-all"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* ─── Desktop FAB ─── */}
      <div className="fixed bottom-10 right-10 z-40 hidden lg:block">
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

      {/* ─── Mobile FAB ─── */}
      <div className="fixed bottom-24 right-5 z-40 lg:hidden">
        <button
          onClick={() => { setShowAddSheet(true); setShowManual(false); }}
          className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#6D4AFF] to-[#8B5CF6] text-white shadow-xl shadow-[#6D4AFF]/30 hover:shadow-2xl hover:scale-105 active:scale-95 transition-all duration-200"
        >
          <Plus size={22} />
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
                      <div className="flex h-9 w-9 items-center justify-center rounded-full text-white text-sm font-bold shrink-0" style={{ background: `linear-gradient(135deg, ${g1}, ${g2})` }}>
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
                    <div className="text-xs text-[#A0A4B8]">Grid or list display</div>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  {(['grid', 'list'] as ViewMode[]).map(mode => {
                    const Icon = mode === 'grid' ? LayoutGrid : List;
                    const active = viewMode === mode;
                    return (
                      <button key={mode} onClick={() => setViewMode(mode)} className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all ${active ? 'bg-[#6D4AFF]/15 text-[#6D4AFF]' : 'bg-white/5 text-[#A0A4B8] hover:text-foreground'}`}>
                        <Icon size={13} />
                        {mode === 'grid' ? 'Grid' : 'List'}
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
              {/* Import */}
              <button onClick={() => { setShowImport(true); setShowSettings(false); }} className="flex items-center gap-3 w-full rounded-xl bg-white/5 px-4 py-3 hover:bg-white/10 transition-all">
                <Upload size={16} className="text-[#FFB020]" />
                <div className="text-left flex-1">
                  <div className="text-sm font-semibold">Import Backup</div>
                  <div className="text-xs text-[#A0A4B8]">Restore from JSON file</div>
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
            <textarea
              value={importData}
              onChange={e => setImportData(e.target.value)}
              placeholder='{"version":1,"authenticator":[...]}'
              rows={4}
              className="w-full rounded-xl border border-white/8 bg-white/5 px-4 py-3 text-xs font-mono text-foreground placeholder:text-[#A0A4B8]/40 outline-none focus:border-[#6D4AFF]/30 transition-all resize-none"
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
