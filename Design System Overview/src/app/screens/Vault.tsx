import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Copy, Database, Eye, EyeOff, Key, KeyRound, Lock, Plus, RefreshCw, Search, Send, Share2, ShieldAlert, Star, Trash2, X } from 'lucide-react';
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

type VaultType = 'password' | 'api_key' | 'token' | 'database' | 'secret';

const TYPES: { id: VaultType; label: string; icon: React.ElementType; color: string; bg: string }[] = [
  { id: 'password', label: 'Password', icon: Lock, color: 'text-purple-500', bg: 'bg-purple-50' },
  { id: 'api_key', label: 'API Key', icon: Key, color: 'text-blue-500', bg: 'bg-blue-50' },
  { id: 'token', label: 'Token', icon: KeyRound, color: 'text-cyan-500', bg: 'bg-cyan-50' },
  { id: 'database', label: 'Database', icon: Database, color: 'text-green-500', bg: 'bg-green-50' },
  { id: 'secret', label: 'Secret', icon: ShieldAlert, color: 'text-orange-500', bg: 'bg-orange-50' },
];

function getType(category?: string): VaultType {
  const valid: VaultType[] = ['password', 'api_key', 'token', 'database', 'secret'];
  return valid.includes(category as VaultType) ? (category as VaultType) : 'password';
}

const EMPTY_FORM = { name: '', username: '', password: '', api_key: '', url: '', notes: '', category: 'password' as VaultType, favorite: false };

function TypeIcon({ type, size = 18 }: { type: VaultType; size?: number }) {
  const t = TYPES.find(x => x.id === type) || TYPES[0];
  const Icon = t.icon;
  return <Icon size={size} className={t.color} />;
}

function fieldLabels(type: VaultType) {
  switch (type) {
    case 'api_key': return { secret: 'API Key', url: 'Base URL', user: 'Description' };
    case 'token': return { secret: 'Token', url: 'Endpoint', user: 'Description' };
    case 'database': return { secret: 'Password', url: 'Host / Connection string', user: 'DB Username' };
    case 'secret': return { secret: 'Secret value', url: 'Source / URL', user: 'Identifier' };
    default: return { secret: 'Password', url: 'Website URL', user: 'Username / Email' };
  }
}

function secretValue(item: VaultItem): string {
  const type = getType(item.category);
  if (type === 'api_key' || type === 'token') return item.api_key || item.password || '';
  return item.password || item.api_key || '';
}

