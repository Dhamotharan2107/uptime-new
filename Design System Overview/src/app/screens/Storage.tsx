import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  Archive,
  ChevronRight,
  CloudUpload,
  Code2,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  File,
  FileText,
  Film,
  Folder,
  FolderOpen,
  FolderPlus,
  Globe,
  HardDrive,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Music,
  Pencil,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import BottomNav from '../components/BottomNav';

type Entry = {
  name: string;
  path: string;
  size?: number;
  last_modified?: string;
  content_type?: string;
};

type StorageInfo = {
  backend?: string;
  bucket?: string | null;
  endpoint?: string | null;
};

function formatSize(bytes = 0) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function formatTime(iso?: string) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function fileKind(entry: Entry): { Icon: typeof File; tone: string } {
  const ext = entry.name.split('.').pop()?.toLowerCase() || '';
  const ct = entry.content_type || '';
  if (ct.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif'].includes(ext)) return { Icon: ImageIcon, tone: 'bg-pink-500/15 text-pink-500' };
  if (ct.startsWith('video/') || ['mp4', 'webm', 'mov'].includes(ext)) return { Icon: Film, tone: 'bg-violet-500/15 text-violet-500' };
  if (ct.startsWith('audio/') || ['mp3', 'wav', 'ogg'].includes(ext)) return { Icon: Music, tone: 'bg-amber-500/15 text-amber-500' };
  if (['html', 'htm'].includes(ext)) return { Icon: Globe, tone: 'bg-sky-500/15 text-sky-500' };
  if (['js', 'ts', 'jsx', 'tsx', 'css', 'json', 'py', 'md', 'xml', 'yml', 'yaml'].includes(ext)) return { Icon: Code2, tone: 'bg-emerald-500/15 text-emerald-500' };
  if (['zip', 'tar', 'gz', 'rar', '7z'].includes(ext)) return { Icon: Archive, tone: 'bg-orange-500/15 text-orange-500' };
  if (['pdf', 'doc', 'docx', 'txt', 'rtf', 'csv'].includes(ext)) return { Icon: FileText, tone: 'bg-rose-500/15 text-rose-500' };
  return { Icon: File, tone: 'bg-indigo-500/15 text-indigo-400' };
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    return true;
  }
}

