import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Plus, QrCode, RefreshCw, Search, Sparkles, Star, Trash2 } from 'lucide-react';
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
        accent: index % 3 === 0 ? 'from-fuchsia-500/18 to-violet-500/18' : index % 3 === 1 ? 'from-cyan-500/18 to-sky-500/18' : 'from-emerald-500/18 to-lime-500/18',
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

  const summaryCards = [
    { title: 'Accounts', value: visibleAccounts.length, detail: 'Live TOTP entries' },
    { title: 'Favorite', value: pinnedAccounts.length, detail: 'Pinned for fast access' },
    { title: 'Sync', value: `${timeLeft}s`, detail: 'Until next refresh' },
  ];

  return (
    <div className="min-h-screen bg-background pb-[calc(9rem+env(safe-area-inset-bottom))] text-foreground">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-24 top-10 h-72 w-72 rounded-full bg-fuchsia-500/10 blur-3xl" />
        <div className="absolute right-[-5rem] top-24 h-80 w-80 rounded-full bg-cyan-400/10 blur-3xl" />
      </div>

      <div className="relative z-10 space-y-6 p-4 sm:p-6">
        <section className="overflow-hidden rounded-[28px] border border-white/10 bg-gradient-to-br from-card/90 via-card/80 to-white/5 p-5 shadow-[0_18px_50px_rgba(0,0,0,0.22)] backdrop-blur-md">
          <div className="flex items-start justify-between gap-4">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-foreground/70">
                <Sparkles size={14} className="text-cyan-300" />
                Authy-style 2FA hub
              </div>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Authenticator</h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
                Live TOTP codes from your backend. They refresh automatically and copy instantly.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => loadAccounts()}
                className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-card-surface2 transition-transform active:scale-95"
              >
                <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
              </button>
              <button
                onClick={() => { setShowAddMenu(true); setShowManualForm(false); }}
                className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-primary shadow-[0_0_24px_rgba(139,92,246,0.28)] transition-transform active:scale-95"
              >
                <Plus size={20} className="text-primary-foreground" />
              </button>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
            {summaryCards.map((card, index) => (
              <div key={card.title} className="rounded-[14px] border border-white/10 bg-white/5 p-3 sm:p-4" style={{ animationDelay: `${index * 0.05}s` }}>
                <div className="text-[10px] uppercase tracking-[0.18em] text-muted sm:text-xs">{card.title}</div>
                <div className="mt-1 text-xl font-semibold sm:mt-2 sm:text-2xl">{card.value}</div>
                <div className="mt-0.5 text-[11px] text-muted sm:mt-1 sm:text-sm">{card.detail}</div>
              </div>
            ))}
          </div>
        </section>

        <div className="relative">
          <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search accounts..."
            className="w-full rounded-[14px] border-none bg-card-surface2 py-3 pl-12 pr-4 text-foreground outline-none"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-2">
          {['All', 'Work', 'Personal', 'Finance'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f.toLowerCase())}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                filter === f.toLowerCase() ? 'bg-primary text-primary-foreground' : 'bg-card-surface2 text-muted'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        {loading && <div className="rounded-[18px] border border-white/10 bg-card/75 p-6 text-muted">Loading authenticator...</div>}
        {error && !loading && <div className="rounded-[18px] border border-destructive/30 bg-destructive/10 p-6 text-destructive">{error}</div>}

        {!loading && !error && (
          <>
            {pinnedAccounts.length > 0 && (
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm uppercase tracking-[0.2em] text-muted">Pinned</h3>
                  <span className="rounded-full bg-white/5 px-3 py-1 text-xs uppercase tracking-[0.18em] text-muted">Fast access</span>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {pinnedAccounts.map((account, index) => (
                    <div
                      key={account.id}
                      className="animate-[slideUp_0.45s_ease-out] rounded-[22px] border border-white/10 bg-card p-4 shadow-[0_14px_36px_rgba(0,0,0,0.18)]"
                      style={{ animationDelay: `${index * 0.05}s` }}
                    >
                      <div className="flex flex-col gap-4">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-card-surface2 text-2xl">
                              {account.name?.[0]?.toUpperCase() || '🔐'}
                            </div>
                            <div>
                              <div className="font-medium">{account.name}</div>
                              <div className="text-sm text-muted">{account.issuer}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <span className="rounded-full bg-primary/15 px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
                              {account.category || 'auth'}
                            </span>
                            <button
                              onClick={() => toggleFavorite(account.id)}
                              className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-amber-400/15 transition-colors hover:bg-amber-400/25"
                              title="Unpin"
                            >
                              <Star size={15} className="fill-amber-400 text-amber-400" />
                            </button>
                            <button
                              onClick={() => deleteAccount(account.id, account.name)}
                              className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-destructive/10 transition-colors hover:bg-destructive/20"
                              title="Delete"
                            >
                              <Trash2 size={15} className="text-destructive" />
                            </button>
                          </div>
                        </div>

                        <div className={`rounded-[20px] bg-gradient-to-br ${account.accent} p-4`}>
                          <div className="flex items-center justify-between">
                            <div>
                              <div className="text-xs uppercase tracking-[0.22em] text-muted">Current code</div>
                              <div className="mt-2 font-mono text-4xl tracking-[0.25em]">{account.code}</div>
                            </div>
                            <div className="text-right">
                              <div className="text-xs uppercase tracking-[0.22em] text-muted">Expires in</div>
                              <div className="mt-2 text-2xl font-semibold text-foreground">{account.remaining}s</div>
                            </div>
                          </div>
                          <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-fuchsia-500 via-cyan-400 to-emerald-400 transition-all duration-700"
                              style={{ width: `${account.progress}%`, backgroundColor: ringColor }}
                            />
                          </div>
                        </div>

                        <button
                          onClick={() => copyCode(account.id, account.code)}
                          className={`w-full rounded-[14px] py-3 font-medium transition-colors ${
                            copiedId === account.id ? 'bg-success text-foreground' : 'bg-primary text-primary-foreground'
                          }`}
                        >
                          {copiedId === account.id ? (
                            <span className="flex items-center justify-center gap-2">
                              <Check size={16} /> Copied
                            </span>
                          ) : (
                            <span className="flex items-center justify-center gap-2">
                              <Copy size={16} /> Copy code
                            </span>
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {otherAccounts.length > 0 && (
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm uppercase tracking-[0.2em] text-muted">All Accounts</h3>
                  <span className="rounded-full bg-white/5 px-3 py-1 text-xs uppercase tracking-[0.18em] text-muted">
                    {otherAccounts.length} entries
                  </span>
                </div>
                <div className="space-y-3">
                  {otherAccounts.map((account, index) => (
                    <div
                      key={account.id}
                      className="animate-[slideUp_0.45s_ease-out] rounded-[22px] border border-white/10 bg-card p-4 shadow-[0_14px_36px_rgba(0,0,0,0.18)]"
                      style={{ animationDelay: `${index * 0.05}s` }}
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-card-surface2 text-2xl">
                          {account.name?.[0]?.toUpperCase() || '🔐'}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">{account.name}</span>
                            <span className="rounded-[8px] bg-primary/15 px-2 py-0.5 text-xs uppercase tracking-[0.18em] text-primary">
                              {account.category || 'auth'}
                            </span>
                          </div>
                          <div className="mt-1 text-sm text-muted">{account.issuer}</div>
                          <div className="mt-3 rounded-[18px] border border-white/10 bg-white/5 px-4 py-3">
                            <div className="flex items-center justify-between gap-4">
                              <div className="font-mono text-2xl tracking-[0.22em]">{account.code}</div>
                              <div className="text-right">
                                <div className="text-xs uppercase tracking-[0.18em] text-muted">Expires</div>
                                <div className="text-sm font-medium text-foreground">{account.remaining}s</div>
                              </div>
                            </div>
                            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-card-surface2">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-fuchsia-500 via-cyan-400 to-emerald-400 transition-all duration-700"
                                style={{ width: `${account.progress}%`, backgroundColor: ringColor }}
                              />
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-col gap-1">
                          <button
                            onClick={() => copyCode(account.id, account.code)}
                            className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-card-surface2 transition-colors hover:bg-primary/10"
                          >
                            {copiedId === account.id ? <Check size={18} className="text-success" /> : <Copy size={18} className="text-primary" />}
                          </button>
                          <button
                            onClick={() => toggleFavorite(account.id)}
                            className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-card-surface2 transition-colors hover:bg-amber-400/10"
                            title="Pin"
                          >
                            <Star size={16} className="text-amber-400" />
                          </button>
                          <button
                            onClick={() => deleteAccount(account.id, account.name)}
                            className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-card-surface2 transition-colors hover:bg-destructive/10"
                            title="Delete"
                          >
                            <Trash2 size={16} className="text-destructive" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!loading && accounts.length === 0 && (
              <div className="rounded-[24px] border border-white/10 bg-card/75 p-8 text-center">
                <div className="text-4xl mb-3">🔐</div>
                <h2 className="font-semibold text-lg mb-1">No accounts yet</h2>
                <p className="text-sm text-muted mb-4">Add your first 2FA account using the + button above.</p>
              </div>
            )}
          </>
        )}
      </div>

      {showAddMenu && (
        <div className="fixed inset-0 z-[100] flex items-end bg-black/60" onClick={() => { setShowAddMenu(false); setShowManualForm(false); }}>
          <div
            className="w-full rounded-t-[28px] border border-white/10 bg-card p-6 shadow-[0_-30px_80px_rgba(0,0,0,0.45)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-medium">{showManualForm ? 'Manual Entry' : 'Add Account'}</h3>
              <button
                onClick={() => { setShowAddMenu(false); setShowManualForm(false); }}
                className="rounded-lg bg-card-surface2 px-3 py-2 text-sm"
              >
                Close
              </button>
            </div>

            {!showManualForm ? (
              <div className="space-y-3">
                <button
                  onClick={() => { setShowAddMenu(false); setShowScanner(true); }}
                  className="flex w-full items-center gap-4 rounded-[16px] bg-card-surface2 p-4 text-left transition-colors hover:bg-primary/10"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-primary/20">
                    <QrCode size={20} className="text-primary" />
                  </div>
                  <div className="flex-1">
                    <div className="font-medium">Scan QR Code</div>
                    <div className="text-sm text-muted">Scan a QR code from your authenticator app</div>
                  </div>
                </button>
                <button
                  onClick={() => setShowManualForm(true)}
                  className="flex w-full items-center gap-4 rounded-[16px] bg-card-surface2 p-4 text-left transition-colors hover:bg-primary/10"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-success/20">
                    <Plus size={20} className="text-success" />
                  </div>
                  <div className="flex-1">
                    <div className="font-medium">Manual Entry</div>
                    <div className="text-sm text-muted">Enter the secret key manually</div>
                  </div>
                </button>
              </div>
            ) : (
              <form onSubmit={addManual} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs text-muted">Account name *</label>
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="e.g. john@gmail.com"
                      className="w-full rounded-[12px] border border-white/10 bg-card-surface2 px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary/50"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-muted">Issuer / Service</label>
                    <input
                      type="text"
                      value={newIssuer}
                      onChange={(e) => setNewIssuer(e.target.value)}
                      placeholder="e.g. Google"
                      className="w-full rounded-[12px] border border-white/10 bg-card-surface2 px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary/50"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted">Secret key *</label>
                  <input
                    type="text"
                    value={newSecret}
                    onChange={(e) => setNewSecret(e.target.value)}
                    placeholder="JBSWY3DPEHPK3PXP"
                    className="w-full rounded-[12px] border border-white/10 bg-card-surface2 px-3 py-2.5 font-mono text-sm text-foreground outline-none focus:border-primary/50"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted">Category</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full rounded-[12px] border border-white/10 bg-card-surface2 px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary/50"
                  >
                    <option value="Personal">Personal</option>
                    <option value="Work">Work</option>
                    <option value="Finance">Finance</option>
                  </select>
                </div>
                {addError && <p className="text-sm text-destructive">{addError}</p>}
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowManualForm(false)}
                    className="flex-1 rounded-[12px] border border-white/10 bg-card-surface2 py-2.5 text-sm font-medium"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={adding}
                    className="flex-1 rounded-[12px] bg-primary py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-60"
                  >
                    {adding ? 'Adding...' : 'Add Account'}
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
