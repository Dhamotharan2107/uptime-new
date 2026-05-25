import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Eye, EyeOff, Lock, RefreshCw, Search, Sparkles, X } from 'lucide-react';
import BottomNav from '../components/BottomNav';

type VaultItem = {
  id: number;
  name?: string;
  username?: string;
  password?: string;
  api_key?: string;
  category?: string;
  notes?: string;
  url?: string;
  favorite?: boolean;
};

export default function Vault() {
  const [filter, setFilter] = useState('all');
  const [showGenerator, setShowGenerator] = useState(false);
  const [visiblePasswords, setVisiblePasswords] = useState<Set<number>>(new Set());
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [passwordLength, setPasswordLength] = useState(16);
  const [useSymbols, setUseSymbols] = useState(true);
  const [useNumbers, setUseNumbers] = useState(true);
  const [useUppercase, setUseUppercase] = useState(true);
  const [generatedPassword, setGeneratedPassword] = useState('Kp9#mX2@nQ5$vB8!');
  const [searchQuery, setSearchQuery] = useState('');
  const [items, setItems] = useState<VaultItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        setLoading(true);
        const response = await fetch('/api/vault');
        if (!response.ok) throw new Error('Unable to load vault');
        const data = await response.json();
        if (!alive) return;
        setItems(Array.isArray(data) ? data : []);
      } catch (err) {
        if (!alive) return;
        setError(err instanceof Error ? err.message : 'Unable to load vault');
      } finally {
        if (alive) setLoading(false);
      }
    };
    load();
    return () => {
      alive = false;
    };
  }, []);

  const counts = useMemo(() => {
    const secure = items.filter((item) => (item.password || item.api_key || '').length >= 12).length;
    const review = items.filter((item) => (item.password || '').length > 0 && (item.password || '').length < 12).length;
    const favorites = items.filter((item) => item.favorite).length;
    return { secure, review, favorites };
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const text = `${item.name || ''} ${item.username || ''} ${item.url || ''} ${item.notes || ''}`.toLowerCase();
      const category = (item.category || 'general').toLowerCase();
      const matchesSearch = !searchQuery || text.includes(searchQuery.toLowerCase());
      const matchesFilter = filter === 'all' || category === filter.toLowerCase();
      return matchesSearch && matchesFilter;
    });
  }, [items, filter, searchQuery]);

  const togglePassword = (id: number) => {
    const newVisible = new Set(visiblePasswords);
    if (newVisible.has(id)) newVisible.delete(id);
    else newVisible.add(id);
    setVisiblePasswords(newVisible);
  };

  const copyPassword = async (value?: string, id?: number) => {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    if (typeof id === 'number') {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    }
  };

  const generateNewPassword = () => {
    const lower = 'abcdefghijklmnopqrstuvwxyz';
    const upper = useUppercase ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : '';
    const nums = useNumbers ? '0123456789' : '';
    const symbols = useSymbols ? '!@#$%^&*' : '';
    const allChars = lower + upper + nums + symbols;
    let result = '';
    for (let i = 0; i < passwordLength; i++) {
      result += allChars.charAt(Math.floor(Math.random() * allChars.length));
    }
    setGeneratedPassword(result);
  };

  const categories = ['all', 'general', 'personal', 'work', 'finance'];

  return (
    <div className="min-h-screen bg-background pb-[calc(9rem+env(safe-area-inset-bottom))] text-foreground">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-20 top-12 h-72 w-72 rounded-full bg-fuchsia-500/10 blur-3xl" />
        <div className="absolute right-[-6rem] top-32 h-80 w-80 rounded-full bg-cyan-400/10 blur-3xl" />
      </div>

      <div className="relative z-10 space-y-6 p-4 sm:p-6">
        <section className="overflow-hidden rounded-[28px] border border-white/10 bg-gradient-to-br from-card/90 via-card/80 to-white/5 p-5 shadow-[0_18px_50px_rgba(0,0,0,0.22)] backdrop-blur-md">
          <div className="flex items-start justify-between gap-4">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-foreground/70">
                <Sparkles size={14} className="text-cyan-300" />
                Encrypted password vault
              </div>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Vault</h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
                Your secrets are loaded from the backend, decrypted only for you, and wrapped in a cleaner layout with stronger visual hierarchy.
              </p>
            </div>
            <button
              onClick={() => window.location.reload()}
              className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-primary text-primary-foreground shadow-[0_0_24px_rgba(139,92,246,0.28)] transition-transform active:scale-95"
            >
              <RefreshCw size={18} />
            </button>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-[18px] border border-white/10 bg-white/5 p-4">
              <div className="text-xs uppercase tracking-[0.22em] text-muted">Loaded</div>
              <div className="mt-2 text-2xl font-semibold">{items.length}</div>
              <div className="mt-1 text-sm text-muted">Secrets in the backend</div>
            </div>
            <div className="rounded-[18px] border border-white/10 bg-white/5 p-4">
              <div className="text-xs uppercase tracking-[0.22em] text-muted">Strong</div>
              <div className="mt-2 text-2xl font-semibold text-success">{counts.secure}</div>
              <div className="mt-1 text-sm text-muted">Passwords at 12+ chars</div>
            </div>
            <div className="rounded-[18px] border border-white/10 bg-white/5 p-4">
              <div className="text-xs uppercase tracking-[0.22em] text-muted">Review</div>
              <div className="mt-2 text-2xl font-semibold text-warning">{counts.review}</div>
              <div className="mt-1 text-sm text-muted">Short or weak passwords</div>
            </div>
          </div>
        </section>

        <div className="relative">
          <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search vault entries..."
            className="w-full rounded-[14px] border-none bg-card-surface2 py-3 pl-12 pr-4 text-foreground outline-none"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-2">
          {categories.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                filter === f ? 'bg-primary text-primary-foreground' : 'bg-card-surface2 text-muted'
              }`}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>

        {loading && <div className="rounded-[18px] border border-white/10 bg-card/75 p-6 text-muted">Loading vault...</div>}
        {error && !loading && <div className="rounded-[18px] border border-destructive/30 bg-destructive/10 p-6 text-destructive">{error}</div>}

        {!loading && !error && (
          <div className="space-y-3">
            {filteredItems.map((item, index) => {
              const secret = item.password || item.api_key || '';
              const visible = visiblePasswords.has(item.id);
              const category = (item.category || 'general').toLowerCase();
              const secure = secret.length >= 12;
              return (
                <article
                  key={item.id}
                  className="animate-[slideUp_0.45s_ease-out] rounded-[22px] border border-white/10 bg-card p-4 shadow-[0_14px_36px_rgba(0,0,0,0.18)]"
                  style={{ animationDelay: `${index * 0.05}s` }}
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-card-surface2 text-xl">
                      <Lock size={18} className="text-primary" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="truncate font-medium">{item.name || 'Secret entry'}</div>
                          <div className="truncate text-sm text-muted">{item.username || item.url || 'No username'}</div>
                        </div>
                        <span className="rounded-full bg-primary/15 px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
                          {category}
                        </span>
                      </div>

                      <div className="mt-3 rounded-[18px] border border-white/10 bg-white/5 p-3">
                        <div className="flex items-center gap-2">
                          <code className="min-w-0 flex-1 truncate font-mono text-sm text-foreground">
                            {visible ? secret || 'No secret stored' : '••••••••••••••'}
                          </code>
                          <button
                            onClick={() => togglePassword(item.id)}
                            className="rounded-lg bg-card-surface2 p-2"
                          >
                            {visible ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                          <button
                            onClick={() => copyPassword(secret, item.id)}
                            className="rounded-lg bg-card-surface2 p-2"
                          >
                            {copiedId === item.id ? <Check size={16} className="text-success" /> : <Copy size={16} />}
                          </button>
                        </div>
                        <div className="mt-3 flex items-center justify-between text-xs text-muted">
                          <span>{item.notes || 'Synced from backend'}</span>
                          <span className={secure ? 'text-success' : 'text-warning'}>{secure ? 'Strong' : 'Review'}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
            {filteredItems.length === 0 && (
              <div className="rounded-[18px] border border-white/10 bg-card/75 p-6 text-center text-muted">
                No vault entries match the current filter.
              </div>
            )}
          </div>
        )}

        <button
          onClick={() => setShowGenerator(true)}
          className="w-full rounded-[16px] bg-primary py-3 font-medium text-primary-foreground shadow-[0_0_24px_rgba(139,92,246,0.2)] transition-transform active:scale-[0.99]"
        >
          Generate Password
        </button>
      </div>

      {showGenerator && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/60" onClick={() => setShowGenerator(false)}>
          <div
            className="w-full space-y-5 rounded-t-[28px] border border-white/10 bg-card p-6 shadow-[0_-30px_80px_rgba(0,0,0,0.45)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs uppercase tracking-[0.18em] text-muted">Password generator</div>
                <h3 className="mt-1 text-xl font-medium">Create a strong password</h3>
              </div>
              <button onClick={() => setShowGenerator(false)} className="rounded-lg bg-card-surface2 p-2">
                <X size={18} />
              </button>
            </div>

            <div className="rounded-[18px] border border-white/10 bg-white/5 p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-foreground">Generated password</span>
                <button onClick={() => copyPassword(generatedPassword)} className="rounded-full bg-card-surface2 px-3 py-1 text-xs font-medium">
                  Copy
                </button>
              </div>
              <div className="mt-3 break-all font-mono text-lg text-foreground">{generatedPassword}</div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm text-foreground">Length: {passwordLength}</span>
                <span className="text-xs uppercase tracking-[0.2em] text-muted">Live</span>
              </div>
              <input
                type="range"
                min="8"
                max="32"
                value={passwordLength}
                onChange={(e) => {
                  setPasswordLength(Number(e.target.value));
                  generateNewPassword();
                }}
                className="h-2 w-full cursor-pointer appearance-none rounded-full bg-card-surface2"
              />
            </div>

            <div className="grid gap-3">
              {[
                { label: 'Symbols', state: useSymbols, setState: setUseSymbols },
                { label: 'Numbers', state: useNumbers, setState: setUseNumbers },
                { label: 'Uppercase', state: useUppercase, setState: setUseUppercase },
              ].map((toggle) => (
                <button
                  key={toggle.label}
                  onClick={() => {
                    toggle.setState(!toggle.state);
                    window.setTimeout(generateNewPassword, 0);
                  }}
                  className={`flex items-center justify-between rounded-[16px] border p-4 text-left transition-colors ${
                    toggle.state ? 'border-primary/30 bg-primary/10 text-foreground' : 'border-white/10 bg-white/5 text-muted'
                  }`}
                >
                  <span>{toggle.label}</span>
                  <span className={`h-5 w-10 rounded-full transition-colors ${toggle.state ? 'bg-primary' : 'bg-card-surface2'}`} />
                </button>
              ))}
            </div>

            <div className="flex gap-3">
              <button onClick={() => setShowGenerator(false)} className="flex-1 rounded-[14px] bg-card-surface2 py-3 font-medium">
                Close
              </button>
              <button onClick={generateNewPassword} className="flex-1 rounded-[14px] bg-primary py-3 font-medium text-primary-foreground">
                Regenerate
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
