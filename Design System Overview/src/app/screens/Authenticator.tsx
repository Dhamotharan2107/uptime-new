import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Plus, QrCode, Search, Star, Trash2, X } from 'lucide-react';
import BottomNav from '../components/BottomNav';
import QRScanner from '../components/QRScanner';

type AuthAccount = {
  id: number;
  name?: string;
  issuer?: string;
  secret?: string;
  category?: string;
  favorite?: boolean;
  current_code?: string;
  remaining?: number;
  period?: number;
};

const BRAND_COLORS = [
  '#e53e3e','#dd6b20','#d69e2e','#38a169','#319795',
  '#3182ce','#805ad5','#d53f8c','#00b5d8','#e53e3e',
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

function ServiceAvatar({ name, issuer, color, initial }: { name?: string; issuer?: string; color: string; initial: string }) {
  const [err, setErr] = useState(false);
  const svc = (issuer || name || '').trim();
  const domain = svc.toLowerCase().replace(/[^a-z0-9]/g, '') + '.com';
  if (err || !svc) {
    return (
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white text-base font-black shadow-sm" style={{ backgroundColor: color }}>
        {initial}
      </div>
    );
  }
  return (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
      <img
        src={`https://www.google.com/s2/favicons?sz=32&domain=${domain}`}
        alt=""
        onError={() => setErr(true)}
        className="w-6 h-6 object-contain"
      />
    </div>
  );
}

function CountdownRing({ remaining, period }: { remaining: number; period: number }) {
  const r = 16;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - remaining / period);
  const urgent = remaining <= 5;
  return (
    <div className={`relative flex items-center justify-center ${urgent ? 'animate-pulse' : ''}`} style={{ width: 44, height: 44 }}>
      <svg width="44" height="44" className="absolute inset-0 -rotate-90">
        <circle cx="22" cy="22" r={r} fill="none" strokeWidth="2.5" className="stroke-border" />
        <circle
          cx="22" cy="22" r={r} fill="none" strokeWidth="2.5"
          stroke={urgent ? '#ef4444' : '#8b5cf6'}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 0.9s linear' }}
        />
      </svg>
      <span className={`relative z-10 text-[11px] font-black tabular-nums ${urgent ? 'text-red-500' : 'text-muted-foreground'}`}>
        {remaining}
      </span>
    </div>
  );
}

