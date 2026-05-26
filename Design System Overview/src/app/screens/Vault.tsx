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
    <div className="min-h-screen bg-background pb-[calc(10rem+env(safe-area-inset-bottom))] text-foreground">
      {/* Cartoon background blobs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute left-[-2rem] top-1/3 h-40 w-40 rounded-full bg-purple-300/20 blur-2xl" />
        <div className="absolute right-[-2rem] top-10 h-60 w-60 rounded-full bg-cyan-300/20 blur-3xl animate-pulse" />
      </div>

      <div className="relative z-10 space-y-6 p-6">
        {/* Header section with super style */}
        <section className="rounded-[40px] border-4 border-primary/20 bg-card p-6 shadow-[0_12px_0_rgba(0,0,0,0.05)] transition-all hover:translate-y-1">
          <div className="flex items-start justify-between gap-4">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-purple-100 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-purple-600">
                <Lock size={12} className="text-purple-500 animate-bounce" />
                Super Encrypted
              </div>
              <h1 className="mt-2 text-3xl font-black text-foreground">Vault</h1>
              <p className="mt-1 text-sm font-bold text-muted-foreground">Your secret treasure chest! 💎</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => loadItems()}
                className="flex h-12 w-12 items-center justify-center rounded-2xl bg-secondary border-4 border-black/5 shadow-[0_4px_0_rgba(0,0,0,0.05)] active:translate-y-1 active:shadow-none"
              >
                <RefreshCw size={20} className={`text-primary ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                onClick={openAdd}
                className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground border-4 border-black/5 shadow-[0_4px_0_#be185d] active:translate-y-1 active:shadow-none"
              >
                <Plus size={24} strokeWidth={3} />
              </button>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-3">
            {[
              { label: 'Total', value: counts.total, color: 'text-primary' },
              { label: 'Strong', value: counts.secure, color: 'text-success' },
              { label: 'Review', value: counts.review, color: counts.review > 0 ? 'text-warning' : 'text-muted-foreground' }
            ].map((stat) => (
              <div key={stat.label} className="rounded-2xl border-4 border-black/5 bg-black/5 p-3 text-center">
                <div className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{stat.label}</div>
                <div className={`mt-1 text-xl font-black ${stat.color}`}>{stat.value}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Search Bar */}
        <div className="relative group">
          <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" strokeWidth={3} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search your secrets..."
            className="w-full rounded-2xl border-4 border-black/5 bg-card py-4 pl-14 pr-4 text-sm font-bold text-foreground outline-none focus:border-primary/30 transition-all shadow-sm"
          />
        </div>

        {/* Categories */}
        <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
          {categories.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`whitespace-nowrap rounded-2xl px-6 py-2 text-sm font-black capitalize transition-all active:scale-95 ${
                filter === f 
                  ? 'bg-primary text-primary-foreground shadow-[0_4px_0_#be185d]' 
                  : 'bg-card border-4 border-black/5 text-muted-foreground'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        {loading && <div className="rounded-3xl border-4 border-black/5 bg-card p-12 text-center font-bold text-muted-foreground animate-pulse">✨ Opening the treasure chest... ✨</div>}
        {error && !loading && <div className="rounded-3xl border-4 border-destructive/20 bg-destructive/10 p-6 font-bold text-destructive text-center">{error}</div>}

        {!loading && !error && (
          <div className="space-y-6">
            {filteredItems.map((item, index) => {
              const secret = item.password || item.api_key || '';
              const visible = visiblePasswords.has(item.id);
              const secure = secret.length >= 12;
              return (
                <div
                  key={item.id}
                  className="animate-[slideUp_0.45s_ease-out] rounded-[32px] border-4 border-black/5 bg-card p-5 shadow-[0_12px_0_rgba(0,0,0,0.05)] transition-all hover:translate-y-1 hover:shadow-none"
                  style={{ animationDelay: `${index * 0.05}s` }}
                >
                  <div className="flex items-start gap-4">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-secondary text-2xl font-black shadow-inner">
                      <Lock size={24} className="text-primary" strokeWidth={3} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-lg font-black text-foreground">{item.name || 'Secret entry'}</span>
                            {item.favorite && <Star size={16} className="fill-warning text-warning animate-pulse" strokeWidth={3} />}
                          </div>
                          <div className="truncate text-xs font-bold text-muted-foreground">{item.username || item.url || 'No username'}</div>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <button
                            onClick={() => openEdit(item)}
                            className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary transition-transform active:scale-90"
                          >
                            <Edit2 size={16} strokeWidth={3} />
                          </button>
                          <button
                            onClick={() => deleteItem(item.id, item.name)}
                            className="flex h-10 w-10 items-center justify-center rounded-xl bg-destructive/10 text-destructive transition-transform active:scale-90"
                          >
                            <Trash2 size={16} strokeWidth={3} />
                          </button>
                        </div>
                      </div>

                      <div className="mt-4 space-y-3 rounded-2xl border-4 border-black/5 bg-black/5 p-4 transition-all">
                        <div className="flex items-center gap-3">
                          <code className="min-w-0 flex-1 truncate font-mono text-sm font-black text-foreground">
                            {visible ? secret || 'No secret stored' : '••••••••••••••'}
                          </code>
                          <div className="flex gap-2">
                            <button onClick={() => togglePassword(item.id)} className="rounded-xl bg-card border-2 border-black/5 p-2 text-muted-foreground hover:text-primary active:scale-90 transition-all">
                              {visible ? <EyeOff size={18} strokeWidth={3} /> : <Eye size={18} strokeWidth={3} />}
                            </button>
                            <button onClick={() => copyPassword(secret, item.id)} className="rounded-xl bg-card border-2 border-black/5 p-2 text-muted-foreground hover:text-success active:scale-90 transition-all">
                              {copiedId === item.id ? <Check size={18} className="text-success" strokeWidth={3} /> : <Copy size={18} strokeWidth={3} />}
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center justify-between border-t-2 border-black/5 pt-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                          <span className="truncate">{item.notes || 'No extra notes'}</span>
                          <span className={`ml-2 flex-shrink-0 ${secure ? 'text-success' : 'text-warning'}`}>✨ {secure ? 'Strong' : 'Review'}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            {filteredItems.length === 0 && !loading && (
              <div className="rounded-[40px] border-4 border-dashed border-black/10 bg-card/50 p-12 text-center">
                <div className="text-6xl mb-4 animate-bounce">🔐</div>
                <h2 className="text-xl font-black mb-1">Nothing here!</h2>
                <p className="text-sm font-bold text-muted-foreground mb-6">
                  {items.length === 0 ? 'Start your super vault by adding your first secret!' : 'No entries match your current search.'}
                </p>
                {items.length === 0 && (
                  <button
                    onClick={openAdd}
                    className="inline-flex items-center gap-2 rounded-2xl bg-primary px-8 py-3 text-sm font-black text-primary-foreground shadow-[0_8px_0_#be185d] active:translate-y-1 active:shadow-none"
                  >
                    <Plus size={20} strokeWidth={3} /> Add Secret
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <button
          onClick={() => { setShowGenerator(true); if (!generatedPassword) generateNewPassword(); }}
          className="w-full rounded-[24px] bg-primary py-4 text-sm font-black text-white shadow-[0_8px_0_#be185d] transition-all active:translate-y-1 active:shadow-none"
        >
          ✨ Generate Super Password ✨
        </button>
      </div>

      {/* Cartoon-style Modal */}
      {showModal && (
        <div className="fixed inset-0 z-[200] flex items-end bg-black/60 p-4 sm:items-center sm:justify-center" onClick={() => setShowModal(false)}>
          <div
            className="w-full max-h-[90vh] overflow-y-auto animate-[slideUp_0.3s_ease-out] rounded-[40px] border-8 border-primary/10 bg-card p-8 shadow-[0_40px_100px_rgba(0,0,0,0.5)] sm:max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h3 className="text-2xl font-black">{editItem ? 'Edit Secret ✍️' : 'New Secret 💎'}</h3>
                <p className="text-xs font-bold text-muted-foreground">Keep your super data safe!</p>
              </div>
              <button onClick={() => setShowModal(false)} className="rounded-2xl bg-secondary p-3 text-muted-foreground">
                <X size={20} strokeWidth={3} />
              </button>
            </div>
            <form onSubmit={saveItem} className="space-y-5">
              <div className="space-y-1">
                <label className="px-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Secret Name *</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. My Magic Account"
                  className="w-full rounded-2xl border-4 border-black/5 bg-secondary px-4 py-3 text-sm font-bold text-foreground outline-none focus:border-primary/50 transition-all"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="px-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Login/Email</label>
                  <input
                    type="text"
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    placeholder="you@magic.com"
                    className="w-full rounded-2xl border-4 border-black/5 bg-secondary px-4 py-3 text-sm font-bold text-foreground outline-none focus:border-primary/50 transition-all"
                  />
                </div>
                <div className="space-y-1">
                  <label className="px-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">URL</label>
                  <input
                    type="text"
                    value={form.url}
                    onChange={(e) => setForm({ ...form, url: e.target.value })}
                    placeholder="https://..."
                    className="w-full rounded-2xl border-4 border-black/5 bg-secondary px-4 py-3 text-sm font-bold text-foreground outline-none focus:border-primary/50 transition-all"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="px-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Password / Key</label>
                <div className="relative group">
                  <input
                    type={formPwVisible ? 'text' : 'password'}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Secret characters..."
                    className="w-full rounded-2xl border-4 border-black/5 bg-secondary px-4 py-3 font-mono text-sm font-bold text-foreground outline-none focus:border-primary/50 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setFormPwVisible(!formPwVisible)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors"
                  >
                    {formPwVisible ? <EyeOff size={18} strokeWidth={3} /> : <Eye size={18} strokeWidth={3} />}
                  </button>
                </div>
                {form.password && (
                  <div className="mt-2 px-1">
                    <div className="h-3 w-full rounded-full border-2 border-black/5 bg-black/5 p-0.5">
                      <div className={`h-full rounded-full transition-all duration-500 ${strength.color}`} style={{ width: strength.width }} />
                    </div>
                    <p className={`mt-1 text-[10px] font-black uppercase tracking-widest ${strength.color.replace('bg-', 'text-')}`}>✨ {strength.label} Power ✨</p>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="px-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full rounded-2xl border-4 border-black/5 bg-secondary px-4 py-3 text-sm font-black text-foreground outline-none focus:border-primary/50 appearance-none transition-all"
                  >
                    <option value="general">General</option>
                    <option value="personal">Personal</option>
                    <option value="work">Work</option>
                    <option value="finance">Finance</option>
                  </select>
                </div>
                <div className="flex items-end pb-0.5">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, favorite: !form.favorite })}
                    className={`flex w-full items-center justify-center gap-2 rounded-2xl border-4 py-3 text-sm font-black transition-all ${
                      form.favorite ? 'border-warning/30 bg-warning/10 text-warning shadow-inner' : 'border-black/5 bg-secondary text-muted-foreground'
                    }`}
                  >
                    <Star size={16} className={form.favorite ? 'fill-warning' : ''} strokeWidth={3} />
                    Super!
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <label className="px-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Magic Notes</label>
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Anything else to remember?"
                  rows={2}
                  className="w-full resize-none rounded-2xl border-4 border-black/5 bg-secondary px-4 py-3 text-sm font-bold text-foreground outline-none focus:border-primary/50 transition-all"
                />
              </div>
              {saveError && <p className="text-center text-xs font-black text-destructive">Oops! {saveError}</p>}
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 rounded-2xl border-4 border-black/5 bg-secondary py-3 text-sm font-black"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-2xl bg-primary py-3 text-sm font-black text-primary-foreground shadow-[0_8px_0_#be185d] disabled:opacity-60 active:translate-y-1 active:shadow-none transition-all"
                >
                  {saving ? 'Saving...' : 'Ready! ✨'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cartoon Password Generator */}
      {showGenerator && (
        <div className="fixed inset-0 z-[200] flex items-end bg-black/60 p-4 sm:items-center sm:justify-center" onClick={() => setShowGenerator(false)}>
          <div
            className="w-full max-w-md animate-[slideUp_0.3s_ease-out] space-y-6 rounded-[40px] border-8 border-primary/10 bg-card p-8 shadow-[0_40px_100px_rgba(0,0,0,0.5)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-primary">
                  <Sparkles size={12} strokeWidth={3} />
                  Magic Maker
                </div>
                <h3 className="mt-2 text-2xl font-black">Super Password!</h3>
              </div>
              <button onClick={() => setShowGenerator(false)} className="rounded-2xl bg-secondary p-3 text-muted-foreground hover:text-foreground transition-all">
                <X size={20} strokeWidth={3} />
              </button>
            </div>

            <div className="group relative rounded-[32px] border-4 border-black/5 bg-black/5 p-6 transition-all hover:bg-black/10">
              <div className="flex items-center justify-between mb-4">
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">The Magic String</span>
                <button 
                  onClick={() => copyPassword(generatedPassword)} 
                  disabled={!generatedPassword}
                  className="rounded-xl bg-white border-2 border-black/5 px-4 py-1.5 text-xs font-black text-primary shadow-sm active:translate-y-1 active:shadow-none transition-all"
                >
                  Copy ✨
                </button>
              </div>
              <div className="break-all font-mono text-xl font-black text-foreground min-h-[3rem] selection:bg-primary/20">
                {genLoading ? <div className="flex gap-1 items-center justify-center h-12"><div className="h-2 w-2 rounded-full bg-primary animate-bounce" /><div className="h-2 w-2 rounded-full bg-primary animate-bounce [animation-delay:0.2s]" /><div className="h-2 w-2 rounded-full bg-primary animate-bounce [animation-delay:0.4s]" /></div> : (generatedPassword || <span className="text-muted-foreground/30 italic">Press make below...</span>)}
              </div>
            </div>

            <div className="space-y-4 px-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-widest text-muted-foreground">Power Level: {passwordLength}</span>
              </div>
              <input
                type="range" min="8" max="32" value={passwordLength}
                onChange={(e) => setPasswordLength(Number(e.target.value))}
                className="h-4 w-full cursor-pointer appearance-none rounded-full bg-black/5 accent-primary transition-all"
              />
            </div>

            <div className="grid grid-cols-1 gap-3">
              {[
                { label: 'Symbols !@#', state: useSymbols, setState: setUseSymbols, color: 'text-purple-500' },
                { label: 'Numbers 123', state: useNumbers, setState: setUseNumbers, color: 'text-blue-500' },
                { label: 'Uppercase ABC', state: useUppercase, setState: setUseUppercase, color: 'text-pink-500' },
              ].map((toggle) => (
                <button
                  key={toggle.label}
                  onClick={() => toggle.setState(!toggle.state)}
                  className={`flex items-center justify-between rounded-2xl border-4 p-4 text-left transition-all active:scale-95 ${
                    toggle.state ? 'border-primary/20 bg-primary/5' : 'border-black/5 bg-secondary opacity-60'
                  }`}
                >
                  <span className={`text-sm font-black ${toggle.state ? 'text-foreground' : 'text-muted-foreground'}`}>{toggle.label}</span>
                  <div className={`relative h-6 w-11 rounded-full border-2 border-black/5 transition-colors ${toggle.state ? 'bg-primary' : 'bg-black/10'}`}>
                    <div className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${toggle.state ? 'translate-x-5' : 'translate-x-0.5'}`} />
                  </div>
                </button>
              ))}
            </div>

            <div className="flex gap-4">
              <button onClick={() => setShowGenerator(false)} className="flex-1 rounded-2xl border-4 border-black/5 bg-secondary py-4 text-sm font-black active:translate-y-1 active:shadow-none transition-all">
                Close
              </button>
              <button onClick={generateNewPassword} disabled={genLoading} className="flex-1 rounded-2xl bg-primary py-4 text-sm font-black text-primary-foreground shadow-[0_8px_0_#be185d] disabled:opacity-60 active:translate-y-1 active:shadow-none transition-all">
                {genLoading ? 'Magic...' : 'Make Magic! ✨'}
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
