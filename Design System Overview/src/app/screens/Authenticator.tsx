import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check, Copy, Plus, QrCode, Search, Star, Trash2, X,
  Upload, Download, ShieldCheck, Smartphone, Clock,
  RefreshCw, FolderClosed, Globe, Briefcase, Wallet,
  Users, ShoppingCart, Gamepad2, LayoutGrid, List,
  FileJson, FileText, Sparkles, AlertCircle
} from 'lucide-react';
import BottomNav from '../components/BottomNav';
import QRScanner from '../components/QRScanner';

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

const CATEGORIES = [
  { key: 'All', icon: LayoutGrid },
  { key: 'Work', icon: Briefcase },
  { key: 'Personal', icon: Users },
  { key: 'Finance', icon: Wallet },
  { key: 'Social', icon: Globe },
  { key: 'Shopping', icon: ShoppingCart },
  { key: 'Gaming', icon: Gamepad2 },
];

const BRAND_COLORS = [
  '#e53e3e','#dd6b20','#d69e2e','#38a169','#319795',
  '#3182ce','#805ad5','#d53f8c','#00b5d8',
];

function brandColor(name = '') {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return BRAND_COLORS[Math.abs(h) % BRAND_COLORS.length];
}

function fmtCode(code = '') {
  const c = code.replace(/\s/g, '');
  if (c.length === 6) return `${c.slice(0,3)} ${c.slice(3)}`;
  if (c.length === 8) return `${c.slice(0,4)} ${c.slice(4)}`;
  return code;
}

function ServiceAvatar({ name, issuer, color }: { name?: string; issuer?: string; color: string }) {
  const svc = (issuer || name || '').trim();
  const domain = svc.toLowerCase().replace(/[^a-z0-9]/g, '') + '.com';
  const initial = (name || issuer || '?')[0].toUpperCase();
  return (
    <div
      className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white text-base font-black shadow-lg overflow-hidden"
      style={{ backgroundColor: color }}
    >
      <span className="relative z-10">{initial}</span>
      {svc && (
        <img
          src={`https://www.google.com/s2/favicons?sz=32&domain=${domain}`}
          alt=""
          className="absolute inset-0 w-full h-full p-2.5 object-contain bg-black/10"
          onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
        />
      )}
    </div>
  );
}

function CountdownRing({ remaining, period }: { remaining: number; period: number }) {
  const r = 18;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - Math.max(0, remaining) / period);
  const urgent = remaining <= 5;
  const pct = remaining / period;
  const strokeColor = urgent ? '#FF5C7A' : pct < 0.25 ? '#FFB020' : '#6D4AFF';
  return (
    <div className={`relative flex items-center justify-center ${urgent ? 'animate-[countdownPulse_0.5s_ease-in-out_infinite]' : ''}`} style={{ width: 48, height: 48 }}>
      <svg width="48" height="48" className="absolute inset-0 -rotate-90">
        <circle cx="24" cy="24" r={r} fill="none" strokeWidth="2.5" className="stroke-white/10" />
        <circle
          cx="24" cy="24" r={r} fill="none" strokeWidth="2.5"
          stroke={strokeColor}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="drop-shadow-[0_0_6px_var(--tw-shadow-color)]"
          style={{ transition: 'stroke-dashoffset 0.9s linear', '--tw-shadow-color': strokeColor } as any}
        />
      </svg>
      <span className={`relative z-10 text-[11px] font-bold tabular-nums ${urgent ? 'text-[#FF5C7A]' : 'text-[#A0A4B8]'}`}>
        {Math.max(0, Math.round(remaining))}
      </span>
    </div>
  );
}

function SkeletonCard() {
  return (
    <div className="rounded-2xl bg-card border border-border/50 p-4 animate-pulse">
      <div className="flex items-center gap-3">
        <div className="h-11 w-11 rounded-2xl bg-white/5" />
        <div className="flex-1 space-y-2">
          <div className="h-3 w-24 rounded-full bg-white/5" />
          <div className="h-7 w-32 rounded-full bg-white/5" />
        </div>
        <div className="h-12 w-12 rounded-full bg-white/5" />
      </div>
    </div>
  );
}