export default function Authenticator() {
  const [accounts, setAccounts] = useState<AuthAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [newName, setNewName] = useState('');
  const [newIssuer, setNewIssuer] = useState('');
  const [newSecret, setNewSecret] = useState('');
  const [newCategory, setNewCategory] = useState('Personal');
  const [addError, setAddError] = useState('');
  const [adding, setAdding] = useState(false);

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
    setTimeout(() => setCopiedId(null), 1800);
  };

  const toggleStar = async (id: number) => {
    await fetch(`/api/authenticator/${id}/toggle-favorite`, { method: 'POST' });
    load(false);
  };

  const del = async (id: number, name?: string) => {
    if (!confirm(`Delete "${name || 'this account'}"?`)) return;
    await fetch(`/api/authenticator/${id}`, { method: 'DELETE' });
    load(false);
  };

  const handleScan = async (data: string) => {
    setShowScanner(false);
    try {
      const match = data.match(/^otpauth:\/\/totp\/([^?]+)\?(.*)$/);
      if (!match) throw new Error('Not a valid QR');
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
      load(false);
    } catch { alert('Could not read QR. Try manual entry.'); }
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
      setShowAdd(false); setShowManual(false);
      load(false);
    } catch (err) { setAddError(err instanceof Error ? err.message : 'Failed to add'); }
    finally { setAdding(false); }
  };

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return accounts
      .map(a => ({
        ...a,
        code: fmtCode(a.current_code || ''),
        remaining: Number(a.remaining || a.period || 30),
        period: Number(a.period || 30),
      }))
      .filter(a => !q || `${a.name} ${a.issuer} ${a.category}`.toLowerCase().includes(q))
      .sort((a, b) => (b.favorite ? 1 : 0) - (a.favorite ? 1 : 0));
  }, [accounts, search]);

  return (
    <div className="min-h-screen bg-background pb-32 md:pb-8 md:ml-64 text-foreground">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-md border-b border-border px-4 pt-12 pb-4">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Authenticator</h1>
            <p className="text-xs text-muted-foreground">{accounts.length} account{accounts.length !== 1 ? 's' : ''}</p>
          </div>
          <button
            onClick={() => { setShowAdd(true); setShowManual(false); }}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-white shadow-md"
          >
            <Plus size={20} />
          </button>
        </div>
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search accounts..."
            className="w-full rounded-2xl border border-border bg-card py-2.5 pl-9 pr-4 text-sm outline-none focus:border-primary transition-colors"
          />
        </div>
      </div>

      <div className="px-4 pt-3 space-y-2 md:grid md:grid-cols-2 md:gap-3 md:space-y-0 lg:grid-cols-3">
        {loading && (
          <div className="py-16 text-center text-sm text-muted-foreground md:col-span-2 lg:col-span-3">Loading...</div>
        )}

        {!loading && filtered.length === 0 && (
          <div className="py-16 text-center md:col-span-2 lg:col-span-3">
            <div className="text-5xl mb-3">🔐</div>
            <p className="font-semibold text-foreground">No accounts yet</p>
            <p className="text-sm text-muted-foreground mt-1 mb-6">Add your first authenticator account</p>
            <button
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-md"
            >
              <Plus size={16} /> Add account
            </button>
          </div>
        )}

        {!loading && filtered.map((account, index) => {
          const color = brandColor(account.issuer || account.name || '');
          const initial = (account.name || account.issuer || '?')[0].toUpperCase();
          const urgent = account.remaining <= 5;

          return (
            <div
              key={account.id}
              className="flex items-center gap-3 rounded-2xl bg-card border border-border px-4 py-3.5 shadow-sm transition-all active:scale-[0.99] hover:border-primary/30 hover:shadow-[0_4px_24px_rgba(139,92,246,0.12)] animate-[slideUp_0.3s_ease-out]"
              style={{ animationDelay: `${index * 0.05}s` }}
            >
              {/* Service logo */}
              <ServiceAvatar name={account.name} issuer={account.issuer} color={color} initial={initial} />

              {/* Info */}
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-foreground leading-tight truncate">
                  {account.issuer || account.name}
                </div>
                {account.issuer && account.name && (
                  <div className="text-xs text-muted-foreground truncate">{account.name}</div>
                )}
                <button
                  onClick={() => copy(account.id, account.code)}
                  title="Click to copy"
                  className={`mt-1.5 font-mono text-2xl font-black tracking-[0.2em] leading-none transition-colors cursor-copy select-all ${
                    copiedId === account.id ? 'text-green-400' : urgent ? 'text-red-500' : 'text-foreground hover:text-primary'
                  }`}
                >
                  {copiedId === account.id ? 'Copied!' : (account.code || '--- ---')}
                </button>
              </div>

              {/* Timer + actions */}
              <div className="flex flex-col items-center gap-2">
                <CountdownRing remaining={account.remaining} period={account.period} />
                <div className="flex gap-1">
                  <button
                    onClick={() => copy(account.id, account.code)}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                      copiedId === account.id ? 'bg-green-500/20 text-green-400' : 'bg-secondary text-muted-foreground hover:text-primary'
                    }`}
                  >
                    {copiedId === account.id ? <Check size={13} strokeWidth={2.5} /> : <Copy size={13} strokeWidth={2} />}
                  </button>
                  <button
                    onClick={() => toggleStar(account.id)}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                      account.favorite ? 'bg-amber-500/20 text-amber-400' : 'bg-secondary text-muted-foreground'
                    }`}
                  >
                    <Star size={13} className={account.favorite ? 'fill-amber-400' : ''} strokeWidth={2} />
                  </button>
                  <button
                    onClick={() => del(account.id, account.name)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-secondary text-muted-foreground hover:text-red-500 transition-colors"
                  >
                    <Trash2 size={13} strokeWidth={2} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add modal */}
      {showAdd && (
        <div className="fixed inset-0 z-[200] flex items-end bg-black/50 backdrop-blur-sm" onClick={() => { setShowAdd(false); setShowManual(false); }}>
          <div className="w-full animate-[slideUp_0.3s_ease-out] rounded-t-[28px] bg-card p-6 shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-bold">{showManual ? 'Enter key manually' : 'Add account'}</h3>
              <button onClick={() => { setShowAdd(false); setShowManual(false); }} className="rounded-xl bg-secondary p-2 text-muted-foreground">
                <X size={18} />
              </button>
            </div>

            {!showManual ? (
              <div className="space-y-3 pb-4">
                <button
                  onClick={() => { setShowAdd(false); setShowScanner(true); }}
                  className="flex w-full items-center gap-4 rounded-2xl border border-border bg-secondary p-4 text-left transition-all active:scale-[0.99]"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <QrCode size={22} />
                  </div>
                  <div>
                    <div className="font-semibold">Scan QR code</div>
                    <div className="text-xs text-muted-foreground">Fast and automatic</div>
                  </div>
                </button>
                <button
                  onClick={() => setShowManual(true)}
                  className="flex w-full items-center gap-4 rounded-2xl border border-border bg-secondary p-4 text-left transition-all active:scale-[0.99]"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-500/10 text-green-600">
                    <Plus size={22} />
                  </div>
                  <div>
                    <div className="font-semibold">Enter manually</div>
                    <div className="text-xs text-muted-foreground">Type the secret key</div>
                  </div>
                </button>
              </div>
            ) : (
              <form onSubmit={addManual} className="space-y-4 pb-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-muted-foreground">Account name *</label>
                    <input type="text" value={newName} onChange={e => setNewName(e.target.value)} placeholder="Google" className="w-full rounded-xl border border-border bg-secondary px-3 py-2.5 text-sm outline-none focus:border-primary" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-muted-foreground">Service</label>
                    <input type="text" value={newIssuer} onChange={e => setNewIssuer(e.target.value)} placeholder="Gmail" className="w-full rounded-xl border border-border bg-secondary px-3 py-2.5 text-sm outline-none focus:border-primary" />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground">Secret key *</label>
                  <input type="text" value={newSecret} onChange={e => setNewSecret(e.target.value)} placeholder="JBSWY3DPEHPK3PXP" className="w-full rounded-xl border border-border bg-secondary px-3 py-2.5 font-mono text-sm outline-none focus:border-primary" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground">Category</label>
                  <select value={newCategory} onChange={e => setNewCategory(e.target.value)} className="w-full rounded-xl border border-border bg-secondary px-3 py-2.5 text-sm outline-none focus:border-primary">
                    <option>Personal</option><option>Work</option><option>Finance</option>
                  </select>
                </div>
                {addError && <p className="text-xs text-red-500">{addError}</p>}
                <div className="flex gap-3">
                  <button type="button" onClick={() => setShowManual(false)} className="flex-1 rounded-xl border border-border bg-secondary py-2.5 text-sm font-semibold">Back</button>
                  <button type="submit" disabled={adding} className="flex-1 rounded-xl bg-primary py-2.5 text-sm font-semibold text-white disabled:opacity-60">
                    {adding ? 'Adding...' : 'Add account'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {showScanner && <QRScanner onScan={handleScan} onClose={() => setShowScanner(false)} />}
      <BottomNav />
    </div>
  );
}
