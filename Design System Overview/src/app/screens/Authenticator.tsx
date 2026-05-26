import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Plus, QrCode, RefreshCw, Search, ShieldCheck, Sparkles, Star, Trash2, X } from 'lucide-react';
import BottomNav from '../components/BottomNav';
import QRScanner from '../components/QRScanner';

type AuthAccount = {
  id: number;
  name?: string;
  issuer?: string;
  secret?: string;
  otp_uri?: string;
  category?: string;
  favorite?: boolean;
  current_code?: string;
  remaining?: number;
  period?: number;
};

export default function Authenticator() {
  const [filter, setFilter] = useState('all');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showManualForm, setShowManualForm] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [accounts, setAccounts] = useState<AuthAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [newName, setNewName] = useState('');
  const [newIssuer, setNewIssuer] = useState('');
  const [newSecret, setNewSecret] = useState('');
  const [newCategory, setNewCategory] = useState('Personal');
  const [addError, setAddError] = useState('');
  const [adding, setAdding] = useState(false);

  const loadAccounts = async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      const response = await fetch('/api/authenticator');
      if (!response.ok) throw new Error('Unable to load authenticator');
      const data = await response.json();
      setAccounts(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load authenticator');
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadAccounts();
    const refresh = window.setInterval(() => loadAccounts(false), 8000);
    return () => window.clearInterval(refresh);
  }, []);

  const visibleAccounts = useMemo(() => {
    return accounts.map((account, index) => {
      const code = account.current_code || '--- ---';
      const period = Number(account.period || 30);
      const remaining = Number(account.remaining || period);
      return {
        ...account,
        code,
        remaining,
        progress: Math.max(0, (remaining / period) * 100),
        accent: index % 3 === 0 ? 'from-pink-100 to-purple-100' : index % 3 === 1 ? 'from-blue-100 to-cyan-100' : 'from-green-100 to-emerald-100',
      };
    });
  }, [accounts]);

  const filteredAccounts = useMemo(() => {
    return visibleAccounts.filter((account) => {
      const text = `${account.name || ''} ${account.issuer || ''} ${account.category || ''}`.toLowerCase();
      const matchesSearch = !searchQuery || text.includes(searchQuery.toLowerCase());
      const matchesFilter = filter === 'all' || (account.category || 'all').toLowerCase() === filter.toLowerCase();
      return matchesSearch && matchesFilter;
    });
  }, [filter, searchQuery, visibleAccounts]);

  const pinnedAccounts = filteredAccounts.filter((a) => a.favorite);
  const otherAccounts = filteredAccounts.filter((a) => !a.favorite);
  const timeLeft = accounts.length
    ? Math.min(...accounts.map((a) => Number(a.remaining || a.period || 30)))
    : 30;
  const ringColor = timeLeft < 5 ? 'var(--destructive)' : 'var(--primary)';

  const copyCode = async (id: number, code?: string) => {
    if (!code) return;
    await navigator.clipboard.writeText(code.replace(/\s/g, ''));
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const toggleFavorite = async (id: number) => {
    await fetch(`/api/authenticator/${id}/toggle-favorite`, { method: 'POST' });
    loadAccounts(false);
  };

  const deleteAccount = async (id: number, name?: string) => {
    if (!window.confirm(`Delete "${name || 'this account'}"? This cannot be undone.`)) return;
    await fetch(`/api/authenticator/${id}`, { method: 'DELETE' });
    loadAccounts(false);
  };

  const handleQRScan = async (data: string) => {
    setShowScanner(false);
    try {
      const match = data.match(/^otpauth:\/\/totp\/([^?]+)\?(.*)$/);
      if (!match) throw new Error('Not a valid otpauth URI');
      const label = decodeURIComponent(match[1]);
      const params = new URLSearchParams(match[2]);
      const secret = params.get('secret') || '';
      const issuer = params.get('issuer') || '';
      const name = label.includes(':') ? label.split(':')[1].trim() : label;
      const res = await fetch('/api/authenticator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, issuer, secret, category: 'Personal' }),
      });
      if (!res.ok) throw new Error('Failed to add account');
      loadAccounts(false);
    } catch {
      alert('Could not parse QR code. Try manual entry instead.');
    }
  };

  const addManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSecret.trim()) { setAddError('Secret key is required'); return; }
    if (!newName.trim()) { setAddError('Account name is required'); return; }
    setAddError('');
    setAdding(true);
    try {
      const res = await fetch('/api/authenticator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName.trim(), issuer: newIssuer.trim(), secret: newSecret.trim(), category: newCategory }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || 'Failed to add account');
      }
      setNewName(''); setNewIssuer(''); setNewSecret(''); setNewCategory('Personal');
      setShowAddMenu(false); setShowManualForm(false);
      loadAccounts(false);
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Failed to add account');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-[calc(10rem+env(safe-area-inset-bottom))] text-foreground">
      {/* Playful background stickers */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute left-[-2rem] top-1/4 h-32 w-32 rounded-[32px] bg-purple-300/20 rotate-45 blur-xl animate-pulse" />
        <div className="absolute right-10 bottom-1/3 h-24 w-24 rounded-full bg-yellow-200/30 blur-lg" />
      </div>

      <div className="relative z-10 space-y-6 p-6">
        {/* Header section with super style */}
        <section className="rounded-[40px] border-4 border-primary/20 bg-card p-6 shadow-[0_12px_0_rgba(0,0,0,0.05)] transition-all hover:translate-y-1">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-pink-100 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-pink-600">
                <ShieldCheck size={12} className="text-pink-500 animate-bounce" />
                Super Secure
              </div>
              <h1 className="mt-2 text-3xl font-black text-foreground">Authenticator</h1>
              <p className="text-sm font-bold text-muted-foreground">Your magic codes hub! ✨</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => loadAccounts()}
                className="flex h-12 w-12 items-center justify-center rounded-2xl bg-secondary border-4 border-black/5 shadow-[0_4px_0_rgba(0,0,0,0.05)] active:translate-y-1 active:shadow-none"
              >
                <RefreshCw size={20} className={`text-primary ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                onClick={() => { setShowAddMenu(true); setShowManualForm(false); }}
                className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground border-4 border-black/5 shadow-[0_4px_0_#be185d] active:translate-y-1 active:shadow-none"
              >
                <Plus size={24} strokeWidth={3} />
              </button>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-3">
            {[
              { label: 'Accounts', value: accounts.length, color: 'text-primary' },
              { label: 'Pinned', value: pinnedAccounts.length, color: 'text-warning' },
              { label: 'Sync', value: `${timeLeft}s`, color: timeLeft < 5 ? 'text-destructive' : 'text-success' }
            ].map((stat) => (
              <div key={stat.label} className="rounded-2xl border-4 border-black/5 bg-black/5 p-3 text-center">
                <div className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{stat.label}</div>
                <div className={`mt-1 text-xl font-black ${stat.color}`}>{stat.value}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Search with cartoon border */}
        <div className="relative group">
          <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" strokeWidth={3} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Find an account..."
            className="w-full rounded-2xl border-4 border-black/5 bg-card py-4 pl-14 pr-4 text-sm font-bold text-foreground outline-none focus:border-primary/30 transition-all shadow-sm"
          />
        </div>

        {/* Category filters */}
        <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
          {['All', 'Work', 'Personal', 'Finance'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f.toLowerCase())}
              className={`whitespace-nowrap rounded-2xl px-6 py-2 text-sm font-black transition-all active:scale-95 ${
                filter === f.toLowerCase() 
                  ? 'bg-primary text-primary-foreground shadow-[0_4px_0_#be185d]' 
                  : 'bg-card border-4 border-black/5 text-muted-foreground'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        {loading && <div className="rounded-3xl border-4 border-black/5 bg-card p-12 text-center font-bold text-muted-foreground animate-pulse">✨ Summoning your codes... ✨</div>}
        {error && !loading && <div className="rounded-3xl border-4 border-destructive/20 bg-destructive/10 p-6 font-bold text-destructive text-center">{error}</div>}

        {!loading && !error && (
          <div className="space-y-8">
            {pinnedAccounts.length > 0 && (
              <section className="space-y-4">
                <h3 className="px-2 text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Pinned Superstars ⭐</h3>
                <div className="grid grid-cols-1 gap-4">
                  {pinnedAccounts.map((account, index) => (
                    <div
                      key={account.id}
                      className="group animate-[slideUp_0.45s_ease-out] rounded-[32px] border-4 border-warning/30 bg-card p-5 shadow-[0_12px_0_rgba(251,191,36,0.1)] transition-all hover:translate-y-1 hover:shadow-none"
                      style={{ animationDelay: `${index * 0.05}s` }}
                    >
                      <div className="flex flex-col gap-6">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-4">
                            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary text-2xl font-black shadow-inner">
                              {account.name?.[0]?.toUpperCase() || '🔐'}
                            </div>
                            <div>
                              <div className="text-lg font-black text-foreground leading-tight">{account.name}</div>
                              <div className="text-xs font-bold text-muted-foreground">{account.issuer}</div>
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <button
                              onClick={() => toggleFavorite(account.id)}
                              className="flex h-10 w-10 items-center justify-center rounded-xl bg-warning/20 text-warning transition-transform active:scale-90"
                            >
                              <Star size={18} className="fill-warning" strokeWidth={3} />
                            </button>
                            <button
                              onClick={() => deleteAccount(account.id, account.name)}
                              className="flex h-10 w-10 items-center justify-center rounded-xl bg-destructive/20 text-destructive transition-transform active:scale-90"
                            >
                              <Trash2 size={18} strokeWidth={3} />
                            </button>
                          </div>
                        </div>

                        <div className={`rounded-3xl border-4 border-black/5 bg-gradient-to-br ${account.accent} p-6 text-center`}>
                          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground mb-2">Your Magic Code</p>
                          <div className="font-mono text-4xl font-black tracking-[0.2em] text-foreground drop-shadow-sm">{account.code}</div>
                          <div className="mt-6 h-4 w-full rounded-full border-4 border-black/5 bg-black/5 p-1">
                            <div
                              className="h-full rounded-full bg-primary transition-all duration-700"
                              style={{ width: `${account.progress}%`, backgroundColor: ringColor }}
                            />
                          </div>
                        </div>

                        <button
                          onClick={() => copyCode(account.id, account.code)}
                          className={`w-full rounded-2xl border-4 border-black/10 py-4 font-black transition-all active:translate-y-1 active:shadow-none ${
                            copiedId === account.id 
                              ? 'bg-success text-white shadow-none translate-y-1' 
                              : 'bg-primary text-white shadow-[0_6px_0_#be185d]'
                          }`}
                        >
                          {copiedId === account.id ? (
                            <span className="flex items-center justify-center gap-2">
                              <Check size={20} strokeWidth={3} /> Copied!
                            </span>
                          ) : (
                            <span className="flex items-center justify-center gap-2">
                              <Copy size={20} strokeWidth={3} /> Copy Code
                            </span>
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {otherAccounts.length > 0 && (
              <section className="space-y-4">
                <h3 className="px-2 text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">All Codes ({otherAccounts.length})</h3>
                <div className="space-y-4">
                  {otherAccounts.map((account, index) => (
                    <div
                      key={account.id}
                      className="animate-[slideUp_0.45s_ease-out] rounded-[32px] border-4 border-black/5 bg-card p-5 shadow-[0_12px_0_rgba(0,0,0,0.05)] transition-all hover:translate-y-1 hover:shadow-none"
                      style={{ animationDelay: `${index * 0.05}s` }}
                    >
                      <div className="flex items-start gap-4">
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-secondary text-2xl font-black shadow-inner">
                          {account.name?.[0]?.toUpperCase() || '🔐'}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-lg font-black text-foreground leading-tight">{account.name}</span>
                            <span className="rounded-lg border-2 border-primary/20 bg-primary/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-primary">
                              {account.category || 'auth'}
                            </span>
                          </div>
                          <div className="text-xs font-bold text-muted-foreground">{account.issuer}</div>
                          
                          <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl border-4 border-black/5 bg-black/5 p-4">
                            <div className="font-mono text-2xl font-black tracking-widest text-foreground">{account.code}</div>
                            <div className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white border-2 border-black/5 font-black text-xs">
                              {account.remaining}
                              <svg className="absolute inset-0 h-full w-full -rotate-90">
                                <circle
                                  cx="20" cy="20" r="18"
                                  fill="none" stroke="currentColor" strokeWidth="4"
                                  className="text-primary/10"
                                />
                                <circle
                                  cx="20" cy="20" r="18"
                                  fill="none" stroke="currentColor" strokeWidth="4"
                                  strokeDasharray="113.1"
                                  strokeDashoffset={113.1 * (1 - account.progress / 100)}
                                  className="text-primary transition-all duration-700"
                                />
                              </svg>
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-col gap-2">
                          <button
                            onClick={() => copyCode(account.id, account.code)}
                            className={`flex h-12 w-12 items-center justify-center rounded-2xl border-4 transition-all active:scale-90 ${
                              copiedId === account.id ? 'bg-success text-white border-success/30' : 'bg-card border-black/5 text-primary'
                            }`}
                          >
                            {copiedId === account.id ? <Check size={20} strokeWidth={3} /> : <Copy size={20} strokeWidth={3} />}
                          </button>
                          <button
                            onClick={() => toggleFavorite(account.id)}
                            className="flex h-12 w-12 items-center justify-center rounded-2xl border-4 border-black/5 bg-card text-warning transition-all active:scale-90"
                          >
                            <Star size={20} strokeWidth={3} />
                          </button>
                          <button
                            onClick={() => deleteAccount(account.id, account.name)}
                            className="flex h-12 w-12 items-center justify-center rounded-2xl border-4 border-black/5 bg-card text-destructive transition-all active:scale-90"
                          >
                            <Trash2 size={20} strokeWidth={3} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {!loading && accounts.length === 0 && (
              <div className="rounded-[40px] border-4 border-dashed border-black/10 bg-card/50 p-12 text-center">
                <div className="text-6xl mb-4 animate-bounce">🔑</div>
                <h2 className="text-xl font-black mb-1">No codes yet!</h2>
                <p className="text-sm font-bold text-muted-foreground mb-6">Add your first magic code to get started!</p>
                <button
                  onClick={() => setShowAddMenu(true)}
                  className="inline-flex items-center gap-2 rounded-2xl bg-primary px-8 py-3 text-sm font-black text-primary-foreground shadow-[0_8px_0_#be185d] active:translate-y-1 active:shadow-none"
                >
                  <Plus size={20} strokeWidth={3} /> Add Account
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Cartoon Add Menu / Modal */}
      {showAddMenu && (
        <div className="fixed inset-0 z-[200] flex items-end bg-black/60 p-4 sm:items-center sm:justify-center" onClick={() => { setShowAddMenu(false); setShowManualForm(false); }}>
          <div
            className="w-full animate-[slideUp_0.3s_ease-out] rounded-[40px] border-8 border-primary/10 bg-card p-8 shadow-[0_40px_100px_rgba(0,0,0,0.5)] sm:max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h3 className="text-2xl font-black">{showManualForm ? 'Manual Entry ✍️' : 'Add Account 🔑'}</h3>
                <p className="text-xs font-bold text-muted-foreground">Pick a way to add your new code!</p>
              </div>
              <button onClick={() => { setShowAddMenu(false); setShowManualForm(false); }} className="rounded-2xl bg-secondary p-3 text-muted-foreground">
                <X size={20} strokeWidth={3} />
              </button>
            </div>

            {!showManualForm ? (
              <div className="space-y-4">
                <button
                  onClick={() => { setShowAddMenu(false); setShowScanner(true); }}
                  className="group flex w-full items-center gap-4 rounded-3xl border-4 border-black/5 bg-secondary p-5 text-left transition-all hover:border-primary/20 active:translate-y-1"
                >
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/20 text-primary shadow-inner group-hover:rotate-12 transition-transform">
                    <QrCode size={24} strokeWidth={3} />
                  </div>
                  <div className="flex-1">
                    <div className="text-lg font-black text-foreground">Scan QR Code</div>
                    <div className="text-xs font-bold text-muted-foreground">Super fast way! 🚀</div>
                  </div>
                </button>
                <button
                  onClick={() => setShowManualForm(true)}
                  className="group flex w-full items-center gap-4 rounded-3xl border-4 border-black/5 bg-secondary p-5 text-left transition-all hover:border-success/20 active:translate-y-1"
                >
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-success/20 text-success shadow-inner group-hover:-rotate-12 transition-transform">
                    <Plus size={24} strokeWidth={3} />
                  </div>
                  <div className="flex-1">
                    <div className="text-lg font-black text-foreground">Manual Entry</div>
                    <div className="text-xs font-bold text-muted-foreground">Type it yourself! ✍️</div>
                  </div>
                </button>
              </div>
            ) : (
              <form onSubmit={addManual} className="space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="px-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Name *</label>
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="e.g. Google"
                      className="w-full rounded-2xl border-4 border-black/5 bg-secondary px-4 py-3 text-sm font-bold text-foreground outline-none focus:border-primary/50"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="px-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Service</label>
                    <input
                      type="text"
                      value={newIssuer}
                      onChange={(e) => setNewIssuer(e.target.value)}
                      placeholder="e.g. Gmail"
                      className="w-full rounded-2xl border-4 border-black/5 bg-secondary px-4 py-3 text-sm font-bold text-foreground outline-none focus:border-primary/50"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="px-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Secret Key *</label>
                  <input
                    type="text"
                    value={newSecret}
                    onChange={(e) => setNewSecret(e.target.value)}
                    placeholder="Enter Key..."
                    className="w-full rounded-2xl border-4 border-black/5 bg-secondary px-4 py-3 font-mono text-sm font-bold text-foreground outline-none focus:border-primary/50"
                  />
                </div>
                <div className="space-y-1">
                  <label className="px-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Category</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full rounded-2xl border-4 border-black/5 bg-secondary px-4 py-3 text-sm font-black text-foreground outline-none focus:border-primary/50 appearance-none"
                  >
                    <option value="Personal">Personal</option>
                    <option value="Work">Work</option>
                    <option value="Finance">Finance</option>
                  </select>
                </div>
                {addError && <p className="text-center text-xs font-black text-destructive">Oops! {addError}</p>}
                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowManualForm(false)}
                    className="flex-1 rounded-2xl border-4 border-black/5 bg-secondary py-3 text-sm font-black"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={adding}
                    className="flex-1 rounded-2xl bg-primary py-3 text-sm font-black text-primary-foreground shadow-[0_8px_0_#be185d] disabled:opacity-60 active:translate-y-1 active:shadow-none"
                  >
                    {adding ? 'Adding...' : 'Ready! ✨'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {showScanner && <QRScanner onScan={handleQRScan} onClose={() => setShowScanner(false)} />}

      <BottomNav />
    </div>
  );
}
