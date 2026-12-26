import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Copy,
  ExternalLink,
  Eye,
  FileCode2,
  FolderPlus,
  Globe,
  Link2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import BottomNav from '../components/BottomNav';

type Site = {
  name: string;
  path: string;
  kind: 'site' | 'page';
  has_index: boolean;
  files: number;
  size: number;
  updated_at: string;
  url: string | null;
};

const COVERS = [
  'from-[#ef4444] to-[#f97316]',
  'from-[#f97316] to-[#f59e0b]',
  'from-[#6366f1] to-[#8b5cf6]',
  'from-[#8b5cf6] to-[#ec4899]',
  'from-[#0ea5e9] to-[#6366f1]',
  'from-[#ec4899] to-[#f97316]',
];

function formatSize(bytes = 0) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function formatTime(iso?: string) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

export default function Websites() {
  const navigate = useNavigate();
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createTitle, setCreateTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Site | null>(null);
  const [preview, setPreview] = useState<Site | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/websites');
      if (!res.ok) throw new Error('Unable to load websites');
      const data = await res.json();
      setSites(data.sites || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load websites');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const createSite = async () => {
    const name = createName.trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)) {
      setError('Site names can use letters, numbers, dashes and underscores.');
      return;
    }
    setCreating(true);
    setError('');
    try {
      const res = await fetch('/api/websites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, title: createTitle.trim() || name }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not create website');
      setCreateOpen(false);
      setCreateName('');
      setCreateTitle('');
      setNotice(`“${name}” is live — upload your files to make it yours`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create website');
    } finally {
      setCreating(false);
    }
  };

  const doDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch(`/api/websites?path=${encodeURIComponent(deleteTarget.path)}`, { method: 'DELETE' });
    if (res.ok) {
      setDeleteTarget(null);
      setNotice(`Deleted “${deleteTarget.name}”`);
      await load();
    } else {
      setError('Could not delete website');
    }
  };

  const shown = sites.filter((s) => s.name.toLowerCase().includes(query.trim().toLowerCase()));
  const liveCount = sites.filter((s) => s.has_index).length;

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-background pb-[calc(7.5rem+env(safe-area-inset-bottom))] text-foreground lg:ml-72 lg:pb-12">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-primary/15 blur-[110px]" />
        <div className="absolute -bottom-24 left-1/4 h-72 w-72 rounded-full bg-pink-500/10 blur-[110px]" />
      </div>

      <div className="relative mx-auto w-full max-w-6xl px-4 pt-8 sm:px-6 sm:pt-10 lg:px-10">
        {/* Header */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
              <Sparkles size={11} className="text-primary" />
              OpenHTML publishing
            </div>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Websites</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {liveCount} live · {sites.length} total — folders with an <code className="rounded bg-secondary px-1 font-mono text-[11px]">index.html</code> publish instantly.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => load()} className="flex h-10 w-10 items-center justify-center rounded-2xl border border-border bg-card text-muted-foreground shadow-sm transition-all hover:text-foreground" title="Refresh">
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
            <button onClick={() => setCreateOpen(true)} className="inline-flex items-center gap-1.5 rounded-2xl gradient-brand px-3.5 py-2.5 text-xs font-bold text-white shadow-glow transition-all hover:-translate-y-0.5">
              <Plus size={14} /> New website
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-destructive/25 bg-destructive/10 p-4 text-sm font-medium text-destructive">
            <span>{error}</span>
            <button onClick={() => setError('')}><X size={15} /></button>
          </div>
        )}
        {notice && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-500">
            <span>{notice}</span>
            <button onClick={() => setNotice('')}><X size={15} /></button>
          </div>
        )}

        {/* Search */}
        <div className="relative mb-5 w-full sm:max-w-sm">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search websites…"
            className="w-full rounded-2xl border border-border bg-card py-2.5 pl-9 pr-8 text-sm shadow-sm outline-none transition-all placeholder:text-muted-foreground/60 focus:border-primary/40"
          />
          {query && (
            <button onClick={() => setQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"><X size={14} /></button>
          )}
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3].map((i) => <div key={i} className="h-52 animate-pulse rounded-[26px] border border-border bg-card" />)}
          </div>
        ) : shown.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-[26px] border-2 border-dashed border-border bg-card/50 px-6 py-16 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl gradient-brand text-white shadow-glow"><Globe size={28} /></div>
            <h3 className="mt-4 text-lg font-black">{query ? `No websites match “${query}”` : 'No websites yet'}</h3>
            <div className="mt-3 grid max-w-lg gap-2 text-left sm:grid-cols-3">
              {[
                { n: '1', t: 'Create a site', d: 'We scaffold a starter index.html.' },
                { n: '2', t: 'Upload your files', d: 'Drop HTML, CSS, JS and images in Storage.' },
                { n: '3', t: 'Share the link', d: 'Anyone can open it — no login needed.' },
              ].map((s) => (
                <div key={s.n} className="rounded-2xl border border-border bg-card p-3.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg gradient-brand text-[11px] font-black text-white">{s.n}</span>
                  <p className="mt-2 text-xs font-extrabold">{s.t}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{s.d}</p>
                </div>
              ))}
            </div>
            {!query && (
              <button onClick={() => setCreateOpen(true)} className="mt-6 inline-flex items-center gap-1.5 rounded-2xl gradient-brand px-4 py-2.5 text-xs font-bold text-white shadow-glow transition-all hover:-translate-y-0.5">
                <Plus size={14} /> Create your first website
              </button>
            )}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((site, i) => (
              <article key={site.path} className="group overflow-hidden rounded-[26px] border border-border bg-card shadow-[var(--shadow-card)] transition-all hover:-translate-y-1 hover:border-primary/30">
                <div className={`relative h-28 bg-gradient-to-br ${COVERS[i % COVERS.length]}`}>
                  <Globe size={110} className="absolute -bottom-6 -right-4 text-white/15 transition-transform group-hover:scale-110" />
                  <div className="absolute inset-0 bg-grid opacity-40 [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_75%)]" />
                  <span className="absolute left-4 top-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20 text-lg font-black text-white backdrop-blur-sm">
                    {site.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className={`absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-extrabold backdrop-blur ${site.has_index ? 'bg-emerald-500/90 text-white' : 'bg-black/35 text-white/85'}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${site.has_index ? 'animate-pulse bg-white' : 'bg-amber-300'}`} />
                    {site.has_index ? 'Live' : 'No index.html'}
                  </span>
                </div>
                <div className="p-4">
                  <h3 className="truncate text-base font-extrabold">{site.name}</h3>
                  {site.url && <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">{site.url}</p>}
                  <div className="mt-2 flex items-center gap-3 text-[11px] font-medium text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><FileCode2 size={12} /> {site.files} file{site.files === 1 ? '' : 's'}</span>
                    <span>{formatSize(site.size)}</span>
                    <span>Updated {formatTime(site.updated_at)}</span>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-3">
                    {site.has_index && site.url ? (
                      <>
                        <a href={site.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-xl gradient-brand px-3 py-2 text-[11px] font-bold text-white shadow-glow transition-all hover:-translate-y-0.5">
                          <ExternalLink size={12} /> Open
                        </a>
                        <button onClick={() => setPreview(site)} className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-secondary px-3 py-2 text-[11px] font-bold transition-colors hover:bg-secondary/70">
                          <Eye size={12} /> Preview
                        </button>
                        <button onClick={() => { copyText(`${window.location.origin}${site.url}`); setNotice('Public link copied'); }} className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-secondary px-3 py-2 text-[11px] font-bold transition-colors hover:bg-secondary/70">
                          <Link2 size={12} /> Copy link
                        </button>
                      </>
                    ) : (
                      <button onClick={() => navigate(`/storage?path=${encodeURIComponent(site.path)}`)} className="inline-flex items-center gap-1.5 rounded-xl gradient-brand px-3 py-2 text-[11px] font-bold text-white shadow-glow transition-all hover:-translate-y-0.5">
                        <Upload size={12} /> Add index.html
                      </button>
                    )}
                    <button onClick={() => navigate(`/storage?path=${encodeURIComponent(site.path)}`)} className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-secondary px-3 py-2 text-[11px] font-bold transition-colors hover:bg-secondary/70" title="Manage files in Storage">
                      <FolderPlus size={12} /> Files
                    </button>
                    <button onClick={() => setDeleteTarget(site)} className="ml-auto flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive" title="Delete website">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Create modal */}
      {createOpen && (
        <div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center" onClick={() => setCreateOpen(false)}>
          <div className="w-full max-w-sm rounded-[26px] border border-border bg-card p-6 shadow-2xl animate-[scaleIn_0.15s_cubic-bezier(0.16,1,0.3,1)]" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-black">New website</h3>
              <button onClick={() => setCreateOpen(false)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"><X size={16} /></button>
            </div>
            <label className="text-xs font-bold text-muted-foreground">Site name (used in the URL)</label>
            <input autoFocus value={createName} onChange={(e) => setCreateName(e.target.value)} placeholder="my-awesome-site" className="mt-2 w-full rounded-xl border border-border bg-secondary/50 px-3.5 py-2.5 text-sm outline-none focus:border-primary/40" />
            <label className="mt-4 block text-xs font-bold text-muted-foreground">Page title <span className="font-medium text-muted-foreground/70">(optional)</span></label>
            <input value={createTitle} onChange={(e) => setCreateTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && createSite()} placeholder="My Awesome Site" className="mt-2 w-full rounded-xl border border-border bg-secondary/50 px-3.5 py-2.5 text-sm outline-none focus:border-primary/40" />
            <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
              <Copy size={12} className="mt-0.5 shrink-0 text-primary" />
              You’ll get <code className="font-mono">/yourname/websites/{createName.trim() || '…'}/</code> — a public link anyone can open. Any file also works like <code className="font-mono">/yourname/docs/resume.pdf</code>.
            </p>
            <div className="mt-5 flex gap-2">
              <button onClick={() => setCreateOpen(false)} className="flex-1 rounded-xl border border-border bg-secondary py-2.5 text-sm font-bold">Cancel</button>
              <button onClick={createSite} disabled={creating} className="flex-1 rounded-xl gradient-brand py-2.5 text-sm font-bold text-white shadow-glow disabled:opacity-50">
                {creating ? 'Creating…' : 'Create & publish'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center" onClick={() => setDeleteTarget(null)}>
          <div className="w-full max-w-sm rounded-[26px] border border-border bg-card p-6 shadow-2xl animate-[scaleIn_0.15s_cubic-bezier(0.16,1,0.3,1)]" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-black">Delete website?</h3>
              <button onClick={() => setDeleteTarget(null)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"><X size={16} /></button>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              “{deleteTarget.name}” and all its files will be permanently deleted. Its public link will stop working.
            </p>
            <div className="mt-5 flex gap-2">
              <button onClick={() => setDeleteTarget(null)} className="flex-1 rounded-xl border border-border bg-secondary py-2.5 text-sm font-bold">Keep it</button>
              <button onClick={doDelete} className="flex-1 rounded-xl bg-destructive py-2.5 text-sm font-bold text-white">Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* Preview modal */}
      {preview?.url && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setPreview(null)}>
          <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-[26px] border border-border bg-card shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
              <div className="min-w-0">
                <div className="truncate text-sm font-extrabold">{preview.name}</div>
                <div className="truncate font-mono text-[10px] text-muted-foreground">{preview.url}</div>
              </div>
              <div className="flex items-center gap-1.5">
                <a href={preview.url} target="_blank" rel="noopener noreferrer" className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground" title="Open in new tab"><ExternalLink size={15} /></a>
                <button onClick={() => setPreview(null)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"><X size={16} /></button>
              </div>
            </div>
            <iframe title={preview.name} sandbox="allow-scripts allow-modals allow-popups" className="h-[74vh] w-full bg-white" src={preview.url} />
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
