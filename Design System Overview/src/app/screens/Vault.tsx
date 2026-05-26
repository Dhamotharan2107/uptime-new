import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Edit2, Eye, EyeOff, Lock, Plus, RefreshCw, Search, Sparkles, Star, Trash2, X } from 'lucide-react';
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

function passwordStrength(pw: string): { label: string; color: string; width: string } {
  if (!pw) return { label: '', color: '', width: '0%' };
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (pw.length >= 16) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  if (score <= 2) return { label: 'Weak', color: 'bg-destructive', width: '25%' };
  if (score <= 4) return { label: 'Fair', color: 'bg-warning', width: '55%' };
  if (score <= 5) return { label: 'Good', color: 'bg-primary', width: '75%' };
  return { label: 'Strong', color: 'bg-success', width: '100%' };
}

const EMPTY_FORM = { name: '', username: '', password: '', url: '', notes: '', category: 'general', favorite: false };

export default function Vault() {
  const [filter, setFilter] = useState('all');
  const [showGenerator, setShowGenerator] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState<VaultItem | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formPwVisible, setFormPwVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [visiblePasswords, setVisiblePasswords] = useState<Set<number>>(new Set());
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [passwordLength, setPasswordLength] = useState(16);
  const [useSymbols, setUseSymbols] = useState(true);
  const [useNumbers, setUseNumbers] = useState(true);
  const [useUppercase, setUseUppercase] = useState(true);
  const [generatedPassword, setGeneratedPassword] = useState('');
  const [genLoading, setGenLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [items, setItems] = useState<VaultItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadItems = async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      const response = await fetch('/api/vault');
      if (!response.ok) throw new Error('Unable to load vault');
      const data = await response.json();
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load vault');
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => { loadItems(); }, []);

  const counts = useMemo(() => {
    const secure = items.filter((item) => (item.password || item.api_key || '').length >= 12).length;
    const review = items.filter((item) => (item.password || '').length > 0 && (item.password || '').length < 12).length;
    return { secure, review, total: items.length };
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

  const openAdd = () => {
    setEditItem(null);
    setForm(EMPTY_FORM);
    setFormPwVisible(false);
    setSaveError('');
    setShowModal(true);
  };

  const openEdit = (item: VaultItem) => {
    setEditItem(item);
    setForm({
      name: item.name || '',
      username: item.username || '',
      password: item.password || item.api_key || '',
      url: item.url || '',
      notes: item.notes || '',
      category: item.category || 'general',
      favorite: item.favorite || false,
    });
    setFormPwVisible(false);
    setSaveError('');
    setShowModal(true);
  };

  const saveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { setSaveError('Name is required'); return; }
    setSaveError('');
    setSaving(true);
    try {
      const url = editItem ? `/api/vault/${editItem.id}` : '/api/vault';
      const method = editItem ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || 'Failed to save');
      }
      setShowModal(false);
      loadItems(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const deleteItem = async (id: number, name?: string) => {
    if (!window.confirm(`Delete "${name || 'this entry'}"? This cannot be undone.`)) return;
    await fetch(`/api/vault/${id}`, { method: 'DELETE' });
    loadItems(false);
  };

  const generateNewPassword = async () => {
    setGenLoading(true);
    try {
      const res = await fetch('/api/password/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ length: passwordLength, include_symbols: useSymbols, include_numbers: useNumbers, include_uppercase: useUppercase }),
      });
      if (res.ok) {
        const data = await res.json();
        setGeneratedPassword(data.password || data);
      }
    } finally {
      setGenLoading(false);
    }
  };

  const strength = passwordStrength(form.password);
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
                Your secrets are encrypted on the backend. Reveal and copy them securely.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => loadItems()}
                className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-card-surface2 transition-transform active:scale-95"
              >
                <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
              </button>
              <button
                onClick={openAdd}
                className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-primary shadow-[0_0_24px_rgba(139,92,246,0.28)] transition-transform active:scale-95"
              >
                <Plus size={20} className="text-primary-foreground" />
              </button>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
            <div className="rounded-[14px] border border-white/10 bg-white/5 p-3 sm:p-4">
              <div className="text-[10px] uppercase tracking-[0.18em] text-muted sm:text-xs">Total</div>
              <div className="mt-1 text-xl font-semibold sm:mt-2 sm:text-2xl">{counts.total}</div>
              <div className="mt-0.5 text-[11px] text-muted sm:mt-1 sm:text-sm">Entries</div>
            </div>
            <div className="rounded-[14px] border border-white/10 bg-white/5 p-3 sm:p-4">
              <div className="text-[10px] uppercase tracking-[0.18em] text-muted sm:text-xs">Strong</div>
              <div className="mt-1 text-xl font-semibold text-success sm:mt-2 sm:text-2xl">{counts.secure}</div>
              <div className="mt-0.5 text-[11px] text-muted sm:mt-1 sm:text-sm">12+ chars</div>
            </div>
            <div className="rounded-[14px] border border-white/10 bg-white/5 p-3 sm:p-4">
              <div className="text-[10px] uppercase tracking-[0.18em] text-muted sm:text-xs">Review</div>
              <div className="mt-1 text-xl font-semibold text-warning sm:mt-2 sm:text-2xl">{counts.review}</div>
              <div className="mt-0.5 text-[11px] text-muted sm:mt-1 sm:text-sm">Weak/short</div>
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
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-medium">{item.name || 'Secret entry'}</span>
                            {item.favorite && <Star size={13} className="fill-amber-400 text-amber-400 flex-shrink-0" />}
                          </div>
                          <div className="truncate text-sm text-muted">{item.username || item.url || 'No username'}</div>
                        </div>
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <span className="rounded-full bg-primary/15 px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
                            {category}
                          </span>
                          <button
                            onClick={() => openEdit(item)}
                            className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-white/5 transition-colors hover:bg-primary/10"
                            title="Edit"
                          >
                            <Edit2 size={14} className="text-muted" />
                          </button>
                          <button
                            onClick={() => deleteItem(item.id, item.name)}
                            className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-white/5 transition-colors hover:bg-destructive/10"
                            title="Delete"
                          >
                            <Trash2 size={14} className="text-destructive" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 rounded-[18px] border border-white/10 bg-white/5 p-3">
                        <div className="flex items-center gap-2">
                          <code className="min-w-0 flex-1 truncate font-mono text-sm text-foreground">
                            {visible ? secret || 'No secret stored' : '••••••••••••••'}
                          </code>
                          <button onClick={() => togglePassword(item.id)} className="rounded-lg bg-card-surface2 p-2">
                            {visible ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                          <button onClick={() => copyPassword(secret, item.id)} className="rounded-lg bg-card-surface2 p-2">
                            {copiedId === item.id ? <Check size={16} className="text-success" /> : <Copy size={16} />}
                          </button>
                        </div>
                        <div className="mt-3 flex items-center justify-between text-xs text-muted">
                          <span className="truncate">{item.notes || item.url || 'No notes'}</span>
                          <span className={`ml-2 flex-shrink-0 ${secure ? 'text-success' : 'text-warning'}`}>{secure ? 'Strong' : 'Review'}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
            {filteredItems.length === 0 && !loading && (
              <div className="rounded-[24px] border border-white/10 bg-card/75 p-8 text-center">
                <Lock size={36} className="text-muted mx-auto mb-3" />
                <h2 className="font-semibold text-lg mb-1">No entries found</h2>
                <p className="text-sm text-muted mb-4">
                  {items.length === 0 ? 'Add your first entry using the + button above.' : 'No entries match the current filter.'}
                </p>
              </div>
            )}
          </div>
        )}

        <button
          onClick={() => { setShowGenerator(true); if (!generatedPassword) generateNewPassword(); }}
          className="w-full rounded-[16px] bg-primary py-3 font-medium text-primary-foreground shadow-[0_0_24px_rgba(139,92,246,0.2)] transition-transform active:scale-[0.99]"
        >
          Generate Password
        </button>
      </div>

      {/* Add / Edit modal */}
      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-end bg-black/60 sm:items-center sm:justify-center" onClick={() => setShowModal(false)}>
          <div
            className="w-full max-h-[90vh] overflow-y-auto rounded-t-[28px] border border-white/10 bg-card p-6 shadow-[0_-30px_80px_rgba(0,0,0,0.45)] sm:max-w-md sm:rounded-[28px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-medium">{editItem ? 'Edit Entry' : 'New Entry'}</h3>
              <button onClick={() => setShowModal(false)} className="rounded-lg bg-card-surface2 p-2">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={saveItem} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs text-muted">Name *</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. GitHub"
                  className="w-full rounded-[12px] border border-white/10 bg-card-surface2 px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary/50"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-muted">Username / Email</label>
                  <input
                    type="text"
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    placeholder="you@example.com"
                    className="w-full rounded-[12px] border border-white/10 bg-card-surface2 px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary/50"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted">URL</label>
                  <input
                    type="text"
                    value={form.url}
                    onChange={(e) => setForm({ ...form, url: e.target.value })}
                    placeholder="https://..."
                    className="w-full rounded-[12px] border border-white/10 bg-card-surface2 px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary/50"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted">Password</label>
                <div className="relative">
                  <input
                    type={formPwVisible ? 'text' : 'password'}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Enter password"
                    className="w-full rounded-[12px] border border-white/10 bg-card-surface2 px-3 py-2.5 pr-10 font-mono text-sm text-foreground outline-none focus:border-primary/50"
                  />
                  <button
                    type="button"
                    onClick={() => setFormPwVisible(!formPwVisible)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted"
                  >
                    {formPwVisible ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {form.password && (
                  <div className="mt-1.5">
                    <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                      <div className={`h-full rounded-full transition-all duration-300 ${strength.color}`} style={{ width: strength.width }} />
                    </div>
                    <p className={`mt-1 text-xs ${strength.color.replace('bg-', 'text-')}`}>{strength.label}</p>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-muted">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full rounded-[12px] border border-white/10 bg-card-surface2 px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary/50"
                  >
                    <option value="general">General</option>
                    <option value="personal">Personal</option>
                    <option value="work">Work</option>
                    <option value="finance">Finance</option>
                  </select>
                </div>
                <div className="flex items-end pb-0.5">
                  <label className="flex cursor-pointer items-center gap-2 rounded-[12px] border border-white/10 bg-card-surface2 px-3 py-2.5 text-sm">
                    <input
                      type="checkbox"
                      checked={form.favorite}
                      onChange={(e) => setForm({ ...form, favorite: e.target.checked })}
                      className="accent-amber-400"
                    />
                    <Star size={14} className="text-amber-400" />
                    Favorite
                  </label>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted">Notes</label>
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional notes..."
                  rows={2}
                  className="w-full resize-none rounded-[12px] border border-white/10 bg-card-surface2 px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary/50"
                />
              </div>
              {saveError && <p className="text-sm text-destructive">{saveError}</p>}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 rounded-[12px] border border-white/10 bg-card-surface2 py-2.5 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-[12px] bg-primary py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editItem ? 'Save Changes' : 'Add Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Password generator */}
      {showGenerator && (
        <div className="fixed inset-0 z-[100] flex items-end bg-black/60" onClick={() => setShowGenerator(false)}>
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
              <div className="mt-3 break-all font-mono text-lg text-foreground min-h-[1.75rem]">
                {genLoading ? <span className="text-muted text-sm">Generating...</span> : (generatedPassword || <span className="text-muted text-sm">Press Regenerate</span>)}
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm text-foreground">Length: {passwordLength}</span>
              </div>
              <input
                type="range"
                min="8"
                max="32"
                value={passwordLength}
                onChange={(e) => setPasswordLength(Number(e.target.value))}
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
                  onClick={() => toggle.setState(!toggle.state)}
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
              <button onClick={generateNewPassword} disabled={genLoading} className="flex-1 rounded-[14px] bg-primary py-3 font-medium text-primary-foreground disabled:opacity-60">
                {genLoading ? 'Generating...' : 'Regenerate'}
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