export default function Storage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [path, setPath] = useState(searchParams.get('path') || '');
  const [folders, setFolders] = useState<Entry[]>([]);
  const [files, setFiles] = useState<Entry[]>([]);
  const [root, setRoot] = useState('');
  const [storageInfo, setStorageInfo] = useState<StorageInfo>({});
  const [stats, setStats] = useState<{ files: number; folders: number; size: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Entry[] | null>(null);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renameTarget, setRenameTarget] = useState<Entry | null>(null);
  const [renameName, setRenameName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<{ entry: Entry; folder: boolean } | null>(null);
  const [preview, setPreview] = useState<Entry | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const dragCounter = useRef(0);

  const load = useCallback(async (currentPath: string) => {
    setLoading(true);
    setError('');
    try {
      const [listRes, statsRes] = await Promise.all([
        fetch(`/api/storage?path=${encodeURIComponent(currentPath)}`),
        fetch('/api/storage/stats'),
      ]);
      if (!listRes.ok) throw new Error('Unable to load storage');
      const data = await listRes.json();
      setFolders(data.folders || []);
      setFiles(data.files || []);
      setRoot(data.root || '');
      setStorageInfo(data.storage || {});
      if (statsRes.ok) setStats(await statsRes.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load storage');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(path);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);

  useEffect(() => {
    if (!query.trim()) {
      setResults(null);
      return;
    }
    const timer = window.setTimeout(() => {
      fetch(`/api/storage/search?q=${encodeURIComponent(query.trim())}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { if (d) setResults(d.results || []); })
        .catch(() => setResults([]));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  const goTo = (next: string) => {
    setPath(next);
    setQuery('');
    setResults(null);
    if (next) setSearchParams({ path: next }, { replace: true });
    else setSearchParams({}, { replace: true });
  };

  const uploadFiles = async (list: FileList | File[]) => {
    const picked = Array.from(list);
    if (!picked.length) return;
    setUploading(true);
    setNotice('');
    setError('');
    // Preferred path: presigned PUT straight from the browser to the bucket
    // (bypasses the function's ~4.5 MB body limit entirely). Falls back to
    // the multipart endpoint when presigning is unavailable (local backend).
    const FUNCTION_LIMIT = 4_200_000;
    const DIRECT_LIMIT = 200 * 1024 * 1024;
    let uploaded = 0;
    const errors: string[] = [];
    const publishedUrls: string[] = [];
    const htmlTargets: string[] = [];
    try {
      for (let i = 0; i < picked.length; i += 1) {
        const file = picked[i];
        const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
        const targetRel = path ? `${path}/${rel}` : rel;
        setNotice(`Uploading ${i + 1} of ${picked.length}: ${rel}`);
        let done = false;
        let presignFailed = false;
        let presignStatus = 0;

        // 1) Direct-to-bucket presigned PUT.
        try {
          const ct = file.type || 'application/octet-stream';
          const presRes = await fetch(`/api/storage/presign?path=${encodeURIComponent(targetRel)}&content_type=${encodeURIComponent(ct)}`);
          const pres = presRes.ok ? await presRes.json().catch(() => ({})) : {};
          if (pres.url) {
            if (file.size > DIRECT_LIMIT) {
              errors.push(`“${rel}” is ${formatSize(file.size)} — over the 200 MB direct-upload limit.`);
              continue;
            }
            const putRes = await fetch(pres.url, { method: 'PUT', body: file, headers: { 'Content-Type': ct } });
            if (putRes.ok) {
              uploaded += 1;
              done = true;
              if (/\.(html?|htm)$/i.test(rel)) htmlTargets.push(targetRel);
            } else {
              presignFailed = true;
              presignStatus = putRes.status;
            }
          }
        } catch {
          // Presign unavailable (e.g. local backend) — fall through to POST.
        }
        if (done) continue;
        if (presignFailed && file.size > FUNCTION_LIMIT) {
          errors.push(`“${rel}”: bucket rejected the direct upload (HTTP ${presignStatus}). Check the HF keys in Vercel env.`);
          continue;
        }

        // 2) Fallback: multipart POST through the function (one file at a time).
        if (file.size > FUNCTION_LIMIT) {
          errors.push(`“${rel}” is ${formatSize(file.size)} — over the ~4.5 MB function limit and direct upload is unavailable.`);
          continue;
        }
        try {
          const form = new FormData();
          form.append('path', path);
          form.append('files', file);
          form.append('relative_paths', JSON.stringify([rel]));
          const res = await fetch('/api/storage/upload', { method: 'POST', body: form });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            const detail = data.detail || `Upload failed (HTTP ${res.status})`;
            errors.push(presignFailed
              ? `“${rel}”: bucket rejected the direct upload (HTTP ${presignStatus}) and the fallback failed (${detail}). Check the HF keys in Vercel env.`
              : `“${rel}”: ${detail}`);
            continue;
          }
          const first = (data.results || [])[0];
          if (first?.ok) {
            uploaded += 1;
            (data.published || []).forEach((p: { url: string }) => publishedUrls.push(`${window.location.origin}${p.url}`));
          }
          else errors.push(presignFailed
            ? `“${rel}”: bucket rejected the direct upload (HTTP ${presignStatus}); fallback error: ${first?.error || 'Storage returned an error'}`
            : `“${rel}”: ${first?.error || 'Storage returned an error'}`);
        } catch (err) {
          errors.push(`“${rel}”: ${err instanceof Error ? err.message : 'Upload failed'}`);
        }
      }
      // Direct-uploaded HTML: ask the server to publish it as a website
      // (once per html target, after all files in the batch have landed).
      for (const target of [...new Set(htmlTargets)]) {
        try {
          const apRes = await fetch('/api/storage/autopublish', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: target }),
          });
          const apData = await apRes.json().catch(() => ({}));
          (apData.published || []).forEach((p: { url: string }) => publishedUrls.push(`${window.location.origin}${p.url}`));
        } catch {
          // Non-fatal: the file is uploaded; publishing can be retried from Websites.
        }
      }
      const uniquePublished = [...new Set(publishedUrls)];
      const liveSuffix = uniquePublished.length ? ` • Website live: ${uniquePublished[0]}` : '';
      if (uploaded > 0 && errors.length === 0) setNotice(`Uploaded ${uploaded} file${uploaded === 1 ? '' : 's'}${liveSuffix}`);
      else if (uploaded > 0) setNotice(`Uploaded ${uploaded} file${uploaded === 1 ? '' : 's'} — ${errors.length} failed: ${errors[0]}${liveSuffix}`);
      else setError(`${errors[0] || 'Upload failed'}${liveSuffix}`);
      await load(path);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const createFolder = async () => {
    const name = newFolderName.trim().replace(/^\/+|\/+$/g, '');
    if (!name) return;
    const target = path ? `${path}/${name}` : name;
    const res = await fetch('/api/storage/folder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: target }),
    });
    if (res.ok) {
      setNewFolderOpen(false);
      setNewFolderName('');
      setNotice(`Folder “${name}” created`);
      await load(path);
    } else {
      setError('Could not create folder');
    }
  };

  const doRename = async () => {
    if (!renameTarget) return;
    const base = renameTarget.path.split('/').slice(0, -1).join('/');
    const name = renameName.trim().replace(/^\//, '');
    if (!name) return;
    const to = base ? `${base}/${name}` : name;
    const res = await fetch('/api/storage/rename', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: renameTarget.path, to }),
    });
    if (res.ok) {
      setRenameTarget(null);
      setNotice('Renamed');
      await load(path);
    } else {
      setError('Could not rename');
    }
  };

  const doDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch(`/api/storage?path=${encodeURIComponent(deleteTarget.entry.path)}`, { method: 'DELETE' });
    if (res.ok) {
      setDeleteTarget(null);
      setNotice(`Deleted “${deleteTarget.entry.name}”`);
      await load(path);
    } else {
      setError('Could not delete');
    }
  };

  const publicLink = (entry: Entry) => {
    // Root public link: /<username>/<path> — HTML renders as a website,
    // PNG/PDF/etc. open inline in the browser (no download, no login).
    if (root) {
      return `${window.location.origin}/${root}/${entry.path.split('/').map(encodeURIComponent).join('/')}`;
    }
    return `${window.location.origin}/api/storage/download?path=${encodeURIComponent(entry.path)}`;
  };

  const openEntry = (entry: Entry, folder: boolean) => {
    if (folder) {
      goTo(entry.path);
      return;
    }
    const ext = entry.name.split('.').pop()?.toLowerCase() || '';
    if (['html', 'htm', 'pdf'].includes(ext) || entry.content_type?.startsWith('image/')) {
      setPreview(entry);
    } else {
      window.location.href = `/api/storage/download?path=${encodeURIComponent(entry.path)}`;
    }
  };

  const segments = path ? path.split('/') : [];
  const shownFiles = results ?? files;
  const backendLabel = !storageInfo.backend
    ? 'Loading bucket…'
    : storageInfo.backend === 's3'
      ? `${storageInfo.bucket || 'S3 bucket'} · HF`
      : 'Local disk';

  const iconBtn = 'flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground';

  return (
    <div
      className="relative min-h-screen overflow-x-hidden bg-background pb-[calc(7.5rem+env(safe-area-inset-bottom))] text-foreground lg:ml-72 lg:pb-12"
      onDragEnter={(e) => { e.preventDefault(); dragCounter.current += 1; setDragging(true); }}
      onDragLeave={() => { dragCounter.current -= 1; if (dragCounter.current <= 0) { dragCounter.current = 0; setDragging(false); } }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        dragCounter.current = 0;
        setDragging(false);
        if (e.dataTransfer.files.length) uploadFiles(e.dataTransfer.files);
      }}
    >
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-primary/15 blur-[110px]" />
        <div className="absolute -bottom-24 left-1/4 h-72 w-72 rounded-full bg-indigo-500/10 blur-[110px]" />
      </div>

      {dragging && (
        <div className="pointer-events-none fixed inset-3 z-[120] flex items-center justify-center rounded-[32px] border-2 border-dashed border-primary/60 bg-primary/10 backdrop-blur-sm">
          <div className="text-center">
            <CloudUpload size={44} className="mx-auto text-primary" />
            <p className="mt-2 text-lg font-black">Drop to upload</p>
            <p className="text-sm text-muted-foreground">Files land in {path ? `/${path}` : 'your workspace root'}</p>
          </div>
        </div>
      )}

      <div className="relative mx-auto w-full max-w-6xl px-4 pt-8 sm:px-6 sm:pt-10 lg:px-10">
        {/* Header */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
              <Sparkles size={11} className="text-primary" />
              OpenHTML file manager
            </div>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Storage</h1>
            <p className="mt-1 truncate text-sm text-muted-foreground">
              {backendLabel}{storageInfo.endpoint ? ` · ${storageInfo.endpoint.replace(/^https?:\/\//, '')}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => load(path)} className="flex h-10 w-10 items-center justify-center rounded-2xl border border-border bg-card text-muted-foreground shadow-sm transition-all hover:text-foreground" title="Refresh">
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
            <button onClick={() => fileInputRef.current?.click()} className="inline-flex items-center gap-1.5 rounded-2xl border border-border bg-card px-3.5 py-2.5 text-xs font-bold shadow-sm transition-all hover:-translate-y-0.5">
              <Upload size={14} /> Upload file
            </button>
            <button onClick={() => folderInputRef.current?.click()} className="hidden items-center gap-1.5 rounded-2xl border border-border bg-card px-3.5 py-2.5 text-xs font-bold shadow-sm transition-all hover:-translate-y-0.5 sm:inline-flex">
              <FolderOpen size={14} /> Upload folder
            </button>
            <button onClick={() => setNewFolderOpen(true)} className="inline-flex items-center gap-1.5 rounded-2xl gradient-brand px-3.5 py-2.5 text-xs font-bold text-white shadow-glow transition-all hover:-translate-y-0.5">
              <FolderPlus size={14} /> New folder
            </button>
          </div>
        </div>

        <input ref={fileInputRef} type="file" multiple className="hidden" onChange={(e) => { if (e.target.files) uploadFiles(e.target.files); e.target.value = ''; }} />
        <input
          ref={(el) => { if (el) el.setAttribute('webkitdirectory', ''); }}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => { if (e.target.files) uploadFiles(e.target.files); e.target.value = ''; }}
        />

        {uploading && (
          <div className="mb-4 flex items-center gap-2 rounded-2xl border border-primary/25 bg-primary/10 px-4 py-3 text-sm font-semibold text-primary">
            <CloudUpload size={16} className="animate-pulse" /> Uploading to your bucket…
          </div>
        )}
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

        {/* Stats */}
        <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: 'Files', value: stats ? String(stats.files) : '—', icon: File, tile: 'bg-indigo-500/15 text-indigo-500' },
            { label: 'Folders', value: stats ? String(stats.folders) : '—', icon: Folder, tile: 'bg-amber-500/15 text-amber-500' },
            { label: 'Total size', value: stats ? formatSize(stats.size) : '—', icon: HardDrive, tile: 'bg-emerald-500/15 text-emerald-500' },
            { label: 'Backend', value: backendLabel, icon: Database, tile: 'bg-rose-500/15 text-rose-500' },
          ].map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.label} className="rounded-[22px] border border-border bg-card p-4 shadow-[var(--shadow-card)]">
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${s.tile}`}><Icon size={17} /></span>
                <div className="mt-2.5 truncate text-lg font-black leading-none tabular-nums">{s.value}</div>
                <div className="mt-1 text-[11px] font-semibold text-muted-foreground">{s.label}</div>
              </div>
            );
          })}
        </section>

        {/* Toolbar: breadcrumbs + search + view */}
        <div className="mb-4 flex flex-wrap items-center gap-2.5">
          <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto rounded-2xl border border-border bg-card px-2.5 py-2 shadow-sm">
            <button onClick={() => goTo('')} className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold transition-colors ${path === '' ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:text-foreground'}`}>
              <HardDrive size={13} /> {root || 'Workspace'}
            </button>
            {segments.map((seg, i) => (
              <span key={i} className="inline-flex shrink-0 items-center gap-1">
                <ChevronRight size={12} className="text-muted-foreground/60" />
                <button
                  onClick={() => goTo(segments.slice(0, i + 1).join('/'))}
                  className={`rounded-lg px-2 py-1 text-xs font-bold transition-colors ${i === segments.length - 1 ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  {seg}
                </button>
              </span>
            ))}
          </nav>
          <div className="relative w-full sm:w-64">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search all files…"
              className="w-full rounded-2xl border border-border bg-card py-2.5 pl-9 pr-8 text-sm shadow-sm outline-none transition-all placeholder:text-muted-foreground/60 focus:border-primary/40"
            />
            {query && (
              <button onClick={() => setQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"><X size={14} /></button>
            )}
          </div>
          <div className="flex rounded-2xl border border-border bg-card p-1 shadow-sm">
            <button onClick={() => setView('grid')} className={`flex h-8 w-9 items-center justify-center rounded-xl transition-colors ${view === 'grid' ? 'bg-secondary text-foreground' : 'text-muted-foreground'}`} title="Grid view"><LayoutGrid size={15} /></button>
            <button onClick={() => setView('list')} className={`flex h-8 w-9 items-center justify-center rounded-xl transition-colors ${view === 'list' ? 'bg-secondary text-foreground' : 'text-muted-foreground'}`} title="List view"><List size={15} /></button>
          </div>
        </div>

        {/* Content */}
        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {[1, 2, 3, 4, 5, 6].map((i) => <div key={i} className="h-36 animate-pulse rounded-[22px] border border-border bg-card" />)}
          </div>
        ) : results ? (
          results.length === 0 ? (
            <EmptyState query={query} onUpload={() => fileInputRef.current?.click()} />
          ) : (
            <div className="space-y-2">
              <p className="px-1 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{results.length} result{results.length === 1 ? '' : 's'} for “{query}”</p>
              {results.map((f) => <FileRow key={f.path} entry={f} onOpen={() => openEntry(f, false)} onView={() => window.open(publicLink(f), '_blank', 'noopener')} onCopy={() => { copyText(publicLink(f)); setNotice('Share link copied — anyone with it can view the file'); }} />)}
            </div>
          )
        ) : folders.length === 0 && files.length === 0 ? (
          <EmptyState onUpload={() => fileInputRef.current?.click()} onFolder={() => folderInputRef.current?.click()} />
        ) : view === 'list' ? (
          <div className="space-y-2">
            {folders.map((f) => (
              <EntryRow key={f.path} entry={f} folder onOpen={() => goTo(f.path)} onRename={() => { setRenameTarget(f); setRenameName(f.name); }} onDelete={() => setDeleteTarget({ entry: f, folder: true })} iconBtn={iconBtn} />
            ))}
            {files.map((f) => (
              <EntryRow key={f.path} entry={f} folder={false} onOpen={() => openEntry(f, false)} onView={() => window.open(publicLink(f), '_blank', 'noopener')} onDownload={() => { window.location.href = `/api/storage/download?path=${encodeURIComponent(f.path)}`; }} onCopy={() => { copyText(publicLink(f)); setNotice('Share link copied — anyone with it can view the file'); }} onRename={() => { setRenameTarget(f); setRenameName(f.name); }} onDelete={() => setDeleteTarget({ entry: f, folder: false })} iconBtn={iconBtn} />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {folders.map((f) => (
              <div key={f.path} className="group rounded-[22px] border border-border bg-card p-4 shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:border-primary/30">
                <button onClick={() => goTo(f.path)} className="block w-full text-left">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500 transition-transform group-hover:scale-105"><Folder size={22} /></span>
                  <div className="mt-3 truncate text-sm font-extrabold">{f.name}</div>
                  <div className="mt-0.5 text-[11px] font-medium text-muted-foreground">Folder</div>
                </button>
                <div className="mt-3 flex items-center gap-1 border-t border-border/70 pt-2.5">
                  <button className={iconBtn} title="Rename" onClick={() => { setRenameTarget(f); setRenameName(f.name); }}><Pencil size={14} /></button>
                  <button className={`${iconBtn} hover:bg-destructive/10 hover:text-destructive`} title="Delete" onClick={() => setDeleteTarget({ entry: f, folder: true })}><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
            {files.map((f) => {
              const { Icon, tone } = fileKind(f);
              return (
                <div key={f.path} className="group rounded-[22px] border border-border bg-card p-4 shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:border-primary/30">
                  <button onClick={() => openEntry(f, false)} className="block w-full text-left">
                    <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${tone} transition-transform group-hover:scale-105`}><Icon size={22} /></span>
                    <div className="mt-3 truncate text-sm font-extrabold">{f.name}</div>
                    <div className="mt-0.5 text-[11px] font-medium text-muted-foreground">{formatSize(f.size)} · {formatTime(f.last_modified)}</div>
                  </button>
                  <div className="mt-3 flex items-center gap-1 border-t border-border/70 pt-2.5">
                    <button className={iconBtn} title="View in browser (share link)" onClick={() => window.open(publicLink(f), '_blank', 'noopener')}><ExternalLink size={14} /></button>
                    <button className={iconBtn} title="Download" onClick={() => { window.location.href = `/api/storage/download?path=${encodeURIComponent(f.path)}`; }}><Download size={14} /></button>
                    <button className={iconBtn} title="Copy share link" onClick={() => { copyText(publicLink(f)); setNotice('Share link copied — anyone with it can view the file'); }}><Copy size={14} /></button>
                    <button className={iconBtn} title="Rename" onClick={() => { setRenameTarget(f); setRenameName(f.name); }}><Pencil size={14} /></button>
                    <button className={`${iconBtn} hover:bg-destructive/10 hover:text-destructive`} title="Delete" onClick={() => setDeleteTarget({ entry: f, folder: false })}><Trash2 size={14} /></button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="mt-6 flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground">
          <Sparkles size={12} className="text-primary" />
          Tip: put an <code className="rounded bg-secondary px-1 font-mono text-[10px]">index.html</code> in a folder under <code className="rounded bg-secondary px-1 font-mono text-[10px]">websites/</code> and it publishes instantly in the Websites tab.
        </p>
      </div>

      {/* New folder modal */}
      {newFolderOpen && (
        <Modal title="New folder" onClose={() => setNewFolderOpen(false)}>
          <label className="text-xs font-bold text-muted-foreground">Folder name{path ? ` (inside /${path})` : ''}</label>
          <input autoFocus value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && createFolder()} placeholder="e.g. project-assets" className="mt-2 w-full rounded-xl border border-border bg-secondary/50 px-3.5 py-2.5 text-sm outline-none focus:border-primary/40" />
          <div className="mt-5 flex gap-2">
            <button onClick={() => setNewFolderOpen(false)} className="flex-1 rounded-xl border border-border bg-secondary py-2.5 text-sm font-bold">Cancel</button>
            <button onClick={createFolder} className="flex-1 rounded-xl gradient-brand py-2.5 text-sm font-bold text-white shadow-glow">Create</button>
          </div>
        </Modal>
      )}

      {/* Rename modal */}
      {renameTarget && (
        <Modal title="Rename" onClose={() => setRenameTarget(null)}>
          <label className="text-xs font-bold text-muted-foreground">New name for “{renameTarget.name}”</label>
          <input autoFocus value={renameName} onChange={(e) => setRenameName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && doRename()} className="mt-2 w-full rounded-xl border border-border bg-secondary/50 px-3.5 py-2.5 text-sm outline-none focus:border-primary/40" />
          <div className="mt-5 flex gap-2">
            <button onClick={() => setRenameTarget(null)} className="flex-1 rounded-xl border border-border bg-secondary py-2.5 text-sm font-bold">Cancel</button>
            <button onClick={doRename} className="flex-1 rounded-xl gradient-brand py-2.5 text-sm font-bold text-white shadow-glow">Rename</button>
          </div>
        </Modal>
      )}

      {/* Delete modal */}
      {deleteTarget && (
        <Modal title="Delete?" onClose={() => setDeleteTarget(null)}>
          <p className="text-sm leading-relaxed text-muted-foreground">
            “{deleteTarget.entry.path}” {deleteTarget.folder ? 'and everything inside it ' : ''}will be permanently deleted from your bucket.
          </p>
          <div className="mt-5 flex gap-2">
            <button onClick={() => setDeleteTarget(null)} className="flex-1 rounded-xl border border-border bg-secondary py-2.5 text-sm font-bold">Keep it</button>
            <button onClick={doDelete} className="flex-1 rounded-xl bg-destructive py-2.5 text-sm font-bold text-white">Delete</button>
          </div>
        </Modal>
      )}

      {/* Preview modal */}
      {preview && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setPreview(null)}>
          <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-[26px] border border-border bg-card shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
              <div className="min-w-0 truncate text-sm font-extrabold">{preview.name}</div>
              <div className="flex items-center gap-1.5">
                <a href={`/api/storage/download?path=${encodeURIComponent(preview.path)}`} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground" title="Download"><Download size={15} /></a>
                <button onClick={() => setPreview(null)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"><X size={16} /></button>
              </div>
            </div>
            <div className="min-h-0 flex-1 bg-secondary/30">
              {preview.content_type?.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(preview.name.split('.').pop()?.toLowerCase() || '') ? (
                <img src={`/api/storage/download?inline=1&path=${encodeURIComponent(preview.path)}`} alt={preview.name} className="max-h-[74vh] w-full object-contain" />
              ) : preview.name.toLowerCase().endsWith('.pdf') || preview.content_type === 'application/pdf' ? (
                // Chrome refuses to render its PDF viewer inside a sandboxed
                // (opaque-origin) iframe — "This page has been blocked by
                // Chrome". PDFs get a plain same-origin frame instead.
                <iframe title={preview.name} className="h-[74vh] w-full bg-white" src={`/api/storage/download?inline=1&path=${encodeURIComponent(preview.path)}`} />
              ) : (
                <iframe title={preview.name} sandbox="allow-scripts" className="h-[74vh] w-full bg-white" src={`/api/storage/download?inline=1&path=${encodeURIComponent(preview.path)}`} />
              )}
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}

function FileRow({ entry, onOpen, onView, onCopy }: { entry: Entry; onOpen: () => void; onView?: () => void; onCopy: () => void }) {
  const { Icon, tone } = fileKind(entry);
  return (
    <button onClick={onOpen} className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-left shadow-sm transition-all hover:border-primary/30">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}><Icon size={16} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold">{entry.name}</span>
        <span className="block truncate text-[11px] text-muted-foreground">{entry.path}</span>
      </span>
      <span className="hidden shrink-0 text-[11px] font-medium text-muted-foreground sm:block">{formatSize(entry.size)}</span>
      {onView && <span role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); onView(); }} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground" title="View in browser (share link)"><ExternalLink size={14} /></span>}
      <span role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); onCopy(); }} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground" title="Copy share link"><Copy size={14} /></span>
    </button>
  );
}

function EntryRow({
  entry, folder, onOpen, onView, onDownload, onCopy, onRename, onDelete, iconBtn,
}: {
  entry: Entry;
  folder: boolean;
  onOpen: () => void;
  onView?: () => void;
  onDownload?: () => void;
  onCopy?: () => void;
  onRename: () => void;
  onDelete: () => void;
  iconBtn: string;
}) {
  const kind = folder ? { Icon: Folder, tone: 'bg-amber-500/15 text-amber-500' } : fileKind(entry);
  const Icon = kind.Icon;
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-2.5 shadow-sm transition-all hover:border-primary/30">
      <button onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${kind.tone}`}><Icon size={16} /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold">{entry.name}</span>
          <span className="block truncate text-[11px] text-muted-foreground">{folder ? 'Folder' : `${formatSize(entry.size)} · ${formatTime(entry.last_modified)}`}</span>
        </span>
        {folder ? <ChevronRight size={15} className="shrink-0 text-muted-foreground/70" /> : <Eye size={15} className="shrink-0 text-muted-foreground/70" />}
      </button>
      <div className="flex shrink-0 items-center gap-0.5">
        {!folder && onView && <button className={iconBtn} title="View in browser (share link)" onClick={onView}><ExternalLink size={14} /></button>}
        {!folder && onDownload && <button className={iconBtn} title="Download" onClick={onDownload}><Download size={14} /></button>}
        {!folder && onCopy && <button className={iconBtn} title="Copy share link" onClick={onCopy}><Copy size={14} /></button>}
        <button className={iconBtn} title="Rename" onClick={onRename}><Pencil size={14} /></button>
        <button className={`${iconBtn} hover:bg-destructive/10 hover:text-destructive`} title="Delete" onClick={onDelete}><Trash2 size={14} /></button>
      </div>
    </div>
  );
}

function EmptyState({ onUpload, onFolder, query }: { onUpload: () => void; onFolder?: () => void; query?: string }) {
  const Icon = query ? Search : CloudUpload;
  return (
    <div className="flex flex-col items-center justify-center rounded-[26px] border-2 border-dashed border-border bg-card/50 px-6 py-16 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl gradient-brand text-white shadow-glow"><Icon size={28} /></div>
      <h3 className="mt-4 text-lg font-black">{query ? `No files match “${query}”` : 'This folder is empty'}</h3>
      <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">
        {query ? 'Try a different search term.' : 'Upload files or a whole folder — or just drag and drop them anywhere on this page.'}
      </p>
      {!query && (
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button onClick={onUpload} className="inline-flex items-center gap-1.5 rounded-2xl gradient-brand px-4 py-2.5 text-xs font-bold text-white shadow-glow transition-all hover:-translate-y-0.5"><Upload size={14} /> Upload files</button>
          {onFolder && <button onClick={onFolder} className="inline-flex items-center gap-1.5 rounded-2xl border border-border bg-card px-4 py-2.5 text-xs font-bold shadow-sm transition-all hover:-translate-y-0.5"><FolderOpen size={14} /> Upload folder</button>}
        </div>
      )}
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div className="w-full max-w-sm rounded-[26px] border border-border bg-card p-6 shadow-2xl animate-[scaleIn_0.15s_cubic-bezier(0.16,1,0.3,1)]" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-black">{title}</h3>
          <button onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
