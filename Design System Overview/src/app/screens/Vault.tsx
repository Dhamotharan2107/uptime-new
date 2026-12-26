import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Copy, Database, Download, Eye, EyeOff, Folder, Key, KeyRound, Lock, Plus, RefreshCw, Search, Send, Share2, ShieldAlert, Square, CheckSquare, Star, Trash2, X, Zap } from 'lucide-react';
import BottomNav from '../components/BottomNav';

type VaultItem = {
  id: number;
  name?: string;
  username?: string;
  password?: string;
  api_key?: string;
  api_token?: string;
  secret_key?: string;
  category?: string;
  folder?: string;
  notes?: string;
  url?: string;
  favorite?: boolean;
};

type VaultType = 'password' | 'api_key' | 'token' | 'database' | 'secret';

const TYPES: { id: VaultType; label: string; icon: React.ElementType; color: string; bg: string; gradient: string; ring: string }[] = [
  { id: 'password', label: 'Password',  icon: Lock,        color: 'text-violet-500', bg: 'bg-violet-50 dark:bg-violet-950/40', gradient: 'bg-gradient-to-br from-violet-500 to-purple-700', ring: 'ring-violet-400/40' },
  { id: 'api_key',  label: 'API Key',   icon: Key,         color: 'text-blue-500',   bg: 'bg-blue-50 dark:bg-blue-950/40',     gradient: 'bg-gradient-to-br from-blue-500 to-indigo-700',  ring: 'ring-blue-400/40' },
  { id: 'token',    label: 'Token',     icon: KeyRound,    color: 'text-cyan-500',   bg: 'bg-cyan-50 dark:bg-cyan-950/40',     gradient: 'bg-gradient-to-br from-cyan-400 to-teal-600',    ring: 'ring-cyan-400/40' },
  { id: 'database', label: 'Database',  icon: Database,    color: 'text-emerald-500',bg: 'bg-emerald-50 dark:bg-emerald-950/40',gradient:'bg-gradient-to-br from-emerald-500 to-green-700', ring: 'ring-emerald-400/40' },
  { id: 'secret',   label: 'Secret',    icon: ShieldAlert, color: 'text-orange-500', bg: 'bg-orange-50 dark:bg-orange-950/40', gradient: 'bg-gradient-to-br from-orange-500 to-red-600',   ring: 'ring-orange-400/40' },
];

function getType(category?: string): VaultType {
  const valid: VaultType[] = ['password', 'api_key', 'token', 'database', 'secret'];
  return valid.includes(category as VaultType) ? (category as VaultType) : 'password';
}

const EMPTY_FORM = { name: '', username: '', password: '', api_key: '', api_token: '', secret_key: '', url: '', notes: '', category: 'password' as VaultType, folder: '', favorite: false };

function getFavicon(url?: string) {
  if (!url) return null;
  try {
    const host = new URL(url.startsWith('http') ? url : `https://${url}`).hostname;
    return `https://www.google.com/s2/favicons?sz=32&domain=${host}`;
  } catch { return null; }
}

function SiteFaviconWhite({ url, type }: { url?: string; type: VaultType }) {
  const typeInfo = TYPES.find(t => t.id === type) || TYPES[0];
  const Icon = typeInfo.icon;
  const src = getFavicon(url);
  if (!src) return <Icon size={18} className="text-white" />;
  return (
    <div className="relative flex items-center justify-center w-5 h-5">
      <img
        src={src}
        alt=""
        className="w-5 h-5 rounded-sm object-contain"
        onError={e => {
          const el = e.currentTarget as HTMLImageElement;
          el.style.display = 'none';
          const parent = el.parentElement;
          if (parent) parent.innerHTML = `<span style="color:white;display:flex;align-items:center;justify-content:center;width:18px;height:18px"></span>`;
        }}
      />
    </div>
  );
}

function StrengthDot({ score }: { score: number }) {
  const color = score >= 80 ? '#22c55e' : score >= 60 ? '#3b82f6' : score >= 40 ? '#f59e0b' : '#ef4444';
  return (
    <span className="inline-flex items-center gap-1">
      <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
      <span className="text-[10px] font-semibold" style={{ color }}>{score >= 80 ? 'Strong' : score >= 60 ? 'Good' : score >= 40 ? 'Fair' : 'Weak'}</span>
    </span>
  );
}