export default function Vault() {
  const [items, setItems] = useState<VaultItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | VaultType>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState<VaultItem | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showSecret, setShowSecret] = useState(false);
  const [showDetailSecret, setShowDetailSecret] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [showGen, setShowGen] = useState(false);
  const [genPw, setGenPw] = useState('');
  const [genLen, setGenLen] = useState(16);
  const [genSymbols, setGenSymbols] = useState(true);
  const [showShare, setShowShare] = useState(false);
  const [shareTab, setShareTab] = useState<'text' | 'user'>('text');
  const [userSearch, setUserSearch] = useState('');
  const [userResults, setUserResults] = useState<{ id: number; username: string }[]>([]);
  const [shareTarget, setShareTarget] = useState('');
  const [shareSending, setShareSending] = useState(false);
  const [shareMsg, setShareMsg] = useState('');

  const load = async (spin = true) => {
    if (spin) setLoading(true);
    try {
      const r = await fetch('/api/vault');
      if (r.ok) setItems(await r.json());
    } catch {}
    if (spin) setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const copy = async (text: string, field: string) => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const openAdd = (type?: VaultType) => {
    setEditItem(null);
    setForm({ ...EMPTY_FORM, category: type || 'password' });
    setShowSecret(false); setSaveError('');
    setShowModal(true);
  };

  const openEdit = (item: VaultItem) => {
    const type = getType(item.category);
    setEditItem(item);
    setForm({
      name: item.name || '',
      username: item.username || '',
      password: item.password || '',
      api_key: item.api_key || '',
      url: item.url || '',
      notes: item.notes || '',
      category: type,
      favorite: !!item.favorite,
    });
    setShowSecret(false); setSaveError('');
    setShowModal(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { setSaveError('Name is required'); return; }
    setSaveError(''); setSaving(true);
    try {
      const type = form.category;
      const payload = {
        name: form.name.trim(),
        username: form.username,
        password: (type === 'api_key' || type === 'token') ? '' : form.password,
        api_key: (type === 'api_key' || type === 'token') ? form.api_key : (type === 'database' ? form.api_key : ''),
        url: form.url,
        notes: form.notes,
        category: form.category,
        favorite: form.favorite,
      };
      const url = editItem ? `/api/vault/${editItem.id}` : '/api/vault';
      const r = await fetch(url, { method: editItem ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      if (!r.ok) { const b = await r.json().catch(() => ({})); throw new Error(b.detail || 'Failed to save'); }
      setShowModal(false);
      load(false);
    } catch (err) { setSaveError(err instanceof Error ? err.message : 'Failed'); }
    finally { setSaving(false); }
  };

  const del = async (id: number, name?: string) => {
    if (!confirm(`Delete "${name || 'this entry'}"?`)) return;
    await fetch(`/api/vault/${id}`, { method: 'DELETE' });
    if (selectedId === id) setSelectedId(null);
    load(false);
  };

  const genPassword = async () => {
    try {
      const r = await fetch('/api/password/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ length: genLen, symbols: genSymbols }),
      });
      if (r.ok) { const d = await r.json(); setGenPw(d.password || ''); }
    } catch {}
  };

  useEffect(() => { if (showGen) genPassword(); }, [showGen]);

  const buildShareText = (item: VaultItem) => {
    const type = getType(item.category);
    const lbl = fieldLabels(type);
    const secret = secretValue(item);
    const lines = [`🔐 *${item.name || 'Vault Entry'}*`];
    if (item.username) lines.push(`👤 ${lbl.user}: ${item.username}`);
    if (secret) lines.push(`🔑 ${lbl.secret}: ${secret}`);
    if (item.url) lines.push(`🌐 ${lbl.url}: ${item.url}`);
    if (item.notes) lines.push(`📝 Notes: ${item.notes}`);
    return lines.join('\n');
  };

  const searchUsers = async (q: string) => {
    setUserSearch(q);
    if (q.length < 2) { setUserResults([]); return; }
    try {
      const r = await fetch(`/api/users/search?q=${encodeURIComponent(q)}`);
      if (r.ok) setUserResults(await r.json());
    } catch {}
  };

  const sendToUser = async (item: VaultItem) => {
    if (!shareTarget) return;
    setShareSending(true); setShareMsg('');
    try {
      const r = await fetch(`/api/vault/${item.id}/share-to-user`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: shareTarget }),
      });
      const d = await r.json();
      if (d.ok) { setShareMsg(`✓ Sent to @${shareTarget}`); setShareTarget(''); setUserSearch(''); setUserResults([]); }
      else setShareMsg(`✗ ${d.error}`);
    } catch { setShareMsg('✗ Failed to send'); }
    finally { setShareSending(false); }
  };

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return items.filter(item => {
      const type = getType(item.category);
      const matchType = filter === 'all' || type === filter;
      const matchSearch = !q || `${item.name} ${item.username} ${item.url} ${item.notes}`.toLowerCase().includes(q);
      return matchType && matchSearch;
    });
  }, [items, filter, search]);

  const selected = selectedId != null ? items.find(x => x.id === selectedId) : null;
  const labels = form.category ? fieldLabels(form.category) : fieldLabels('password');
  const selectedLabels = selected ? fieldLabels(getType(selected.category)) : fieldLabels('password');

  return (
    <div className="min-h-screen bg-background pb-32 md:pb-8 md:ml-64 text-foreground">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-md border-b border-border px-4 pt-12 pb-4">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Vault</h1>
            <p className="text-xs text-muted-foreground">{items.length} entries</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => load()} className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-muted-foreground">
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
            <button onClick={() => openAdd()} className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-white shadow-md">
              <Plus size={18} />
            </button>
          </div>
        </div>
        <div className="relative mb-3">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search vault..." className="w-full rounded-2xl border border-border bg-card py-2.5 pl-9 pr-4 text-sm outline-none focus:border-primary" />
        </div>
        {/* Type filter */}
        <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-1">
          <button onClick={() => setFilter('all')} className={`flex-shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${filter === 'all' ? 'bg-primary text-white' : 'bg-secondary text-muted-foreground'}`}>All</button>
          {TYPES.map(t => (
            <button key={t.id} onClick={() => setFilter(t.id)} className={`flex-shrink-0 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${filter === t.id ? 'bg-primary text-white' : 'bg-secondary text-muted-foreground'}`}>
              <t.icon size={11} /> {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Desktop: 2-col | Mobile: single col */}
      <div className="px-4 pt-3 md:grid md:grid-cols-[1fr_360px] md:gap-4 md:items-start">

        {/* ── Left: Items list ── */}
        <div className="space-y-3 md:order-1">

        {/* Items list */}
        {loading && <div className="py-12 text-center text-sm text-muted-foreground">Loading...</div>}

        {!loading && filtered.map(item => {
          const type = getType(item.category);
          const typeInfo = TYPES.find(t => t.id === type) || TYPES[0];
          const isSelected = item.id === selectedId;

          return (
            <button
              key={item.id}
              onClick={() => { setSelectedId(isSelected ? null : item.id); setShowDetailSecret(false); }}
              className={`w-full flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-all active:scale-[0.99] hover:scale-[1.01] ${
                isSelected ? 'border-primary/40 bg-primary/5' : 'border-border bg-card'
              }`}
            >
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${typeInfo.bg}`}>
                <typeInfo.icon size={18} className={typeInfo.color} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-foreground truncate">{item.name || 'Unnamed'}</span>
                  {item.favorite && <Star size={12} className="fill-amber-400 text-amber-400 flex-shrink-0" />}
                </div>
                <div className="text-xs text-muted-foreground truncate">{item.username || item.url || typeInfo.label}</div>
              </div>
              <ChevronDown size={16} className={`text-muted-foreground flex-shrink-0 transition-transform ${isSelected ? 'rotate-180' : ''}`} />
            </button>
          );
        })}

        {!loading && filtered.length === 0 && (
          <div className="py-16 text-center">
            <div className="text-5xl mb-3">🔐</div>
            <p className="font-semibold">{items.length === 0 ? 'Your vault is empty' : 'No matches'}</p>
            <p className="text-sm text-muted-foreground mt-1 mb-6">{items.length === 0 ? 'Store passwords, API keys, tokens and more' : 'Try a different search or filter'}</p>
            {items.length === 0 && (
              <button onClick={() => openAdd()} className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-md">
                <Plus size={16} /> Add entry
              </button>
            )}
          </div>
        )}

        <button
          onClick={() => setShowGen(true)}
          className="w-full flex items-center justify-center gap-2 rounded-2xl bg-secondary border border-border py-3 text-sm font-semibold text-foreground"
        >
          <RefreshCw size={15} /> Generate password
        </button>
        </div>

        {/* ── Right: Detail panel (sticky on desktop, inline on mobile) ── */}
        <div className="md:order-2 md:sticky md:top-4">

        {/* Mobile detail panel (shown inline above list on mobile) */}
        {selected && (
          <div className="rounded-2xl border-2 border-primary/30 bg-card shadow-[0_4px_24px_rgba(139,92,246,0.12)] overflow-hidden mb-3 md:mb-0 animate-[fadeIn_0.25s_ease-out]">
            <div className="flex items-center justify-between px-4 pt-4 pb-2">
              <div className="flex items-center gap-3">
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${TYPES.find(t => t.id === getType(selected.category))?.bg || 'bg-secondary'}`}>
                  <TypeIcon type={getType(selected.category)} size={18} />
                </div>
                <div>
                  <div className="font-bold text-foreground">{selected.name}</div>
                  <div className="text-xs text-muted-foreground capitalize">{getType(selected.category)}</div>
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => openEdit(selected)} className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <RefreshCw size={14} />
                </button>
                <button onClick={() => { setShowShare(true); setShareTab('text'); setShareMsg(''); setShareTarget(''); setUserSearch(''); setUserResults([]); }} className="flex h-8 w-8 items-center justify-center rounded-lg bg-green-50 text-green-600">
                  <Share2 size={14} />
                </button>
                <button onClick={() => del(selected.id, selected.name)} className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-500">
                  <Trash2 size={14} />
                </button>
                <button onClick={() => { setSelectedId(null); setShowDetailSecret(false); }} className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
                  <X size={14} />
                </button>
              </div>
            </div>
            <div className="px-4 pb-4 space-y-2">
              {selected.username && (
                <div className="flex items-center justify-between rounded-xl bg-secondary px-3 py-2.5">
                  <div>
                    <div className="text-[10px] font-semibold text-muted-foreground uppercase">{selectedLabels.user}</div>
                    <div className="text-sm font-medium text-foreground">{selected.username}</div>
                  </div>
                  <button onClick={() => copy(selected.username || '', 'user')} className={`p-1.5 rounded-lg transition-colors ${copiedField === 'user' ? 'text-green-500' : 'text-muted-foreground'}`}>
                    {copiedField === 'user' ? <Check size={14} /> : <Copy size={14} />}
                  </button>
                </div>
              )}
              {secretValue(selected) && (
                <div className="flex items-center justify-between rounded-xl bg-secondary px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-semibold text-muted-foreground uppercase">{selectedLabels.secret}</div>
                    <div className="font-mono text-sm font-medium text-foreground truncate">{showDetailSecret ? secretValue(selected) : '••••••••••••'}</div>
                  </div>
                  <div className="flex gap-1 ml-2">
                    <button onClick={() => setShowDetailSecret(v => !v)} className="p-1.5 rounded-lg text-muted-foreground">
                      {showDetailSecret ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                    <button onClick={() => copy(secretValue(selected), 'secret')} className={`p-1.5 rounded-lg transition-colors ${copiedField === 'secret' ? 'text-green-500' : 'text-muted-foreground'}`}>
                      {copiedField === 'secret' ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                  </div>
                </div>
              )}
              {selected.url && (
                <div className="flex items-center justify-between rounded-xl bg-secondary px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-semibold text-muted-foreground uppercase">{selectedLabels.url}</div>
                    <div className="text-sm text-foreground truncate">{selected.url}</div>
                  </div>
                  <button onClick={() => copy(selected.url || '', 'url')} className={`p-1.5 rounded-lg ml-2 transition-colors ${copiedField === 'url' ? 'text-green-500' : 'text-muted-foreground'}`}>
                    {copiedField === 'url' ? <Check size={14} /> : <Copy size={14} />}
                  </button>
                </div>
              )}
              {selected.notes && (
                <div className="rounded-xl bg-secondary px-3 py-2.5">
                  <div className="text-[10px] font-semibold text-muted-foreground uppercase mb-1">Notes</div>
                  <div className="text-sm text-foreground">{selected.notes}</div>
                </div>
              )}
            </div>
          </div>
        )}

          {/* Desktop empty state for detail panel */}
          {!selected && (
            <div className="hidden md:flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border bg-card/50 py-16 text-center">
              <Lock size={32} className="text-muted-foreground/40 mb-3" />
              <p className="text-sm font-medium text-muted-foreground">Select an entry</p>
              <p className="text-xs text-muted-foreground/60 mt-1">to view details here</p>
            </div>
          )}
        </div>

      </div>

      {/* Add/Edit modal */}
      {showModal && (
        <div className="fixed inset-0 z-[200] flex items-end bg-black/50 backdrop-blur-sm" onClick={() => setShowModal(false)}>
          <div className="w-full max-h-[90vh] overflow-y-auto animate-[slideUp_0.3s_ease-out] rounded-t-[28px] bg-card p-6 shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-bold">{editItem ? 'Edit entry' : 'New entry'}</h3>
              <button onClick={() => setShowModal(false)} className="rounded-xl bg-secondary p-2 text-muted-foreground"><X size={18} /></button>
            </div>

            {/* Type selector */}
            <div className="mb-4 flex gap-2 overflow-x-auto scrollbar-hide pb-1">
              {TYPES.map(t => (
                <button key={t.id} onClick={() => setForm(f => ({ ...f, category: t.id }))} className={`flex-shrink-0 flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold border transition-colors ${form.category === t.id ? 'bg-primary text-white border-primary' : `${t.bg} ${t.color} border-current/20`}`}>
                  <t.icon size={12} /> {t.label}
                </button>
              ))}
            </div>

            <form onSubmit={save} className="space-y-3 pb-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">Name *</label>
                <input type="text" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. My Google Account" className="w-full rounded-xl border border-border bg-secondary px-3 py-2.5 text-sm outline-none focus:border-primary" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">{labels.user}</label>
                <input type="text" value={form.username} onChange={e => setForm(f => ({ ...f, username: e.target.value }))} placeholder={form.category === 'database' ? 'postgres' : 'user@email.com'} className="w-full rounded-xl border border-border bg-secondary px-3 py-2.5 text-sm outline-none focus:border-primary" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">{labels.secret}</label>
                <div className="relative">
                  <input
                    type={showSecret ? 'text' : 'password'}
                    value={form.category === 'api_key' || form.category === 'token' ? form.api_key : form.password}
                    onChange={e => {
                      if (form.category === 'api_key' || form.category === 'token') setForm(f => ({ ...f, api_key: e.target.value }));
                      else setForm(f => ({ ...f, password: e.target.value }));
                    }}
                    placeholder={form.category === 'api_key' ? 'sk-...' : form.category === 'token' ? 'Bearer token...' : 'Password...'}
                    className="w-full rounded-xl border border-border bg-secondary px-3 py-2.5 pr-10 font-mono text-sm outline-none focus:border-primary"
                  />
                  <button type="button" onClick={() => setShowSecret(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                    {showSecret ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>
              {form.category === 'database' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground">Database name</label>
                  <input type="text" value={form.api_key} onChange={e => setForm(f => ({ ...f, api_key: e.target.value }))} placeholder="mydb" className="w-full rounded-xl border border-border bg-secondary px-3 py-2.5 text-sm outline-none focus:border-primary" />
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">{labels.url}</label>
                <input type="text" value={form.url} onChange={e => setForm(f => ({ ...f, url: e.target.value }))} placeholder={form.category === 'database' ? 'localhost:5432' : 'https://...'} className="w-full rounded-xl border border-border bg-secondary px-3 py-2.5 text-sm outline-none focus:border-primary" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">Notes</label>
                <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} placeholder="Any additional info..." className="w-full resize-none rounded-xl border border-border bg-secondary px-3 py-2.5 text-sm outline-none focus:border-primary" />
              </div>
              {saveError && <p className="text-xs text-red-500">{saveError}</p>}
              <div className="flex gap-3 pt-1">
                <button type="button" onClick={() => setShowModal(false)} className="flex-1 rounded-xl border border-border bg-secondary py-2.5 text-sm font-semibold">Cancel</button>
                <button type="submit" disabled={saving} className="flex-1 rounded-xl bg-primary py-2.5 text-sm font-semibold text-white disabled:opacity-60">
                  {saving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Password generator */}
      {showGen && (
        <div className="fixed inset-0 z-[200] flex items-end bg-black/50 backdrop-blur-sm" onClick={() => setShowGen(false)}>
          <div className="w-full animate-[slideUp_0.3s_ease-out] rounded-t-[28px] bg-card p-6 shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold">Password generator</h3>
              <button onClick={() => setShowGen(false)} className="rounded-xl bg-secondary p-2 text-muted-foreground"><X size={18} /></button>
            </div>
            <div className="rounded-2xl bg-secondary border border-border p-4 font-mono text-base font-semibold text-foreground break-all min-h-[52px] mb-4">
              {genPw || <span className="text-muted-foreground">Press generate...</span>}
            </div>
            <div className="space-y-3 mb-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">Length: {genLen}</span>
              </div>
              <input type="range" min="8" max="64" value={genLen} onChange={e => setGenLen(+e.target.value)} className="w-full accent-primary" />
              <div className="flex items-center justify-between">
                <span className="text-sm">Include symbols</span>
                <button onClick={() => setGenSymbols(v => !v)} className={`relative h-6 w-11 rounded-full border-2 border-transparent transition-colors ${genSymbols ? 'bg-primary' : 'bg-secondary border-border'}`}>
                  <div className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${genSymbols ? 'translate-x-5' : 'translate-x-0.5'}`} />
                </button>
              </div>
            </div>
            <div className="flex gap-3">
              <button onClick={() => copy(genPw, 'gen')} disabled={!genPw} className="flex-1 flex items-center justify-center gap-2 rounded-xl border border-border bg-secondary py-2.5 text-sm font-semibold disabled:opacity-40">
                {copiedField === 'gen' ? <><Check size={15} /> Copied</> : <><Copy size={15} /> Copy</>}
              </button>
              <button onClick={genPassword} className="flex-1 rounded-xl bg-primary py-2.5 text-sm font-semibold text-white">Generate</button>
            </div>
          </div>
        </div>
      )}

      {/* Share modal */}
      {showShare && selected && (
        <div className="fixed inset-0 z-[200] flex items-end bg-black/50 backdrop-blur-sm" onClick={() => setShowShare(false)}>
          <div className="w-full animate-[slideUp_0.3s_ease-out] rounded-t-[28px] bg-card p-6 shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold">Share</h3>
                <p className="text-xs text-muted-foreground truncate max-w-[220px]">{selected.name}</p>
              </div>
              <button onClick={() => setShowShare(false)} className="rounded-xl bg-secondary p-2 text-muted-foreground"><X size={18} /></button>
            </div>

            {/* Tabs */}
            <div className="flex rounded-xl bg-secondary p-1 mb-4">
              <button onClick={() => setShareTab('text')} className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-colors ${shareTab === 'text' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'}`}>
                Copy & Share
              </button>
              <button onClick={() => setShareTab('user')} className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-colors ${shareTab === 'user' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'}`}>
                Send to User
              </button>
            </div>

            {shareTab === 'text' && (
              <div className="space-y-3 pb-2">
                {/* Preview */}
                <div className="rounded-2xl bg-secondary border border-border p-4 font-mono text-xs text-foreground whitespace-pre-wrap leading-relaxed">
                  {buildShareText(selected)}
                </div>
                {/* Actions */}
                <button
                  onClick={async () => { await navigator.clipboard.writeText(buildShareText(selected)); setCopiedField('share'); setTimeout(() => setCopiedField(null), 2000); }}
                  className={`w-full flex items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold border transition-colors ${copiedField === 'share' ? 'bg-green-50 border-green-200 text-green-600' : 'bg-secondary border-border text-foreground'}`}
                >
                  {copiedField === 'share' ? <><Check size={16} /> Copied!</> : <><Copy size={16} /> Copy all as text</>}
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(buildShareText(selected))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full flex items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold bg-[#25D366] text-white"
                >
                  <Send size={16} /> Share via WhatsApp
                </a>
              </div>
            )}

            {shareTab === 'user' && (
              <div className="space-y-3 pb-2">
                <div className="relative">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={userSearch}
                    onChange={e => searchUsers(e.target.value)}
                    placeholder="Search by username..."
                    className="w-full rounded-2xl border border-border bg-secondary py-2.5 pl-9 pr-4 text-sm outline-none focus:border-primary"
                  />
                </div>

                {/* User results */}
                {userResults.length > 0 && (
                  <div className="rounded-2xl border border-border bg-card overflow-hidden">
                    {userResults.map(u => (
                      <button
                        key={u.id}
                        onClick={() => { setShareTarget(u.username); setUserSearch(u.username); setUserResults([]); }}
                        className={`w-full flex items-center gap-3 px-4 py-3 text-left text-sm border-b border-border last:border-0 transition-colors ${shareTarget === u.username ? 'bg-primary/10 text-primary font-semibold' : 'hover:bg-secondary'}`}
                      >
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">
                          {u.username[0].toUpperCase()}
                        </div>
                        @{u.username}
                        {shareTarget === u.username && <Check size={14} className="ml-auto" />}
                      </button>
                    ))}
                  </div>
                )}

                {shareTarget && (
                  <div className="flex items-center gap-2 rounded-xl bg-primary/10 px-3 py-2 text-sm text-primary font-semibold">
                    <Check size={14} /> Sending to @{shareTarget}
                  </div>
                )}

                {shareMsg && (
                  <div className={`rounded-xl px-3 py-2 text-sm font-semibold ${shareMsg.startsWith('✓') ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-500'}`}>
                    {shareMsg}
                  </div>
                )}

                <button
                  onClick={() => sendToUser(selected)}
                  disabled={!shareTarget || shareSending}
                  className="w-full flex items-center justify-center gap-2 rounded-2xl bg-primary py-3 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {shareSending ? 'Sending...' : <><Send size={16} /> Send to @{shareTarget || 'user'}</>}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