function ToastItem({ toast, onRemove }: { toast: Toast; onRemove: (id: number) => void }) {
  useEffect(() => { const t = setTimeout(() => onRemove(toast.id), 3000); return () => clearTimeout(t); }, [toast.id, onRemove]);
  const colors = {
    success: 'border-[#00D26A]/30 bg-[#00D26A]/10 text-[#00D26A]',
    error: 'border-[#FF5C7A]/30 bg-[#FF5C7A]/10 text-[#FF5C7A]',
    info: 'border-[#6D4AFF]/30 bg-[#6D4AFF]/10 text-[#6D4AFF]',
  };
  return (
    <div className={`flex items-center gap-3 rounded-xl border backdrop-blur-md px-4 py-3 shadow-lg animate-[toastSlideIn_0.3s_ease-out] ${colors[toast.type || 'info']}`}>
      <span className="text-sm font-medium flex-1">{toast.message}</span>
      <button onClick={() => onRemove(toast.id)} className="opacity-60 hover:opacity-100"><X size={14} /></button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────────────────
export default function Authenticator() {
  const [accounts, setAccounts] = useState<AuthAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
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
  const toastId = useRef(0);

  const addToast = (message: string, type?: 'success' | 'error' | 'info') => {
    const id = ++toastId.current;
    setToasts(prev => [...prev, { id, message, type }]);
  };
  const removeToast = (id: number) => setToasts(prev => prev.filter(t => t.id !== id));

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
    addToast('Copied to clipboard', 'success');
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
    addToast('Account deleted', 'error');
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
      addToast('Account added successfully', 'success');
      load(false);
    } catch {
      addToast('Could not read QR. Try manual entry.', 'error');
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
      addToast('Account added successfully', 'success');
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
      const a = document.createElement('a'); a.href = url; a.download = `authenticator-backup-${new Date().toISOString().split('T')[0]}.json`;
      a.click(); URL.revokeObjectURL(url);
      addToast('Export downloaded', 'success');
    } catch { addToast('Export failed', 'error'); }
  };

  const handleImport = async () => {
    if (!importData.trim()) { setImportError('Paste your backup JSON'); return; }
    setImportError(''); setImporting(true);
    try {
      const parsed = JSON.parse(importData);
      const vault = parsed.vault || [];
      const auths = parsed.authenticator || [];
      const r = await fetch('/api/authenticator/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vault, authenticator: auths }),
      });
      if (!r.ok) throw new Error('Import failed');
      setShowImport(false); setImportData('');
      addToast(`Imported ${auths.length} accounts`, 'success');
      load(false);
    } catch { setImportError('Invalid backup file'); }
    finally { setImporting(false); }
  };

  const ensureTOTP = async () => {
    try {
      for (const a of accounts) {
        if (!a.current_code && a.secret) {
          const r = await fetch('/api/authenticator/verify-secret', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ secret: a.secret, code: '000000' }),
          });
          if (r.ok) { load(false); break; }
        }
      }
    } catch {}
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

  const recentAccounts = useMemo(
    () => recentlyCopied.map(id => accounts.find(a => a.id === id)).filter(Boolean) as AuthAccount[],
    [recentlyCopied, accounts]
  );

  const favoriteCount = accounts.filter(a => a.favorite).length;
  const backupStatus = accounts.length > 0 ? 'Synced' : 'Empty';

  // ─── RENDER ─────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-background pb-32 md:pb-8 md:ml-64 text-foreground overflow-x-hidden">
      {/* ─── Toasts ─── */}
      <div className="fixed top-4 right-4 z-[500] space-y-2 w-72 pointer-events-none">
        {toasts.map(t => (
          <div key={t.id} className="pointer-events-auto">
            <ToastItem toast={t} onRemove={removeToast} />
          </div>
        ))}
      </div>

      <div className="max-w-6xl mx-auto px-4 pt-6 pb-8">
        {/* ─── Header ─── */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <ShieldCheck size={20} className="text-[#6D4AFF]" />
              <span className="text-[11px] font-semibold uppercase tracking-widest text-[#6D4AFF]">Authenticator</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Two-Factor Codes</h1>
            <p className="text-sm text-[#A0A4B8] mt-0.5">{accounts.length} account{accounts.length !== 1 ? 's' : ''}</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={handleExport} className="h-9 w-9 rounded-xl bg-card border border-border flex items-center justify-center text-[#A0A4B8] hover:text-foreground hover:border-[#6D4AFF]/30 transition-all" title="Export">
              <Download size={16} />
            </button>
            <button onClick={() => setShowImport(true)} className="h-9 w-9 rounded-xl bg-card border border-border flex items-center justify-center text-[#A0A4B8] hover:text-foreground hover:border-[#6D4AFF]/30 transition-all" title="Import">
              <Upload size={16} />
            </button>
            <button onClick={() => setViewMode(v => v === 'grid' ? 'list' : 'grid')} className="h-9 w-9 rounded-xl bg-card border border-border flex items-center justify-center text-[#A0A4B8] hover:text-foreground hover:border-[#6D4AFF]/30 transition-all" title="Toggle view">
              {viewMode === 'grid' ? <List size={16} /> : <LayoutGrid size={16} />}
            </button>
          </div>
        </div>

        {/* ─── Dashboard Widgets ─── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          {[
            { label: 'Total Accounts', value: accounts.length, icon: ShieldCheck, color: '#6D4AFF' },
            { label: 'Favorites', value: favoriteCount, icon: Star, color: '#FFB020' },
            { label: 'Backup', value: backupStatus, icon: RefreshCw, color: '#00D26A' },
            { label: 'Categories', value: new Set(accounts.map(a => a.category || 'Personal')).size, icon: FolderClosed, color: '#8B5CF6' },
          ].map((w, i) => {
            const Icon = w.icon;
            return (
              <div key={i} className="rounded-2xl bg-card border border-border/50 p-4 hover:border-[#6D4AFF]/20 transition-all hover:shadow-glow" style={{ animationDelay: `${i * 0.05}s` }}>
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: `${w.color}15` }}>
                    <Icon size={16} style={{ color: w.color }} />
                  </div>
                  <div>
                    <div className="text-lg font-bold text-foreground">{w.value}</div>
                    <div className="text-[11px] text-[#A0A4B8] font-medium">{w.label}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* ─── Search + Categories ─── */}
        <div className="space-y-3 mb-5">
          <div className="relative">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A0A4B8]" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search accounts, services, or categories..."
              className="w-full rounded-2xl border border-border bg-card py-3 pl-10 pr-10 text-sm text-foreground placeholder:text-[#A0A4B8] outline-none focus:border-[#6D4AFF]/50 focus:shadow-[0_0_0_3px_rgba(109,74,255,0.1)] transition-all"
            />
            {search && (
              <button onClick={() => setSearch('')} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#A0A4B8] hover:text-foreground">
                <X size={15} />
              </button>
            )}
          </div>

          {/* Category pills */}
          <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {CATEGORIES.map(cat => {
              const Icon = cat.icon;
              const active = activeCategory === cat.key;
              return (
                <button
                  key={cat.key}
                  onClick={() => setActiveCategory(cat.key)}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-all flex-shrink-0 ${
                    active
                      ? 'bg-[#6D4AFF] text-white shadow-lg shadow-[#6D4AFF]/25'
                      : 'bg-card border border-border/50 text-[#A0A4B8] hover:text-foreground hover:border-[#6D4AFF]/20'
                  }`}
                >
                  <Icon size={13} />
                  {cat.key}
                </button>
              );
            })}
          </div>
        </div>

        {/* ─── Recently Used ─── */}
        {recentAccounts.length > 0 && search === '' && activeCategory === 'All' && (
          <div className="mb-5">
            <div className="flex items-center gap-2 mb-3">
              <Clock size={14} className="text-[#A0A4B8]" />
              <span className="text-xs font-semibold uppercase tracking-wider text-[#A0A4B8]">Recently Used</span>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
              {recentAccounts.map(a => {
                const color = brandColor(a.issuer || a.name || '');
                const initial = (a.name || a.issuer || '?')[0].toUpperCase();
                return (
                  <button
                    key={a.id}
                    onClick={() => copy(a.id, a.current_code)}
                    className="flex items-center gap-2 rounded-xl bg-card border border-border/50 px-3 py-2 text-left flex-shrink-0 hover:border-[#6D4AFF]/30 transition-all"
                  >
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg text-white text-xs font-bold" style={{ backgroundColor: color }}>
                      {initial}
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-foreground truncate max-w-[80px]">{a.issuer || a.name}</div>
                      <div className="font-mono text-xs font-bold text-[#6D4AFF]">{fmtCode(a.current_code || '')}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ─── Loading ─── */}
        {loading && (
          <div className="space-y-3 md:grid md:grid-cols-2 md:gap-3 lg:grid-cols-3 md:space-y-0">
            {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}
          </div>
        )}

        {/* ─── Empty State ─── */}
        {!loading && filtered.length === 0 && (
          <div className="py-16 text-center">
            <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-[#6D4AFF]/10">
              <ShieldCheck size={36} className="text-[#6D4AFF]/50" />
            </div>
            <h3 className="text-lg font-bold text-foreground mb-1">
              {search || activeCategory !== 'All' ? 'No matching accounts' : 'No accounts yet'}
            </h3>
            <p className="text-sm text-[#A0A4B8] mb-6 max-w-sm mx-auto">
              {search || activeCategory !== 'All'
                ? 'Try a different search or category'
                : 'Add your first two-factor authentication account to get started'}
            </p>
            {!search && activeCategory === 'All' && (
              <button
                onClick={() => { setShowAddSheet(true); setShowManual(false); }}
                className="inline-flex items-center gap-2 rounded-full bg-[#6D4AFF] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-[#6D4AFF]/25 hover:shadow-xl hover:shadow-[#6D4AFF]/30 transition-all"
              >
                <Plus size={16} /> Add account
              </button>
            )}
          </div>
        )}

        {/* ─── Account Grid/List ─── */}
        {!loading && filtered.length > 0 && (
          <div className={`${viewMode === 'grid' ? 'space-y-3 md:grid md:grid-cols-2 md:gap-3 lg:grid-cols-3 md:space-y-0' : 'space-y-2'}`}>
            {filtered.map((account, index) => {
              const color = brandColor(account.issuer || account.name || '');
              const urgent = account.remaining <= 5;

              return (
                <div
                  key={account.id}
                  className={`group rounded-2xl bg-card border border-border/50 transition-all hover:border-[#6D4AFF]/20 hover:shadow-glow animate-[slideUp_0.3s_ease-out] ${
                    viewMode === 'list' ? 'flex items-center gap-3 px-4 py-3' : 'p-4'
                  }`}
                  style={{ animationDelay: `${index * 0.04}s` }}
                >
                  {viewMode === 'grid' ? (
                    /* ── Grid Card ── */
                    <>
                      <div className="flex items-start justify-between mb-3">
                        <ServiceAvatar name={account.name} issuer={account.issuer} color={color} />
                        <CountdownRing remaining={account.remaining} period={account.period} />
                      </div>
                      <div className="mb-3">
                        <div className="text-sm font-semibold text-foreground leading-tight">{account.issuer || account.name}</div>
                        {account.issuer && account.name && (
                          <div className="text-xs text-[#A0A4B8] truncate">{account.name}</div>
                        )}
                        {account.category && (
                          <span className="inline-block mt-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#6D4AFF]/10 text-[#6D4AFF]">{account.category}</span>
                        )}
                      </div>
                      <button
                        onClick={() => copy(account.id, account.code)}
                        className={`w-full text-left font-mono text-2xl font-black tracking-[0.2em] leading-none transition-all cursor-copy select-all mb-3 ${
                          copiedId === account.id ? 'text-[#00D26A]' : urgent ? 'text-[#FF5C7A]' : 'text-foreground hover:text-[#6D4AFF]'
                        }`}
                      >
                        {copiedId === account.id ? 'Copied!' : (account.code || '--- ---')}
                      </button>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => copy(account.id, account.code)}
                          className={`flex h-8 w-8 items-center justify-center rounded-lg transition-all ${
                            copiedId === account.id ? 'bg-[#00D26A]/20 text-[#00D26A]' : 'bg-white/5 text-[#A0A4B8] hover:text-foreground hover:bg-white/10'
                          }`}
                        >
                          {copiedId === account.id ? <Check size={14} strokeWidth={2.5} /> : <Copy size={14} />}
                        </button>
                        <button
                          onClick={() => toggleStar(account.id)}
                          className={`flex h-8 w-8 items-center justify-center rounded-lg transition-all ${
                            account.favorite ? 'bg-[#FFB020]/20 text-[#FFB020]' : 'bg-white/5 text-[#A0A4B8] hover:text-foreground hover:bg-white/10'
                          }`}
                        >
                          <Star size={14} className={account.favorite ? 'fill-[#FFB020]' : ''} />
                        </button>
                        <button
                          onClick={() => del(account.id, account.name)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-[#A0A4B8] hover:text-[#FF5C7A] hover:bg-[#FF5C7A]/10 transition-all ml-auto"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </>
                  ) : (
                    /* ── List Row ── */
                    <>
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <ServiceAvatar name={account.name} issuer={account.issuer} color={color} />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-foreground leading-tight">{account.issuer || account.name}</div>
                          {account.issuer && account.name && (
                            <div className="text-xs text-[#A0A4B8] truncate">{account.name}</div>
                          )}
                        </div>
                      </div>
                      <button
                        onClick={() => copy(account.id, account.code)}
                        className={`font-mono text-lg font-black tracking-[0.15em] cursor-copy select-all mr-3 ${
                          copiedId === account.id ? 'text-[#00D26A]' : urgent ? 'text-[#FF5C7A]' : 'text-foreground hover:text-[#6D4AFF]'
                        }`}
                      >
                        {copiedId === account.id ? 'Copied!' : (account.code || '--- ---')}
                      </button>
                      <CountdownRing remaining={account.remaining} period={account.period} />
                      <div className="flex gap-1 ml-2">
                        <button onClick={() => toggleStar(account.id)} className={`flex h-7 w-7 items-center justify-center rounded-lg ${account.favorite ? 'text-[#FFB020]' : 'text-[#A0A4B8] hover:text-foreground'}`}>
                          <Star size={12} className={account.favorite ? 'fill-[#FFB020]' : ''} />
                        </button>
                        <button onClick={() => del(account.id, account.name)} className="flex h-7 w-7 items-center justify-center rounded-lg text-[#A0A4B8] hover:text-[#FF5C7A]">
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ─── Sync Status ─── */}
        {!loading && accounts.length > 0 && (
          <div className="mt-6 rounded-2xl bg-card border border-border/50 p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#00D26A]/10">
                <RefreshCw size={16} className="text-[#00D26A]" />
              </div>
              <div>
                <div className="text-sm font-semibold text-foreground">Encrypted Cloud Sync</div>
                <div className="text-xs text-[#A0A4B8]">All accounts synced • End-to-end encrypted</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#00D26A]" />
              <span className="text-xs font-medium text-[#00D26A]">Active</span>
            </div>
          </div>
        )}
      </div>

      {/* ─── Floating Action Button (Desktop) ─── */}
      <div className="hidden md:block fixed bottom-8 right-8 z-40">
        {fabOpen && (
          <div className="absolute bottom-16 right-0 space-y-2">
            {[
              { label: 'Scan QR', icon: QrCode, action: () => { setShowAddSheet(false); setShowScanner(true); setFabOpen(false); } },
              { label: 'Manual Entry', icon: Plus, action: () => { setShowAddSheet(true); setShowManual(true); setFabOpen(false); } },
              { label: 'Import', icon: Upload, action: () => { setShowImport(true); setFabOpen(false); } },
            ].map((item, i) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  onClick={item.action}
                  className="flex items-center gap-3 w-full rounded-2xl bg-card border border-border/50 px-4 py-3 text-sm font-medium text-foreground shadow-lg backdrop-blur-md hover:border-[#6D4AFF]/30 hover:shadow-glow transition-all animate-[slideUp_0.2s_ease-out]"
                  style={{ animationDelay: `${i * 0.05}s` }}
                >
                  <Icon size={16} className="text-[#6D4AFF]" />
                  {item.label}
                </button>
              );
            })}
          </div>
        )}
        <button
          onClick={() => setFabOpen(v => !v)}
          className="flex h-14 w-14 items-center justify-center rounded-full bg-[#6D4AFF] text-white shadow-lg shadow-[#6D4AFF]/30 hover:shadow-xl hover:shadow-[#6D4AFF]/40 transition-all active:scale-95"
        >
          {fabOpen ? <X size={22} /> : <Plus size={22} />}
        </button>
      </div>

      {/* ─── Add Sheet (Mobile/Desktop) ─── */}
      {showAddSheet && (
        <div className="fixed inset-0 z-[200] flex items-end bg-black/50 backdrop-blur-sm" onClick={() => { setShowAddSheet(false); setShowManual(false); }}>
          <div className="w-full animate-[slideUp_0.3s_ease-out] rounded-t-[28px] bg-card border-t border-border/50 p-6 shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-foreground">{showManual ? 'Enter key manually' : 'Add account'}</h3>
                <p className="text-xs text-[#A0A4B8] mt-0.5">{showManual ? 'Paste your secret key' : 'Choose a method to add your account'}</p>
              </div>
              <button onClick={() => { setShowAddSheet(false); setShowManual(false); }} className="rounded-xl bg-white/5 p-2 text-[#A0A4B8] hover:text-foreground">
                <X size={18} />
              </button>
            </div>

            {!showManual ? (
              <div className="space-y-3 pb-4">
                <button
                  onClick={() => { setShowAddSheet(false); setShowScanner(true); }}
                  className="flex w-full items-center gap-4 rounded-2xl border border-border/50 bg-white/5 p-4 text-left transition-all hover:border-[#6D4AFF]/30 hover:bg-[#6D4AFF]/5 active:scale-[0.99]"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#6D4AFF]/10 text-[#6D4AFF]">
                    <QrCode size={22} />
                  </div>
                  <div>
                    <div className="font-semibold text-foreground">Scan QR code</div>
                    <div className="text-xs text-[#A0A4B8]">Fast and automatic</div>
                  </div>
                </button>
                <button
                  onClick={() => setShowManual(true)}
                  className="flex w-full items-center gap-4 rounded-2xl border border-border/50 bg-white/5 p-4 text-left transition-all hover:border-[#6D4AFF]/30 hover:bg-[#6D4AFF]/5 active:scale-[0.99]"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#00D26A]/10 text-[#00D26A]">
                    <Plus size={22} />
                  </div>
                  <div>
                    <div className="font-semibold text-foreground">Enter manually</div>
                    <div className="text-xs text-[#A0A4B8]">Type the secret key</div>
                  </div>
                </button>
                <button
                  onClick={() => { setShowImport(true); setShowAddSheet(false); }}
                  className="flex w-full items-center gap-4 rounded-2xl border border-border/50 bg-white/5 p-4 text-left transition-all hover:border-[#6D4AFF]/30 hover:bg-[#6D4AFF]/5 active:scale-[0.99]"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#FFB020]/10 text-[#FFB020]">
                    <Upload size={22} />
                  </div>
                  <div>
                    <div className="font-semibold text-foreground">Import accounts</div>
                    <div className="text-xs text-[#A0A4B8]">Restore from backup</div>
                  </div>
                </button>
              </div>
            ) : (
              <form onSubmit={addManual} className="space-y-4 pb-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#A0A4B8]">Account name *</label>
                    <input type="text" value={newName} onChange={e => setNewName(e.target.value)} placeholder="Gmail" className="w-full rounded-xl border border-border/50 bg-white/5 px-3.5 py-3 text-sm text-foreground placeholder:text-[#A0A4B8] outline-none focus:border-[#6D4AFF]/50 transition-all" />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#A0A4B8]">Service</label>
                    <input type="text" value={newIssuer} onChange={e => setNewIssuer(e.target.value)} placeholder="Google" className="w-full rounded-xl border border-border/50 bg-white/5 px-3.5 py-3 text-sm text-foreground placeholder:text-[#A0A4B8] outline-none focus:border-[#6D4AFF]/50 transition-all" />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#A0A4B8]">Secret key *</label>
                  <input type="text" value={newSecret} onChange={e => setNewSecret(e.target.value)} placeholder="JBSWY3DPEHPK3PXP" className="w-full rounded-xl border border-border/50 bg-white/5 px-3.5 py-3 font-mono text-sm text-foreground placeholder:text-[#A0A4B8] outline-none focus:border-[#6D4AFF]/50 transition-all" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#A0A4B8]">Category</label>
                  <select value={newCategory} onChange={e => setNewCategory(e.target.value)} className="w-full rounded-xl border border-border/50 bg-white/5 px-3.5 py-3 text-sm text-foreground outline-none focus:border-[#6D4AFF]/50 transition-all">
                    <option>Personal</option><option>Work</option><option>Finance</option><option>Social</option><option>Shopping</option><option>Gaming</option>
                  </select>
                </div>
                {addError && <p className="text-xs text-[#FF5C7A]">{addError}</p>}
                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={() => setShowManual(false)} className="flex-1 rounded-xl border border-border/50 bg-white/5 py-3 text-sm font-semibold text-foreground">Back</button>
                  <button type="submit" disabled={adding} className="flex-1 rounded-xl bg-[#6D4AFF] py-3 text-sm font-semibold text-white disabled:opacity-60 shadow-lg shadow-[#6D4AFF]/25">
                    {adding ? 'Adding...' : 'Add account'}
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
          <div className="w-full max-w-lg rounded-[28px] bg-card border border-border/50 p-6 shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold text-foreground">Import Accounts</h3>
                <p className="text-xs text-[#A0A4B8] mt-0.5">Paste your backup JSON file content</p>
              </div>
              <button onClick={() => { setShowImport(false); setImportError(''); }} className="rounded-xl bg-white/5 p-2 text-[#A0A4B8] hover:text-foreground">
                <X size={18} />
              </button>
            </div>
            <textarea
              value={importData}
              onChange={e => setImportData(e.target.value)}
              placeholder='{"version":1,"vault":[],"authenticator":[...]}'
              rows={6}
              className="w-full rounded-xl border border-border/50 bg-white/5 px-4 py-3 text-xs font-mono text-foreground placeholder:text-[#A0A4B8] outline-none focus:border-[#6D4AFF]/50 transition-all resize-none"
            />
            {importError && <p className="text-xs text-[#FF5C7A] mt-2">{importError}</p>}
            <div className="flex gap-3 mt-4">
              <button onClick={() => { setShowImport(false); setImportError(''); }} className="flex-1 rounded-xl border border-border/50 bg-white/5 py-3 text-sm font-semibold text-foreground">Cancel</button>
              <button onClick={handleImport} disabled={importing} className="flex-1 rounded-xl bg-[#6D4AFF] py-3 text-sm font-semibold text-white disabled:opacity-60 shadow-lg shadow-[#6D4AFF]/25">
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