function PasswordStrengthBar({ strength }: { strength: { score: number; label: string; color: string } | null }) {
  if (!strength) return null;
  return (
    <div className="mt-1.5 space-y-0.5">
      <div className="h-1.5 w-full rounded-full bg-secondary overflow-hidden">
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${strength.score}%`, backgroundColor: strength.color }} />
      </div>
      <div className="flex justify-between">
        <span className="text-[10px] font-semibold" style={{ color: strength.color }}>{strength.label}</span>
        <span className="text-[10px] text-muted-foreground">{strength.score}/100</span>
      </div>
    </div>
  );
}

function ColoredPassword({ pw }: { pw: string }) {
  return (
    <span className="font-mono text-base font-bold tracking-wider break-all select-all">
      {pw.split('').map((ch, i) => {
        const cls = /[0-9]/.test(ch) ? 'text-blue-400' : /[^a-zA-Z0-9]/.test(ch) ? 'text-amber-400' : 'text-foreground';
        return <span key={i} className={cls}>{ch}</span>;
      })}
    </span>
  );
}

function fieldLabels(type: VaultType) {
  switch (type) {
    case 'api_key':  return { secret: 'API Key',      url: 'Base URL',                 user: 'Description' };
    case 'token':    return { secret: 'Token',         url: 'Endpoint',                 user: 'Description' };
    case 'database': return { secret: 'Password',      url: 'Host / Connection string', user: 'DB Username' };
    case 'secret':   return { secret: 'Secret value',  url: 'Source / URL',             user: 'Identifier' };
    default:         return { secret: 'Password',      url: 'Website URL',              user: 'Username / Email' };
  }
}

function secretValue(item: VaultItem): string {
  const type = getType(item.category);
  if (type === 'api_key') return item.api_key || item.password || '';
  if (type === 'token') return item.api_token || item.api_key || item.password || '';
  if (type === 'secret') return item.secret_key || item.password || item.api_key || '';
  return item.password || item.api_key || '';
}

function folderName(item: VaultItem): string {
  return (item.folder || '').trim() || 'General';
}

function itemSecretFields(item: VaultItem) {
  return [
    { key: 'password', label: 'Password', value: item.password || '' },
    { key: 'api_key', label: 'API Key', value: item.api_key || '' },
    { key: 'api_token', label: 'API Token', value: item.api_token || '' },
    { key: 'secret_key', label: 'Secret Key', value: item.secret_key || '' },
  ].filter(f => f.value);
}

export default function Vault() {
  const [items, setItems] = useState<VaultItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | VaultType>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [openFolder, setOpenFolder] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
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
  const [detailStrength, setDetailStrength] = useState<{ score: number; label: string; color: string } | null>(null);
  const [formStrength, setFormStrength] = useState<{ score: number; label: string; color: string } | null>(null);
  const [cardStrengths, setCardStrengths] = useState<Record<number, { score: number; label: string; color: string }>>({});

  const load = async (spin = true) => {
    if (spin) setLoading(true);
    try {
      const r = await fetch('/api/vault');
      if (r.ok) setItems(await r.json());
    } catch {}
    if (spin) setLoading(false);
  };

  useEffect(() => { load(); }, []);

  // Fetch strength scores for password-type cards in background
  useEffect(() => {
    const pwItems = items.filter(i => getType(i.category) === 'password' && secretValue(i));
    pwItems.forEach(item => {
      if (cardStrengths[item.id]) return;
      fetch('/api/password/strength', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: secretValue(item) }),
      }).then(r => r.ok ? r.json() : null).then(d => {
        if (d) setCardStrengths(prev => ({ ...prev, [item.id]: d }));
      }).catch(() => {});
    });
  }, [items]);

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
      api_token: item.api_token || '',
      secret_key: item.secret_key || '',
      url: item.url || '',
      notes: item.notes || '',
      category: type,
      folder: item.folder || '',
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
        password: form.password,
        api_key: form.api_key,
        api_token: form.api_token,
        secret_key: form.secret_key,
        url: form.url,
        notes: form.notes,
        category: form.category,
        folder: form.folder,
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

  useEffect(() => {
    if (selectedId == null) { setDetailStrength(null); return; }
    const item = items.find(x => x.id === selectedId);
    if (!item) { setDetailStrength(null); return; }
    const pw = secretValue(item);
    if (!pw || getType(item.category) !== 'password') { setDetailStrength(null); return; }
    fetch('/api/password/strength', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pw }),
    }).then(r => r.ok ? r.json() : null).then(d => d && setDetailStrength(d)).catch(() => {});
  }, [selectedId, items]);

  useEffect(() => {
    const pw = form.category === 'api_key' ? form.api_key : form.category === 'token' ? form.api_token : form.category === 'secret' ? form.secret_key : form.password;
    if (!pw) { setFormStrength(null); return; }
    const timer = setTimeout(async () => {
      try {
        const r = await fetch('/api/password/strength', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: pw }),
        });
        if (r.ok) setFormStrength(await r.json());
      } catch {}
    }, 250);
    return () => clearTimeout(timer);
  }, [form.password, form.api_key, form.api_token, form.secret_key, form.category]);

  const buildShareText = (item: VaultItem) => {
    const type = getType(item.category);
    const lbl = fieldLabels(type);
    const secretFields = itemSecretFields(item);
    const secret = secretFields.map(field => `${field.label}: ${field.value}`).join('\n');
    const lines = [`🔐 *${item.name || 'Vault Entry'}*`];
    if (item.username) lines.push(`👤 ${lbl.user}: ${item.username}`);
    if (secret) lines.push(`🔑 ${lbl.secret}: ${secret}`);
    if (item.url) lines.push(`🌐 ${lbl.url}: ${item.url}`);
    if (item.notes) lines.push(`📝 Notes: ${item.notes}`);
    return lines.join('\n');
  };

  const buildExportText = (list: VaultItem[]) => list.map(buildShareText).join('\n\n---\n\n');

  const downloadTxt = (list: VaultItem[], filename = 'vault-export.txt') => {
    const blob = new Blob([buildExportText(list)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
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
      const matchSearch = !q || `${item.name} ${item.username} ${item.url} ${item.notes} ${item.folder} ${item.api_key} ${item.api_token} ${item.secret_key}`.toLowerCase().includes(q);
      return matchType && matchSearch;
    });
  }, [items, filter, search]);

  const folders = useMemo(() => {
    const map: Record<string, VaultItem[]> = {};
    filtered.forEach(item => {
      const key = folderName(item);
      if (!map[key]) map[key] = [];
      map[key].push(item);
    });
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);

  // Per-type counts for stats chips
  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    items.forEach(i => { const t = getType(i.category); counts[t] = (counts[t] || 0) + 1; });
    return counts;
  }, [items]);

  const selected = selectedId != null ? items.find(x => x.id === selectedId) : null;
  const selectedItems = selectedIds.map(id => items.find(x => x.id === id)).filter(Boolean) as VaultItem[];
  const shareList = selectedItems.length ? selectedItems : selected ? [selected] : [];
  const labels = form.category ? fieldLabels(form.category) : fieldLabels('password');
  const selectedLabels = selected ? fieldLabels(getType(selected.category)) : fieldLabels('password');
  const selectedTypeInfo = selected ? (TYPES.find(t => t.id === getType(selected.category)) || TYPES[0]) : TYPES[0];

  return (
    <div className="min-h-screen bg-background pb-[calc(7.5rem+env(safe-area-inset-bottom))] text-foreground overflow-x-clip lg:ml-72 lg:pb-12">

      {/* ── Header ── */}
      <div className="mx-auto w-full max-w-6xl px-4 pb-4 pt-7 sm:px-6 sm:pt-9 lg:px-10 lg:pt-10">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Vault</h1>
            <span className="mt-2 block h-1 w-12 rounded-full gradient-brand" />
            <p className="text-xs text-muted-foreground mt-0.5">{items.length} {items.length === 1 ? 'entry' : 'entries'}</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => load()} className="flex h-9 w-9 items-center justify-center rounded-xl bg-card border border-border text-muted-foreground hover:text-foreground transition-all">
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            </button>
            <button onClick={() => openAdd()} className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <Plus size={18} />
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="relative mb-3">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search vault…"
            className="w-full rounded-xl border border-border bg-card py-2.5 pl-9 pr-10 text-sm text-foreground placeholder-muted-foreground/50 outline-none focus:border-primary/30 transition-all"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
              <X size={14} />
            </button>
          )}
        </div>

        {/* Type filter pills */}
        <div className="flex gap-2 overflow-x-auto scrollbar-hide">
          <button
            onClick={() => setFilter('all')}
            className={`flex-shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${filter === 'all' ? 'bg-primary text-primary-foreground shadow-sm' : 'bg-card border border-border text-muted-foreground hover:text-foreground'}`}
          >
            All {items.length > 0 && <span className="ml-1 opacity-70">{items.length}</span>}
          </button>
          {TYPES.filter(t => typeCounts[t.id]).map(t => (
            <button
              key={t.id}
              onClick={() => setFilter(t.id)}
              className={`flex-shrink-0 flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                filter === t.id ? 'bg-primary text-primary-foreground shadow-sm' : `${t.bg} ${t.color} hover:opacity-80`
              }`}
            >
              <t.icon size={11} /> {t.label}
              {typeCounts[t.id] > 0 && <span className="opacity-70">{typeCounts[t.id]}</span>}
            </button>
          ))}
        </div>
      </div>

      {/* ── Main content ── */}
      <div className="mx-auto w-full max-w-6xl px-4 pt-2 sm:px-6 lg:px-10 xl:grid xl:grid-cols-[1fr_380px] xl:items-start xl:gap-6">

        {/* Left: list */}
        <div className="min-w-0 space-y-2.5">

          {loading && (
            <div className="space-y-2.5">
              {[1,2,3].map(i => (
                <div key={i} className="h-[72px] rounded-2xl bg-card border border-border animate-pulse" />
              ))}
            </div>
          )}

          {!loading && selectedItems.length > 0 && (
            <div className="sticky top-4 z-10 flex flex-wrap items-center gap-2 rounded-2xl border border-primary/20 bg-card/95 p-3 shadow-lg backdrop-blur">
              <span className="mr-auto text-xs font-bold text-foreground">{selectedItems.length} selected</span>
              <button
                onClick={() => downloadTxt(selectedItems, `vault-${selectedItems.length}-items.txt`)}
                className="flex items-center gap-1.5 rounded-xl bg-secondary px-3 py-2 text-xs font-bold text-foreground"
              >
                <Download size={13} /> TXT
              </button>
              <button
                onClick={() => { setShowShare(true); setShareTab('text'); setShareMsg(''); }}
                className="flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-bold text-white"
              >
                <Share2 size={13} /> Share
              </button>
              <button onClick={() => setSelectedIds([])} className="flex h-8 w-8 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
                <X size={14} />
              </button>
            </div>
          )}

          {!loading && folders.map(([folder, folderItems]) => {
            const isOpen = openFolder === folder || search.length > 0;
            const folderSelected = folderItems.every(item => selectedIds.includes(item.id));
            return (
              <div key={folder} className="rounded-2xl border border-border bg-card overflow-hidden">
                <button
                  onClick={() => setOpenFolder(isOpen ? null : folder)}
                  className="w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-secondary/50 transition-colors"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Folder size={20} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-foreground truncate text-[15px]">{folder}</div>
                    <div className="text-xs text-muted-foreground">{folderItems.length} {folderItems.length === 1 ? 'entry' : 'entries'}</div>
                  </div>
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      setSelectedIds(prev => folderSelected
                        ? prev.filter(id => !folderItems.some(item => item.id === id))
                        : Array.from(new Set([...prev, ...folderItems.map(item => item.id)])));
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary text-muted-foreground hover:text-primary"
                    title={folderSelected ? 'Unselect folder' : 'Select folder'}
                  >
                    {folderSelected ? <CheckSquare size={16} /> : <Square size={16} />}
                  </button>
                  <ChevronDown size={16} className={`text-muted-foreground shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
                </button>

                {isOpen && (
                  <div className="border-t border-border divide-y divide-border/70">
                    {folderItems.map(item => {
                      const type = getType(item.category);
                      const typeInfo = TYPES.find(t => t.id === type) || TYPES[0];
                      const isSelected = item.id === selectedId;
                      const isChecked = selectedIds.includes(item.id);
                      const strength = cardStrengths[item.id];
                      return (
                        <button
                          key={item.id}
                          onClick={() => { setSelectedId(item.id); setShowDetailSecret(false); }}
                          className={`w-full group flex items-center gap-3.5 px-4 py-3.5 text-left transition-all duration-200 ${isSelected ? 'bg-primary/5' : 'hover:bg-secondary/40'}`}
                        >
                          <span
                            onClick={e => { e.stopPropagation(); toggleSelect(item.id); }}
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${isChecked ? 'bg-primary text-white' : 'bg-secondary text-muted-foreground'}`}
                          >
                            {isChecked ? <CheckSquare size={15} /> : <Square size={15} />}
                          </span>
                          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${typeInfo.gradient} shadow-sm`}>
                            <SiteFaviconWhite url={item.url} type={type} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 mb-0.5">
                              <span className="font-bold text-foreground truncate text-[15px]">{item.name || 'Unnamed'}</span>
                              {item.favorite && <Star size={11} className="fill-amber-400 text-amber-400 shrink-0" />}
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-muted-foreground truncate">{item.username || item.url || typeInfo.label}</span>
                              {strength && type === 'password' && <span className="shrink-0"><StrengthDot score={strength.score} /></span>}
                            </div>
                          </div>
                          <ChevronDown size={16} className={`text-muted-foreground shrink-0 transition-transform duration-200 ${isSelected ? 'rotate-180' : 'group-hover:translate-y-0.5'}`} />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {!loading && filtered.length === 0 && (
            <div className="py-16 text-center">
              <div className="inline-flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-violet-500/20 to-purple-600/10 mb-4 ring-1 ring-violet-400/20">
                <Lock size={36} className="text-violet-400" />
              </div>
              <p className="font-bold text-lg">{items.length === 0 ? 'Your vault is empty' : 'No matches'}</p>
              <p className="text-sm text-muted-foreground mt-1 mb-6">
                {items.length === 0 ? 'Store passwords, API keys, tokens and more' : 'Try a different search or filter'}
              </p>
              {items.length === 0 && (
                <div className="flex flex-col gap-2 items-center">
                  {TYPES.slice(0, 3).map(t => (
                    <button
                      key={t.id}
                      onClick={() => openAdd(t.id)}
                      className={`flex items-center gap-2 rounded-full px-5 py-2 text-sm font-bold ${t.bg} ${t.color} hover:scale-105 active:scale-95 transition-transform`}
                    >
                      <t.icon size={14} /> Add {t.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Password generator button */}
          <button
            onClick={() => setShowGen(true)}
            className="w-full flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border/60 bg-secondary/50 py-3.5 text-sm font-bold text-muted-foreground hover:border-primary/40 hover:text-primary hover:bg-primary/5 transition-all"
          >
            <Zap size={15} /> Generate password
          </button>
        </div>

        {/* Right: detail panel — desktop only */}
        <div className="hidden xl:sticky xl:top-6 xl:order-2 xl:block">

          {selected && (
            <div className="rounded-3xl overflow-hidden shadow-[0_12px_48px_rgba(0,0,0,0.18)] mb-0 animate-[fadeIn_0.2s_ease-out]">
              {/* Gradient header */}
              <div className={`relative px-5 pt-6 pb-7 ${selectedTypeInfo.gradient} overflow-hidden`}>
                <div className="absolute -right-6 -bottom-6 opacity-[0.08]">
                  <selectedTypeInfo.icon size={120} strokeWidth={1.2} className="text-white" />
                </div>
                <button
                  onClick={() => { setSelectedId(null); setShowDetailSecret(false); }}
                  className="absolute top-3 right-3 flex h-7 w-7 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/35 transition-colors"
                >
                  <X size={14} />
                </button>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-1 mb-3 backdrop-blur-sm">
                  <selectedTypeInfo.icon size={10} className="text-white" />
                  <span className="text-[10px] font-black text-white uppercase tracking-widest">{selectedTypeInfo.label}</span>
                </div>
                <div className="flex items-start gap-2 mb-0.5">
                  <h3 className="text-[22px] font-black text-white leading-tight break-all">{selected.name || 'Unnamed'}</h3>
                  {selected.favorite && <Star size={16} className="fill-amber-300 text-amber-300 shrink-0 mt-1" />}
                </div>
                {selected.username && (
                  <p className="text-sm text-white/70 truncate">{selected.username}</p>
                )}
                <div className="flex gap-2 mt-5">
                  <button onClick={() => openEdit(selected)} className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-white/20 hover:bg-white/30 py-2.5 text-xs font-black text-white transition-colors backdrop-blur-sm">
                    <RefreshCw size={12} /> Edit
                  </button>
                  <button
                    onClick={() => { setShowShare(true); setShareTab('text'); setShareMsg(''); setShareTarget(''); setUserSearch(''); setUserResults([]); }}
                    className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-white/20 hover:bg-white/30 py-2.5 text-xs font-black text-white transition-colors backdrop-blur-sm"
                  >
                    <Share2 size={12} /> Share
                  </button>
                  <button
                    onClick={() => downloadTxt([selected], `${selected.name || 'vault-entry'}.txt`)}
                    className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-white/20 hover:bg-white/30 py-2.5 text-xs font-black text-white transition-colors backdrop-blur-sm"
                  >
                    <Download size={12} /> TXT
                  </button>
                  <button
                    onClick={() => del(selected.id, selected.name)}
                    className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-red-500/40 hover:bg-red-500/60 py-2.5 text-xs font-black text-white transition-colors"
                  >
                    <Trash2 size={12} /> Delete
                  </button>
                </div>
              </div>

              {/* Fields */}
              <div className="bg-card px-4 py-4 space-y-2.5">

                {/* Secret — most prominent */}
                {secretValue(selected) && (
                  <div className="rounded-2xl border-2 border-primary/20 bg-primary/5 overflow-hidden">
                    <div className="flex items-center justify-between px-3 pt-3 pb-1">
                      <span className="text-[10px] font-black uppercase tracking-widest text-primary">{selectedLabels.secret}</span>
                      <div className="flex gap-1">
                        <button
                          onClick={() => setShowDetailSecret(v => !v)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                        >
                          {showDetailSecret ? <EyeOff size={13} /> : <Eye size={13} />}
                        </button>
                        <button
                          onClick={() => copy(secretValue(selected), 'secret')}
                          className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${copiedField === 'secret' ? 'bg-green-100 text-green-600 dark:bg-green-900/40 dark:text-green-400' : 'bg-primary/10 text-primary hover:bg-primary/20'}`}
                        >
                          {copiedField === 'secret' ? <Check size={13} /> : <Copy size={13} />}
                        </button>
                      </div>
                    </div>
                    <div
                      className="px-3 pb-3 font-mono text-sm font-semibold text-foreground break-all cursor-pointer"
                      onClick={() => showDetailSecret && copy(secretValue(selected), 'secret')}
                    >
                      {showDetailSecret ? secretValue(selected) : '•'.repeat(Math.min(secretValue(selected).length, 28))}
                    </div>
                  </div>
                )}

                {itemSecretFields(selected).filter(field => field.value !== secretValue(selected)).map(field => (
                  <div key={field.key} className="flex items-center justify-between rounded-xl bg-secondary px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mb-0.5">{field.label}</div>
                      <div className="font-mono text-sm text-foreground truncate">{showDetailSecret ? field.value : '•'.repeat(Math.min(field.value.length, 28))}</div>
                    </div>
                    <button onClick={() => copy(field.value, field.key)} className={`ml-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${copiedField === field.key ? 'bg-green-100 text-green-600 dark:bg-green-900/40 dark:text-green-400' : 'bg-card text-muted-foreground hover:text-foreground'}`}>
                      {copiedField === field.key ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                  </div>
                ))}

                {/* Strength */}
                {detailStrength && (
                  <div className="rounded-xl px-3 py-2.5 flex items-center justify-between" style={{ border: `1px solid ${detailStrength.color}40`, backgroundColor: `${detailStrength.color}10` }}>
                    <span className="text-xs font-bold" style={{ color: detailStrength.color }}>{detailStrength.label}</span>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-28 rounded-full bg-secondary overflow-hidden">
                        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${detailStrength.score}%`, backgroundColor: detailStrength.color }} />
                      </div>
                      <span className="text-[10px] text-muted-foreground tabular-nums">{detailStrength.score}/100</span>
                    </div>
                  </div>
                )}

                {/* Username */}
                {selected.username && (
                  <div className="flex items-center justify-between rounded-xl bg-secondary px-3 py-2.5">
                    <div className="min-w-0">
                      <div className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mb-0.5">{selectedLabels.user}</div>
                      <div className="text-sm font-semibold text-foreground truncate">{selected.username}</div>
                    </div>
                    <button
                      onClick={() => copy(selected.username || '', 'user')}
                      className={`ml-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${copiedField === 'user' ? 'bg-green-100 text-green-600 dark:bg-green-900/40 dark:text-green-400' : 'bg-card text-muted-foreground hover:text-foreground'}`}
                    >
                      {copiedField === 'user' ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                  </div>
                )}

                {/* URL */}
                {selected.url && (
                  <div className="flex items-center justify-between rounded-xl bg-secondary px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mb-0.5">{selectedLabels.url}</div>
                      <div className="text-sm text-foreground truncate">{selected.url}</div>
                    </div>
                    <button
                      onClick={() => copy(selected.url || '', 'url')}
                      className={`ml-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${copiedField === 'url' ? 'bg-green-100 text-green-600 dark:bg-green-900/40 dark:text-green-400' : 'bg-card text-muted-foreground hover:text-foreground'}`}
                    >
                      {copiedField === 'url' ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                  </div>
                )}

                {/* Notes */}
                {selected.notes && (
                  <div className="rounded-xl bg-secondary px-3 py-2.5">
                    <div className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mb-1">Notes</div>
                    <div className="text-sm text-foreground whitespace-pre-wrap">{selected.notes}</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Desktop empty state */}
          {!selected && (
            <div className="hidden xl:flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-border bg-card/50 py-20 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/10 to-purple-600/5 ring-1 ring-violet-400/20 mb-4">
                <Lock size={28} className="text-muted-foreground/40" />
              </div>
              <p className="text-sm font-semibold text-muted-foreground">Select an entry</p>
              <p className="text-xs text-muted-foreground/50 mt-1">to view details here</p>
            </div>
          )}
        </div>
      </div>

      {/* ── Mobile detail sheet ── */}
      {selected && (
        <div className="xl:hidden fixed inset-0 z-[150] flex items-end bg-black/60 backdrop-blur-sm" onClick={() => { setSelectedId(null); setShowDetailSecret(false); }}>
          <div
            className="w-full max-h-[88vh] overflow-y-auto animate-[sheetUp_0.4s_cubic-bezier(0.32,0.72,0,1)] rounded-t-[32px] bg-card shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            {/* Gradient header */}
            <div className={`relative px-5 pt-5 pb-6 ${selectedTypeInfo.gradient} overflow-hidden rounded-t-[32px]`}>
              <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/30" />
              <div className="absolute -right-6 -bottom-6 opacity-[0.08]">
                <selectedTypeInfo.icon size={120} strokeWidth={1.2} className="text-white" />
              </div>
              <button
                onClick={() => { setSelectedId(null); setShowDetailSecret(false); }}
                className="absolute top-4 right-4 flex h-7 w-7 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/35 transition-colors"
              >
                <X size={14} />
              </button>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-1 mb-3 backdrop-blur-sm">
                <selectedTypeInfo.icon size={10} className="text-white" />
                <span className="text-[10px] font-black text-white uppercase tracking-widest">{selectedTypeInfo.label}</span>
              </div>
              <div className="flex items-start gap-2 mb-0.5">
                <h3 className="text-[22px] font-black text-white leading-tight break-all">{selected.name || 'Unnamed'}</h3>
                {selected.favorite && <Star size={16} className="fill-amber-300 text-amber-300 shrink-0 mt-1" />}
              </div>
              {selected.username && <p className="text-sm text-white/70 truncate">{selected.username}</p>}
              <div className="flex gap-2 mt-5">
                <button onClick={() => { setSelectedId(null); openEdit(selected); }} className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-white/20 hover:bg-white/30 py-2.5 text-xs font-black text-white transition-colors">
                  <RefreshCw size={12} /> Edit
                </button>
                <button
                  onClick={() => { setSelectedId(null); setTimeout(() => { setShowShare(true); setShareTab('text'); setShareMsg(''); setShareTarget(''); setUserSearch(''); setUserResults([]); }, 50); }}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-white/20 hover:bg-white/30 py-2.5 text-xs font-black text-white transition-colors"
                >
                  <Share2 size={12} /> Share
                </button>
                <button
                  onClick={() => downloadTxt([selected], `${selected.name || 'vault-entry'}.txt`)}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-white/20 hover:bg-white/30 py-2.5 text-xs font-black text-white transition-colors"
                >
                  <Download size={12} /> TXT
                </button>
                <button
                  onClick={() => { del(selected.id, selected.name); }}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-red-500/40 hover:bg-red-500/60 py-2.5 text-xs font-black text-white transition-colors"
                >
                  <Trash2 size={12} /> Delete
                </button>
              </div>
            </div>

            {/* Fields */}
            <div className="px-4 py-4 space-y-2.5 pb-10">
              {secretValue(selected) && (
                <div className="rounded-2xl border-2 border-primary/20 bg-primary/5 overflow-hidden">
                  <div className="flex items-center justify-between px-3 pt-3 pb-1">
                    <span className="text-[10px] font-black uppercase tracking-widest text-primary">{selectedLabels.secret}</span>
                    <div className="flex gap-1">
                      <button onClick={() => setShowDetailSecret(v => !v)} className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors">
                        {showDetailSecret ? <EyeOff size={13} /> : <Eye size={13} />}
                      </button>
                      <button
                        onClick={() => copy(secretValue(selected), 'secret')}
                        className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${copiedField === 'secret' ? 'bg-green-100 text-green-600' : 'bg-primary/10 text-primary hover:bg-primary/20'}`}
                      >
                        {copiedField === 'secret' ? <Check size={13} /> : <Copy size={13} />}
                      </button>
                    </div>
                  </div>
                  <div className="px-3 pb-3 font-mono text-sm font-semibold text-foreground break-all cursor-pointer" onClick={() => showDetailSecret && copy(secretValue(selected), 'secret')}>
                    {showDetailSecret ? secretValue(selected) : '•'.repeat(Math.min(secretValue(selected).length, 28))}
                  </div>
                </div>
              )}
              {itemSecretFields(selected).filter(field => field.value !== secretValue(selected)).map(field => (
                <div key={field.key} className="flex items-center justify-between rounded-xl bg-secondary px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mb-0.5">{field.label}</div>
                    <div className="font-mono text-sm text-foreground truncate">{showDetailSecret ? field.value : '•'.repeat(Math.min(field.value.length, 28))}</div>
                  </div>
                  <button onClick={() => copy(field.value, field.key)} className={`ml-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${copiedField === field.key ? 'bg-green-100 text-green-600' : 'bg-card text-muted-foreground hover:text-foreground'}`}>
                    {copiedField === field.key ? <Check size={13} /> : <Copy size={13} />}
                  </button>
                </div>
              ))}
              {detailStrength && (
                <div className="rounded-xl px-3 py-2.5 flex items-center justify-between" style={{ border: `1px solid ${detailStrength.color}40`, backgroundColor: `${detailStrength.color}10` }}>
                  <span className="text-xs font-bold" style={{ color: detailStrength.color }}>{detailStrength.label}</span>
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-28 rounded-full bg-secondary overflow-hidden">
                      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${detailStrength.score}%`, backgroundColor: detailStrength.color }} />
                    </div>
                    <span className="text-[10px] text-muted-foreground tabular-nums">{detailStrength.score}/100</span>
                  </div>
                </div>
              )}
              {selected.username && (
                <div className="flex items-center justify-between rounded-xl bg-secondary px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mb-0.5">{selectedLabels.user}</div>
                    <div className="text-sm font-semibold text-foreground truncate">{selected.username}</div>
                  </div>
                  <button onClick={() => copy(selected.username || '', 'user')} className={`ml-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${copiedField === 'user' ? 'bg-green-100 text-green-600' : 'bg-card text-muted-foreground hover:text-foreground'}`}>
                    {copiedField === 'user' ? <Check size={13} /> : <Copy size={13} />}
                  </button>
                </div>
              )}
              {selected.url && (
                <div className="flex items-center justify-between rounded-xl bg-secondary px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mb-0.5">{selectedLabels.url}</div>
                    <div className="text-sm text-foreground truncate">{selected.url}</div>
                  </div>
                  <button onClick={() => copy(selected.url || '', 'url')} className={`ml-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${copiedField === 'url' ? 'bg-green-100 text-green-600' : 'bg-card text-muted-foreground hover:text-foreground'}`}>
                    {copiedField === 'url' ? <Check size={13} /> : <Copy size={13} />}
                  </button>
                </div>
              )}
              {selected.notes && (
                <div className="rounded-xl bg-secondary px-3 py-2.5">
                  <div className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mb-1">Notes</div>
                  <div className="text-sm text-foreground whitespace-pre-wrap">{selected.notes}</div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Add / Edit modal ── */}
      {showModal && (
        <div className="fixed inset-0 z-[200] flex items-end bg-black/60 backdrop-blur-sm" onClick={() => setShowModal(false)}>
          <div
            className="w-full max-h-[92vh] overflow-y-auto animate-[sheetUp_0.4s_cubic-bezier(0.32,0.72,0,1)] rounded-t-[32px] bg-card p-6 shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            {/* Handle bar */}
            <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-border" />

            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-xl font-black">{editItem ? 'Edit entry' : 'New entry'}</h3>
              <button onClick={() => setShowModal(false)} className="rounded-xl bg-secondary p-2 text-muted-foreground hover:text-foreground transition-colors">
                <X size={18} />
              </button>
            </div>

            {/* Type selector */}
            <div className="mb-5 flex gap-2 overflow-x-auto scrollbar-hide pb-1">
              {TYPES.map(t => (
                <button
                  key={t.id}
                  onClick={() => setForm(f => ({ ...f, category: t.id }))}
                  className={`flex-shrink-0 flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                    form.category === t.id
                      ? `${t.gradient} text-white shadow-md`
                      : `${t.bg} ${t.color} hover:opacity-80`
                  }`}
                >
                  <t.icon size={12} /> {t.label}
                </button>
              ))}
            </div>

            <form onSubmit={save} className="space-y-3.5 pb-4">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-muted-foreground uppercase tracking-wide">Name *</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. My Google Account"
                  className="w-full rounded-xl border border-border bg-secondary px-3.5 py-3 text-sm outline-none focus:border-primary transition-colors"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-muted-foreground uppercase tracking-wide">{labels.user}</label>
                <input
                  type="text"
                  value={form.username}
                  onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
                  placeholder={form.category === 'database' ? 'postgres' : 'user@email.com'}
                  className="w-full rounded-xl border border-border bg-secondary px-3.5 py-3 text-sm outline-none focus:border-primary transition-colors"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-muted-foreground uppercase tracking-wide">Password</label>
                <div className="relative">
                  <input
                    type={showSecret ? 'text' : 'password'}
                    value={form.password}
                    onChange={e => {
                      setForm(f => ({ ...f, password: e.target.value }));
                    }}
                    placeholder={form.category === 'api_key' ? 'sk-...' : form.category === 'token' ? 'Bearer token…' : 'Password…'}
                    className="w-full rounded-xl border border-border bg-secondary px-3.5 py-3 pr-11 font-mono text-sm outline-none focus:border-primary transition-colors"
                  />
                  <button type="button" onClick={() => setShowSecret(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                    {showSecret ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <PasswordStrengthBar strength={formStrength} />
              </div>
              {form.category === 'database' && (
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-muted-foreground uppercase tracking-wide">Database name</label>
                  <input
                    type="text"
                    value={form.api_key}
                    onChange={e => setForm(f => ({ ...f, api_key: e.target.value }))}
                    placeholder="mydb"
                    className="w-full rounded-xl border border-border bg-secondary px-3.5 py-3 text-sm outline-none focus:border-primary transition-colors"
                  />
                </div>
              )}
              {form.category !== 'database' && (
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-muted-foreground uppercase tracking-wide">API Key</label>
                  <input type="text" value={form.api_key} onChange={e => setForm(f => ({ ...f, api_key: e.target.value }))} placeholder="Optional" className="w-full rounded-xl border border-border bg-secondary px-3.5 py-3 font-mono text-sm outline-none focus:border-primary transition-colors" />
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-muted-foreground uppercase tracking-wide">API Token</label>
                  <input type="text" value={form.api_token} onChange={e => setForm(f => ({ ...f, api_token: e.target.value }))} placeholder="Optional" className="w-full rounded-xl border border-border bg-secondary px-3.5 py-3 font-mono text-sm outline-none focus:border-primary transition-colors" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-muted-foreground uppercase tracking-wide">Secret Key</label>
                  <input type="text" value={form.secret_key} onChange={e => setForm(f => ({ ...f, secret_key: e.target.value }))} placeholder="Optional" className="w-full rounded-xl border border-border bg-secondary px-3.5 py-3 font-mono text-sm outline-none focus:border-primary transition-colors" />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-muted-foreground uppercase tracking-wide">Folder</label>
                <input type="text" value={form.folder} onChange={e => setForm(f => ({ ...f, folder: e.target.value }))} placeholder="e.g. GCC project" className="w-full rounded-xl border border-border bg-secondary px-3.5 py-3 text-sm outline-none focus:border-primary transition-colors" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-muted-foreground uppercase tracking-wide">{labels.url}</label>
                <input
                  type="text"
                  value={form.url}
                  onChange={e => setForm(f => ({ ...f, url: e.target.value }))}
                  placeholder={form.category === 'database' ? 'localhost:5432' : 'https://…'}
                  className="w-full rounded-xl border border-border bg-secondary px-3.5 py-3 text-sm outline-none focus:border-primary transition-colors"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-muted-foreground uppercase tracking-wide">Notes</label>
                <textarea
                  value={form.notes}
                  onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                  rows={2}
                  placeholder="Any additional info…"
                  className="w-full resize-none rounded-xl border border-border bg-secondary px-3.5 py-3 text-sm outline-none focus:border-primary transition-colors"
                />
              </div>

              {/* Favourite toggle */}
              <div className="flex items-center justify-between rounded-xl bg-secondary px-3.5 py-3">
                <div className="flex items-center gap-2">
                  <Star size={15} className={form.favorite ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground'} />
                  <span className="text-sm font-semibold">Favourite</span>
                </div>
                <button
                  type="button"
                  onClick={() => setForm(f => ({ ...f, favorite: !f.favorite }))}
                  className={`relative h-6 w-11 rounded-full border-2 border-transparent transition-colors ${form.favorite ? 'bg-amber-400' : 'bg-border'}`}
                >
                  <div className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${form.favorite ? 'translate-x-5' : 'translate-x-0.5'}`} />
                </button>
              </div>

              {saveError && <p className="text-xs text-red-500 font-semibold">{saveError}</p>}

              <div className="flex gap-3 pt-1">
                <button type="button" onClick={() => setShowModal(false)} className="flex-1 rounded-xl border border-border bg-secondary py-3 text-sm font-bold hover:bg-secondary/80 transition-colors">Cancel</button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-xl bg-primary py-3 text-sm font-bold text-white shadow-md shadow-primary/30 disabled:opacity-60 hover:opacity-90 active:scale-[0.98] transition-all"
                >
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Password generator ── */}
      {showGen && (
        <div className="fixed inset-0 z-[200] flex items-end bg-black/60 backdrop-blur-sm" onClick={() => setShowGen(false)}>
          <div className="w-full animate-[sheetUp_0.4s_cubic-bezier(0.32,0.72,0,1)] rounded-t-[32px] bg-card p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-border" />
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-black">Password generator</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  <span className="text-foreground">■</span> letters&nbsp;
                  <span className="text-blue-400">■</span> digits&nbsp;
                  <span className="text-amber-400">■</span> symbols
                </p>
              </div>
              <button onClick={() => setShowGen(false)} className="rounded-xl bg-secondary p-2 text-muted-foreground"><X size={18} /></button>
            </div>

            {/* Colorized password display */}
            <div className="rounded-2xl bg-secondary border border-border p-4 min-h-[60px] mb-5 flex items-center">
              {genPw
                ? <ColoredPassword pw={genPw} />
                : <span className="text-muted-foreground text-sm">Press generate…</span>
              }
            </div>

            <div className="space-y-4 mb-5">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-bold">Length</span>
                  <span className="text-sm font-black text-primary tabular-nums">{genLen}</span>
                </div>
                <input type="range" min="8" max="64" value={genLen} onChange={e => setGenLen(+e.target.value)} className="w-full accent-primary h-2 rounded-full" />
                <div className="flex justify-between mt-1">
                  <span className="text-[10px] text-muted-foreground">8</span>
                  <span className="text-[10px] text-muted-foreground">64</span>
                </div>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-secondary px-3.5 py-3">
                <span className="text-sm font-semibold">Include symbols</span>
                <button
                  onClick={() => setGenSymbols(v => !v)}
                  className={`relative h-6 w-11 rounded-full border-2 border-transparent transition-colors ${genSymbols ? 'bg-primary' : 'bg-border'}`}
                >
                  <div className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${genSymbols ? 'translate-x-5' : 'translate-x-0.5'}`} />
                </button>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => copy(genPw, 'gen')}
                disabled={!genPw}
                className={`flex-1 flex items-center justify-center gap-2 rounded-xl border py-3 text-sm font-bold transition-all disabled:opacity-40 ${copiedField === 'gen' ? 'bg-green-50 border-green-200 text-green-600 dark:bg-green-900/20 dark:border-green-800 dark:text-green-400' : 'border-border bg-secondary'}`}
              >
                {copiedField === 'gen' ? <><Check size={15} /> Copied!</> : <><Copy size={15} /> Copy</>}
              </button>
              <button
                onClick={genPassword}
                className="flex-1 rounded-xl bg-primary py-3 text-sm font-bold text-white shadow-md shadow-primary/30 hover:opacity-90 active:scale-[0.98] transition-all"
              >
                Generate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Share modal ── */}
      {showShare && shareList.length > 0 && (
        <div className="fixed inset-0 z-[200] flex items-end bg-black/60 backdrop-blur-sm" onClick={() => setShowShare(false)}>
          <div className="w-full animate-[sheetUp_0.4s_cubic-bezier(0.32,0.72,0,1)] rounded-t-[32px] bg-card p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-border" />
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-black">Share</h3>
                <p className="text-xs text-muted-foreground truncate max-w-[220px]">{shareList.length === 1 ? shareList[0].name : `${shareList.length} vault entries`}</p>
              </div>
              <button onClick={() => setShowShare(false)} className="rounded-xl bg-secondary p-2 text-muted-foreground"><X size={18} /></button>
            </div>

            <div className="flex rounded-2xl bg-secondary p-1 mb-4">
              <button
                onClick={() => setShareTab('text')}
                className={`flex-1 rounded-xl py-2 text-sm font-bold transition-all ${shareTab === 'text' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'}`}
              >
                Copy & Share
              </button>
              <button
                onClick={() => setShareTab('user')}
                className={`flex-1 rounded-xl py-2 text-sm font-bold transition-all ${shareTab === 'user' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'}`}
              >
                Send to User
              </button>
            </div>

            {shareTab === 'text' && (
              <div className="space-y-3 pb-2">
                <div className="rounded-2xl bg-secondary border border-border p-4 font-mono text-xs text-foreground whitespace-pre-wrap leading-relaxed">
                  {buildExportText(shareList)}
                </div>
                <button
                  onClick={async () => { await navigator.clipboard.writeText(buildExportText(shareList)); setCopiedField('share'); setTimeout(() => setCopiedField(null), 2000); }}
                  className={`w-full flex items-center justify-center gap-2 rounded-2xl py-3 text-sm font-bold border transition-all ${copiedField === 'share' ? 'bg-green-50 border-green-200 text-green-600 dark:bg-green-900/20 dark:border-green-800 dark:text-green-400' : 'bg-secondary border-border'}`}
                >
                  {copiedField === 'share' ? <><Check size={15} /> Copied!</> : <><Copy size={15} /> Copy all as text</>}
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(buildExportText(shareList))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full flex items-center justify-center gap-2 rounded-2xl py-3 text-sm font-bold bg-[#25D366] text-white hover:opacity-90 transition-opacity"
                >
                  <Send size={15} /> Share via WhatsApp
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
                    placeholder="Search by username…"
                    className="w-full rounded-2xl border border-border bg-secondary py-2.5 pl-9 pr-4 text-sm outline-none focus:border-primary transition-colors"
                  />
                </div>
                {userResults.length > 0 && (
                  <div className="rounded-2xl border border-border bg-card overflow-hidden">
                    {userResults.map(u => (
                      <button
                        key={u.id}
                        onClick={() => { setShareTarget(u.username); setUserSearch(u.username); setUserResults([]); }}
                        className={`w-full flex items-center gap-3 px-4 py-3 text-left text-sm border-b border-border last:border-0 transition-colors ${shareTarget === u.username ? 'bg-primary/10 text-primary font-bold' : 'hover:bg-secondary'}`}
                      >
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-black">
                          {u.username[0].toUpperCase()}
                        </div>
                        @{u.username}
                        {shareTarget === u.username && <Check size={14} className="ml-auto" />}
                      </button>
                    ))}
                  </div>
                )}
                {shareTarget && (
                  <div className="flex items-center gap-2 rounded-xl bg-primary/10 px-3 py-2.5 text-sm text-primary font-bold">
                    <Check size={14} /> Sending to @{shareTarget}
                  </div>
                )}
                {shareMsg && (
                  <div className={`rounded-xl px-3 py-2.5 text-sm font-bold ${shareMsg.startsWith('✓') ? 'bg-green-50 text-green-600 dark:bg-green-900/20 dark:text-green-400' : 'bg-red-50 text-red-500 dark:bg-red-900/20 dark:text-red-400'}`}>
                    {shareMsg}
                  </div>
                )}
                <button
                  onClick={async () => {
                    for (const item of shareList) await sendToUser(item);
                  }}
                  disabled={!shareTarget || shareSending}
                  className="w-full flex items-center justify-center gap-2 rounded-2xl bg-primary py-3 text-sm font-bold text-white shadow-md shadow-primary/30 disabled:opacity-50 hover:opacity-90 transition-opacity"
                >
                  {shareSending ? 'Sending…' : <><Send size={15} /> Send to @{shareTarget || 'user'}</>}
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
