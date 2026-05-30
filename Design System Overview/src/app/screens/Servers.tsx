import { useEffect, useState } from 'react';
import {
  Server, Plus, RefreshCw, Trash2, Copy, Terminal, X,
  Cpu, HardDrive, MemoryStick, Globe, Clock, Activity,
  Container, Gauge, Network, ChevronRight,
} from 'lucide-react';
import BottomNav from '../components/BottomNav';

type ServerData = {
  id: number;
  hostname: string;
  token: string;
  cpu: number;
  ram: number;
  disk: number;
  last_heartbeat: string | null;
  created_at: string;
  is_online: boolean;
  ip: string;
  uptime: string;
  load_avg: string;
  os_info: string;
  docker_count: number;
  nginx_status: string;
  db_mysql: string;
  db_postgres: string;
  db_redis: string;
  bw_rx: number;
  bw_tx: number;
  latency: number;
  disk_growth: number;
  svc_count: number;
  proj_count: number;
};

function fmtBytes(bytes: number): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function usageColor(pct: number) {
  if (pct >= 90) return 'text-destructive';
  if (pct >= 70) return 'text-warning';
  return 'text-success';
}

function StatusBadge({ status }: { status: string }) {
  const active = status === 'active';
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${active ? 'bg-success/15 text-success' : 'bg-white/8 text-muted'}`}>
      {status || '—'}
    </span>
  );
}

function InfoRow({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 border-b border-white/5 last:border-0">
      <span className="text-sm text-muted">{label}</span>
      <span className="text-sm font-medium text-right max-w-[60%] truncate">{value || '—'}</span>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h4 className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted">{title}</h4>
      <div className="rounded-[16px] border border-white/8 bg-white/3 px-4">
        {children}
      </div>
    </div>
  );
}

function ServerDetailModal({ server, onClose, projects, projLoading, showProjects, onToggleProjects }: {
  server: ServerData;
  onClose: () => void;
  projects: {name:string;type:string}[];
  projLoading: boolean;
  showProjects: boolean;
  onToggleProjects: () => void;
}) {
  const lastSeen = server.last_heartbeat
    ? new Date(server.last_heartbeat).toLocaleString()
    : 'Never';

  return (
    <div className="fixed inset-0 z-[100] flex items-end bg-black/65" onClick={onClose}>
      <div
        className="w-full max-h-[92vh] overflow-y-auto rounded-t-[28px] border border-white/10 bg-card shadow-[0_-30px_80px_rgba(0,0,0,0.5)]"
        onClick={e => e.stopPropagation()}
      >
        {/* Sticky header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/8 bg-card px-5 py-4">
          <div className="flex items-center gap-3">
            <div className={`h-2.5 w-2.5 rounded-full ${server.is_online ? 'bg-success animate-pulse' : 'bg-destructive'}`} />
            <div>
              <h3 className="font-semibold leading-tight">{server.hostname}</h3>
              <p className="text-xs text-muted">{server.ip || 'IP unknown'}</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg bg-card-surface2 p-2">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {/* Core metrics */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'CPU', value: server.cpu, icon: Cpu },
              { label: 'RAM', value: server.ram, icon: MemoryStick },
              { label: 'Disk', value: server.disk, icon: HardDrive },
            ].map(({ label, value, icon: Icon }) => (
              <div key={label} className="rounded-[14px] border border-white/8 bg-white/4 p-3 text-center">
                <Icon size={16} className="mx-auto mb-1 text-muted" />
                <div className={`text-xl font-bold ${usageColor(value)}`}>{value ?? '—'}%</div>
                <div className="text-[10px] uppercase text-muted">{label}</div>
                <div className="mt-1.5 h-1 rounded-full bg-white/10">
                  <div
                    className={`h-1 rounded-full transition-all ${value >= 90 ? 'bg-destructive' : value >= 70 ? 'bg-warning' : 'bg-success'}`}
                    style={{ width: `${Math.min(value, 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Status row */}
          <div className="flex items-center gap-3 rounded-[14px] border border-white/8 bg-white/3 px-4 py-3">
            <div className={`flex h-9 w-9 items-center justify-center rounded-[10px] ${server.is_online ? 'bg-success/15' : 'bg-destructive/15'}`}>
              <Activity size={18} className={server.is_online ? 'text-success' : 'text-destructive'} />
            </div>
            <div className="flex-1">
              <div className={`font-medium ${server.is_online ? 'text-success' : 'text-destructive'}`}>
                {server.is_online ? 'Online' : 'Offline'}
              </div>
              <div className="text-xs text-muted">Last seen: {lastSeen}</div>
            </div>
          </div>

          {/* System Info */}
          <Section title="System">
            <InfoRow label="OS" value={server.os_info} />
            <InfoRow label="Uptime" value={server.uptime} />
            <InfoRow label="Load Avg (1/5/15m)" value={server.load_avg} />
            <InfoRow label="IP Address" value={server.ip} />
          </Section>

          {/* Services */}
          <Section title="Services">
            <div className="flex items-center justify-between py-2.5 border-b border-white/5">
              <span className="text-sm text-muted">Nginx</span>
              <StatusBadge status={server.nginx_status} />
            </div>
            <div className="flex items-center justify-between py-2.5 border-b border-white/5">
              <span className="text-sm text-muted">MySQL</span>
              <StatusBadge status={server.db_mysql} />
            </div>
            <div className="flex items-center justify-between py-2.5 border-b border-white/5">
              <span className="text-sm text-muted">PostgreSQL</span>
              <StatusBadge status={server.db_postgres} />
            </div>
            <div className="flex items-center justify-between py-2.5 border-b border-white/5">
              <span className="text-sm text-muted">Redis</span>
              <StatusBadge status={server.db_redis} />
            </div>
            <InfoRow label="Docker Containers" value={server.docker_count ?? 0} />
            <InfoRow label="Running Services" value={server.svc_count ?? 0} />
            <button
              onClick={onToggleProjects}
              className="flex w-full items-center justify-between py-2.5 border-b border-white/5 last:border-0"
            >
              <span className="text-sm text-muted">Projects (/var/www)</span>
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">{server.proj_count ?? 0}</span>
                <ChevronRight size={14} className={`text-muted transition-transform ${showProjects ? 'rotate-90' : ''}`} />
              </div>
            </button>
            {showProjects && (
              <div className="py-2 space-y-1.5">
                {projLoading && <div className="text-xs text-muted py-2 text-center">Loading...</div>}
                {!projLoading && projects.length === 0 && <div className="text-xs text-muted py-2 text-center">No projects found</div>}
                {!projLoading && projects.map((p, i) => {
                  const typeColors: Record<string, string> = {
                    django: 'bg-green-500/20 text-green-400',
                    python: 'bg-blue-500/20 text-blue-400',
                    docker: 'bg-cyan-500/20 text-cyan-400',
                    node: 'bg-yellow-500/20 text-yellow-400',
                    php: 'bg-purple-500/20 text-purple-400',
                    go: 'bg-teal-500/20 text-teal-400',
                    ruby: 'bg-red-500/20 text-red-400',
                    unknown: 'bg-white/10 text-muted',
                  };
                  return (
                    <div key={i} className="flex items-center justify-between rounded-[10px] bg-white/3 px-3 py-2">
                      <span className="text-sm font-medium truncate mr-2">{p.name}</span>
                      <span className={`flex-shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${typeColors[p.type] || typeColors.unknown}`}>
                        {p.type}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </Section>

          {/* Network */}
          <Section title="Network">
            <InfoRow label="Bandwidth In" value={`${fmtBytes(server.bw_rx)}/s`} />
            <InfoRow label="Bandwidth Out" value={`${fmtBytes(server.bw_tx)}/s`} />
            <InfoRow label="Latency (8.8.8.8)" value={`${server.latency ?? 0} ms`} />
          </Section>

          {/* Storage */}
          <Section title="Storage">
            <InfoRow label="Disk Usage" value={`${server.disk ?? 0}%`} />
            <InfoRow label="Disk Growth" value={`${fmtBytes((server.disk_growth ?? 0) * 1024)}/30s`} />
          </Section>

          <div className="pb-2 text-center text-xs text-muted">
            Added {new Date(server.created_at).toLocaleDateString()}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Servers() {
  const [servers, setServers] = useState<ServerData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [hostname, setHostname] = useState('');
  const [saving, setSaving] = useState(false);
  const [newServerResult, setNewServerResult] = useState<{ id: number; token: string } | null>(null);
  const [selectedServer, setSelectedServer] = useState<ServerData | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ServerData | null>(null);
  const [modalProjects, setModalProjects] = useState<{name:string;type:string}[]>([]);
  const [modalProjLoading, setModalProjLoading] = useState(false);
  const [showProjects, setShowProjects] = useState(false);

  const loadServers = async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      const res = await fetch('/api/servers');
      if (!res.ok) throw new Error('Failed to load servers');
      const data = await res.json();
      const list = Array.isArray(data) ? data : [];
      setServers(list);
      if (selectedServer) {
        const updated = list.find((s: ServerData) => s.id === selectedServer.id);
        if (updated) setSelectedServer(updated);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load servers');
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadServers();
    const interval = window.setInterval(() => loadServers(false), 15000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!selectedServer) { setModalProjects([]); setShowProjects(false); return; }
    setModalProjLoading(true);
    fetch(`/api/servers/${selectedServer.id}/projects`)
      .then(r => r.ok ? r.json() : [])
      .then(d => { setModalProjects(Array.isArray(d) ? d : []); setModalProjLoading(false); })
      .catch(() => setModalProjLoading(false));
  }, [selectedServer?.id]);

  const addServer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hostname.trim()) return;
    setSaving(true);
    try {
      const res = await fetch('/api/servers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hostname: hostname.trim() }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Failed to add server');
      setNewServerResult({ id: data.id, token: data.token });
      setHostname('');
      loadServers(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add server');
    } finally {
      setSaving(false);
    }
  };

  const deleteServer = async (id: number) => {
    await fetch(`/api/servers/${id}`, { method: 'DELETE' });
    if (selectedServer?.id === id) setSelectedServer(null);
    setDeleteTarget(null);
    loadServers(false);
  };

  const regenerateToken = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    if (!window.confirm('Regenerate token? The old token will stop working immediately.')) return;
    try {
      const res = await fetch(`/api/servers/${id}/token`, { method: 'POST' });
      const data = await res.json();
      if (data.ok) setNewServerResult({ id, token: data.token });
    } catch {}
  };

  const copyToClipboard = async (text: string) => {
    try { await navigator.clipboard.writeText(text); } catch {}
  };

  const onlineCount = servers.filter((s) => s.is_online).length;

  return (
    <div className="min-h-screen bg-background pb-32 md:pb-8 md:ml-64 text-foreground">
      {/* Header */}
      <div className="px-5 pt-12 md:pt-8 pb-3 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black tracking-tight">Servers</h1>
          <p className="text-xs text-muted-foreground mt-0.5">{onlineCount}/{servers.length} online</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => loadServers()} className="flex h-9 w-9 items-center justify-center rounded-xl bg-card border border-border text-muted-foreground hover:text-foreground transition-all">
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
          <button onClick={() => { setShowAdd(true); setNewServerResult(null); }} className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Plus size={18} />
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="px-5 pb-3">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-[16px] bg-card border border-border p-3.5">
            <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Total</div>
            <div className="mt-1 text-xl font-black tabular-nums">{servers.length}</div>
          </div>
          <div className="rounded-[16px] bg-card border border-border p-3.5">
            <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Online</div>
            <div className="mt-1 text-xl font-black tabular-nums text-success">{onlineCount}</div>
          </div>
        </div>
      </div>

      {error && (
        <div className="mx-5 rounded-[16px] bg-destructive/8 border border-destructive/20 p-4 text-sm font-medium text-destructive mb-3">
          {error}
        </div>
      )}

      {loading && (
        <div className="px-5 space-y-3">
          {[1,2,3].map(i => <div key={i} className="h-[140px] rounded-[20px] bg-card border border-border animate-pulse" />)}
        </div>
      )}

      {!loading && !error && (
        <div className="px-5 space-y-3">
          {servers.map((s, i) => (
            <div
              key={s.id}
              onClick={() => setSelectedServer(s)}
              className="cursor-pointer rounded-[20px] bg-card border border-border p-4 transition-all duration-200 hover:border-foreground/15 hover:shadow-sm"
              style={{ animation: `slideUp 0.35s cubic-bezier(0.16,1,0.3,1) ${i * 0.04}s both` }}
            >
              <div className="flex items-start gap-3.5">
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${s.is_online ? 'bg-success/12 text-success' : 'bg-destructive/12 text-destructive'}`}>
                  <Server size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-sm font-semibold text-foreground truncate">{s.hostname}</span>
                    <div className={`h-2 w-2 shrink-0 rounded-full ${s.is_online ? 'bg-success' : 'bg-destructive'}`} />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-[11px] font-medium ${s.is_online ? 'text-success' : 'text-destructive'}`}>
                      {s.is_online ? 'Online' : 'Offline'}
                    </span>
                    {s.ip && <span className="text-[11px] text-muted-foreground">· {s.ip}</span>}
                    {s.last_heartbeat && (
                      <span className="text-[11px] text-muted-foreground">· {new Date(s.last_heartbeat).toLocaleTimeString()}</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                  <button onClick={(e) => regenerateToken(e, s.id)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-border/60 text-muted-foreground hover:text-foreground transition-all">
                    <Copy size={13} />
                  </button>
                  <button onClick={(e) => { e.stopPropagation(); setDeleteTarget(s); }} className="flex h-8 w-8 items-center justify-center rounded-lg border border-border/60 text-muted-foreground hover:text-destructive hover:border-destructive/30 transition-all">
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 mt-3">
                <div className="rounded-[12px] bg-secondary px-3 py-2 text-center">
                  <div className={`text-sm font-semibold tabular-nums ${usageColor(s.cpu)}`}>{s.cpu ?? '—'}%</div>
                  <div className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider mt-0.5">CPU</div>
                </div>
                <div className="rounded-[12px] bg-secondary px-3 py-2 text-center">
                  <div className={`text-sm font-semibold tabular-nums ${usageColor(s.ram)}`}>{s.ram ?? '—'}%</div>
                  <div className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider mt-0.5">RAM</div>
                </div>
                <div className="rounded-[12px] bg-secondary px-3 py-2 text-center">
                  <div className={`text-sm font-semibold tabular-nums ${usageColor(s.disk)}`}>{s.disk ?? '—'}%</div>
                  <div className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider mt-0.5">DISK</div>
                </div>
              </div>

              {(s.uptime || s.os_info) && (
                <div className="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground">
                  {s.uptime && <span className="truncate">{s.uptime}</span>}
                  {s.os_info && <span className="truncate">· {s.os_info}</span>}
                  <ChevronRight size={12} className="ml-auto shrink-0" />
                </div>
              )}
            </div>
          ))}

          {servers.length === 0 && (
            <div className="rounded-[20px] border-2 border-dashed border-border bg-card/50 p-12 text-center">
              <Server size={32} className="mx-auto text-muted-foreground/40 mb-3" />
              <h3 className="text-base font-bold text-foreground mb-1">No servers yet</h3>
              <p className="text-xs text-muted-foreground mb-5 max-w-xs mx-auto">
                Add a server to get the install command and start monitoring
              </p>
              <button onClick={() => { setShowAdd(true); setNewServerResult(null); }} className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm">
                <Plus size={15} /> Add server
              </button>
            </div>
          )}
        </div>
      )}

      {/* Server detail modal */}
      {selectedServer && (
        <ServerDetailModal
          server={selectedServer}
          onClose={() => setSelectedServer(null)}
          projects={modalProjects}
          projLoading={modalProjLoading}
          showProjects={showProjects}
          onToggleProjects={() => setShowProjects(v => !v)}
        />
      )}

      {showAdd && !newServerResult && (
        <div className="fixed inset-0 z-[100] flex items-end bg-black/60 sm:items-center sm:justify-center" onClick={() => setShowAdd(false)}>
          <div
            className="w-full rounded-t-[28px] border border-white/10 bg-card p-6 shadow-[0_-30px_80px_rgba(0,0,0,0.45)] sm:max-w-md sm:rounded-[28px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-medium">Add Server</h3>
              <button onClick={() => setShowAdd(false)} className="rounded-lg bg-card-surface2 p-2">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={addServer} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs text-muted">Hostname *</label>
                <input
                  type="text"
                  value={hostname}
                  onChange={(e) => setHostname(e.target.value)}
                  placeholder="e.g. my-vps-1"
                  className="w-full rounded-[12px] border border-white/10 bg-card-surface2 px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary/50"
                />
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="flex-1 rounded-[12px] border border-white/10 bg-card-surface2 py-2.5 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || !hostname.trim()}
                  className="flex-1 rounded-[12px] bg-primary py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-60"
                >
                  {saving ? 'Creating...' : 'Generate Token'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {newServerResult && (
        <div className="fixed inset-0 z-[100] flex items-end bg-black/60 sm:items-center sm:justify-center" onClick={() => { setShowAdd(false); setNewServerResult(null); }}>
          <div
            className="w-full rounded-t-[28px] border border-white/10 bg-card p-6 shadow-[0_-30px_80px_rgba(0,0,0,0.45)] sm:max-w-md sm:rounded-[28px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-medium">Server Added</h3>
              <button onClick={() => { setShowAdd(false); setNewServerResult(null); }} className="rounded-lg bg-card-surface2 p-2">
                <X size={18} />
              </button>
            </div>
            <div className="space-y-4">
              <div className="rounded-[16px] border border-success/30 bg-success/10 p-4 text-center">
                <div className="mb-2 text-3xl">✅</div>
                <p className="text-sm font-medium text-success">Server created successfully!</p>
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted">API Token (save this — it won't be shown again)</label>
                <div className="flex items-center gap-2">
                  <code className="flex-1 truncate rounded-[10px] bg-card-surface2 px-3 py-2 text-xs font-mono text-foreground">
                    {newServerResult.token}
                  </code>
                  <button
                    onClick={() => copyToClipboard(newServerResult.token)}
                    className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-primary/10 text-primary hover:bg-primary/20"
                    title="Copy token"
                  >
                    <Copy size={16} />
                  </button>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted">Install command (run on your VPS)</label>
                <div className="flex items-center gap-2">
                  <code className="flex-1 truncate rounded-[10px] bg-card-surface2 px-3 py-2 text-xs font-mono text-foreground">
                    curl -sSL https://opentrack-manager.hf.space/install.sh | bash -s {newServerResult.token}
                  </code>
                  <button
                    onClick={() => copyToClipboard(`curl -sSL https://opentrack-manager.hf.space/install.sh | bash -s ${newServerResult.token}`)}
                    className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-primary/10 text-primary hover:bg-primary/20"
                    title="Copy command"
                  >
                    <Terminal size={16} />
                  </button>
                </div>
              </div>
              <button
                onClick={() => { setShowAdd(false); setNewServerResult(null); }}
                className="w-full rounded-[12px] bg-primary py-2.5 text-sm font-medium text-primary-foreground"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[200] flex items-end bg-black/60 sm:items-center sm:justify-center" onClick={() => setDeleteTarget(null)}>
          <div
            className="w-full rounded-t-[28px] border border-white/10 bg-card p-6 shadow-[0_-30px_80px_rgba(0,0,0,0.45)] sm:max-w-md sm:rounded-[28px]"
            onClick={e => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start gap-3">
              <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-[14px] bg-destructive/15">
                <Trash2 size={20} className="text-destructive" />
              </div>
              <div>
                <h3 className="font-semibold text-foreground">Delete "{deleteTarget.hostname}"?</h3>
                <p className="mt-0.5 text-sm text-muted">
                  This removes the server from your dashboard. The monitoring agent will automatically stop on its next heartbeat.
                </p>
              </div>
            </div>

            <div className="mb-5 rounded-[14px] border border-white/8 bg-white/4 px-4 py-3">
              <p className="text-[11px] text-muted mb-2 font-medium uppercase tracking-wide">Manual uninstall (if needed)</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 truncate text-xs font-mono text-foreground">
                  systemctl stop opentrack-agent && systemctl disable opentrack-agent
                </code>
                <button
                  onClick={() => copyToClipboard('systemctl stop opentrack-agent && systemctl disable opentrack-agent && rm -f /etc/systemd/system/opentrack-agent.service')}
                  className="flex-shrink-0 flex h-8 w-8 items-center justify-center rounded-[10px] bg-primary/10 text-primary"
                >
                  <Copy size={14} />
                </button>
              </div>
            </div>

            <div className="flex gap-3">
              <button onClick={() => setDeleteTarget(null)} className="flex-1 rounded-[14px] border border-white/10 bg-white/5 py-2.5 text-sm font-medium">
                Cancel
              </button>
              <button onClick={() => deleteServer(deleteTarget.id)} className="flex-1 rounded-[14px] bg-destructive py-2.5 text-sm font-semibold text-white">
                Delete server
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
