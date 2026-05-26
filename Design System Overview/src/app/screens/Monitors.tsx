import { useEffect, useMemo, useState } from 'react';
import { Edit2, Globe, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import BottomNav from '../components/BottomNav';

type Monitor = {
  id: number;
  name?: string;
  url?: string;
  status?: string;
  uptime?: string | number;
  ssl_expiration?: string | number;
  response_time?: string | number;
  is_public?: boolean;
  type?: string;
  interval?: number;
};

const EMPTY_FORM = { name: '', url: '', type: 'http', interval: 60 };

export default function Monitors() {
  const [filter, setFilter] = useState('all');
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editMonitor, setEditMonitor] = useState<Monitor | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const loadMonitors = async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      const response = await fetch('/api/monitors');
      if (!response.ok) throw new Error('Unable to load monitors');
      const data = await response.json();
      setMonitors(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load monitors');
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadMonitors();
    const interval = window.setInterval(() => loadMonitors(false), 30000);
    return () => window.clearInterval(interval);
  }, []);

  const enriched = useMemo(() => {
    return monitors.map((monitor) => {
      const isDown = (monitor.status || '').toLowerCase() === 'down';
      const ssl = monitor.ssl_expiration != null ? `${monitor.ssl_expiration}d` : '—';
      const ping = monitor.response_time != null ? `${monitor.response_time}ms` : (isDown ? 'N/A' : '—');
      const uptime = monitor.uptime != null ? `${monitor.uptime}%` : '—';
      return {
        ...monitor,
        isDown,
        ssl,
        ping,
        uptime,
        favicon: monitor.name?.[0]?.toUpperCase() || '🌐',
      };
    });
  }, [monitors]);

  const filteredMonitors = enriched.filter((m) => {
    if (filter === 'all') return true;
    return (m.status || '').toLowerCase() === filter;
  });

  const upCount = monitors.filter((m) => (m.status || '').toLowerCase() === 'up').length;
  const downCount = monitors.filter((m) => (m.status || '').toLowerCase() === 'down').length;

  const openAdd = () => {
    setEditMonitor(null);
    setForm(EMPTY_FORM);
    setSaveError('');
    setShowModal(true);
  };

  const openEdit = (monitor: Monitor) => {
    setEditMonitor(monitor);
    setForm({
      name: monitor.name || '',
      url: monitor.url || '',
      type: monitor.type || 'http',
      interval: monitor.interval || 60,
    });
    setSaveError('');
    setShowModal(true);
  };

  const saveMonitor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.url.trim()) { setSaveError('URL is required'); return; }
    setSaveError('');
    setSaving(true);
    try {
      const url = editMonitor ? `/api/monitors/${editMonitor.id}` : '/api/monitors';
      const method = editMonitor ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || 'Failed to save');
      }
      setShowModal(false);
      loadMonitors(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const deleteMonitor = async (id: number, name?: string) => {
    if (!window.confirm(`Delete "${name || 'this monitor'}"? This cannot be undone.`)) return;
    await fetch(`/api/monitors/${id}`, { method: 'DELETE' });
    loadMonitors(false);
  };

  return (
    <div className="min-h-screen bg-background pb-[calc(9rem+env(safe-area-inset-bottom))] text-foreground">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-20 top-12 h-72 w-72 rounded-full bg-violet-500/10 blur-3xl" />
        <div className="absolute right-[-6rem] top-32 h-80 w-80 rounded-full bg-cyan-400/10 blur-3xl" />
      </div>

      <div className="relative z-10 space-y-6 p-4 sm:p-6">
        <section className="rounded-[28px] border border-white/10 bg-card/80 p-5 shadow-[0_18px_40px_rgba(0,0,0,0.18)]">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold text-foreground">Monitors</h1>
              <p className="text-sm text-muted">Live uptime checks from the backend.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => loadMonitors()}
                className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-card-surface2 transition-transform active:scale-95"
              >
                <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
              </button>
              <button
                onClick={openAdd}
                className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-primary text-primary-foreground shadow-[0_0_24px_rgba(139,92,246,0.28)] transition-transform active:scale-95"
              >
                <Plus size={20} />
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3">
            <div className="rounded-[16px] border border-white/10 bg-white/5 p-3">
              <div className="text-xs uppercase tracking-[0.2em] text-muted">Total</div>
              <div className="mt-2 text-2xl font-semibold">{monitors.length}</div>
            </div>
            <div className="rounded-[16px] border border-white/10 bg-white/5 p-3">
              <div className="text-xs uppercase tracking-[0.2em] text-muted">Up</div>
              <div className="mt-2 text-2xl font-semibold text-success">{upCount}</div>
            </div>
            <div className="rounded-[16px] border border-white/10 bg-white/5 p-3">
              <div className="text-xs uppercase tracking-[0.2em] text-muted">Down</div>
              <div className={`mt-2 text-2xl font-semibold ${downCount > 0 ? 'text-destructive' : 'text-muted'}`}>{downCount}</div>
            </div>
          </div>
        </section>

        <div className="flex gap-2">
          {['all', 'up', 'down'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-[10px] px-4 py-2 text-sm font-medium capitalize transition-colors ${
                filter === f ? 'bg-primary text-primary-foreground' : 'bg-card-surface2 text-muted'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        {loading && <div className="rounded-[18px] border border-white/10 bg-card/75 p-6 text-muted">Loading monitors...</div>}
        {error && !loading && <div className="rounded-[18px] border border-destructive/30 bg-destructive/10 p-6 text-destructive">{error}</div>}

        {!loading && !error && (
          <div className="space-y-3">
            {filteredMonitors.map((monitor, index) => (
              <div
                key={monitor.id}
                className={`animate-[slideUp_0.45s_ease-out] rounded-[18px] p-4 shadow-[0_14px_36px_rgba(0,0,0,0.18)] transition-all duration-300 ${
                  monitor.isDown ? 'border border-destructive/40 bg-destructive/10' : 'border border-white/8 bg-card'
                }`}
                style={{ animationDelay: `${index * 0.04}s` }}
              >
                <div className="mb-3 flex items-start gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-card-surface2 text-lg font-semibold">
                    {monitor.favicon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center gap-2">
                      <span className="truncate font-medium text-foreground">{monitor.name || monitor.url || `Monitor ${monitor.id}`}</span>
                      <Globe size={14} className="text-muted flex-shrink-0" />
                    </div>
                    <div className="flex items-center gap-2">
                      <div className={`h-2 w-2 rounded-full ${monitor.isDown ? 'bg-destructive' : 'bg-success animate-pulse'}`} />
                      <span className={`text-xs font-medium ${monitor.isDown ? 'text-destructive' : 'text-success'}`}>
                        {(monitor.status || 'unknown').toUpperCase()}
                      </span>
                      {monitor.url && <span className="truncate text-xs text-muted">{monitor.url}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      onClick={() => openEdit(monitor)}
                      className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-white/5 transition-colors hover:bg-primary/10"
                      title="Edit"
                    >
                      <Edit2 size={14} className="text-muted" />
                    </button>
                    <button
                      onClick={() => deleteMonitor(monitor.id, monitor.name)}
                      className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-white/5 transition-colors hover:bg-destructive/10"
                      title="Delete"
                    >
                      <Trash2 size={14} className="text-destructive" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className={`rounded-[12px] px-3 py-2 text-center ${monitor.uptime === '—' ? 'bg-white/5 text-muted' : parseFloat(monitor.uptime) >= 99 ? 'bg-success/20 text-success' : 'bg-warning/20 text-warning'}`}>
                    <div className="text-xs font-medium">{monitor.uptime}</div>
                    <div className="text-[10px] opacity-70">Uptime</div>
                  </div>
                  <div className={`rounded-[12px] px-3 py-2 text-center ${monitor.ssl === '—' ? 'bg-white/5 text-muted' : parseInt(monitor.ssl, 10) > 30 ? 'bg-success/20 text-success' : 'bg-destructive/20 text-destructive'}`}>
                    <div className="text-xs font-medium">{monitor.ssl}</div>
                    <div className="text-[10px] opacity-70">SSL</div>
                  </div>
                  <div className={`rounded-[12px] px-3 py-2 text-center ${monitor.ping === 'N/A' || monitor.ping === '—' ? 'bg-white/5 text-muted' : parseInt(monitor.ping, 10) > 300 ? 'bg-destructive/20 text-destructive' : parseInt(monitor.ping, 10) > 100 ? 'bg-warning/20 text-warning' : 'bg-success/20 text-success'}`}>
                    <div className="text-xs font-medium">{monitor.ping}</div>
                    <div className="text-[10px] opacity-70">Ping</div>
                  </div>
                </div>
              </div>
            ))}

            {filteredMonitors.length === 0 && (
              <div className="rounded-[24px] border border-white/10 bg-card/75 p-8 text-center">
                <Globe size={36} className="text-muted mx-auto mb-3" />
                <h2 className="font-semibold text-lg mb-1">No monitors found</h2>
                <p className="text-sm text-muted mb-4">
                  {monitors.length === 0 ? 'Add your first URL to start monitoring uptime.' : 'No monitors match the current filter.'}
                </p>
                {monitors.length === 0 && (
                  <button
                    onClick={openAdd}
                    className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground"
                  >
                    <Plus size={16} /> Add monitor
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Add / Edit modal */}
      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-end bg-black/60 sm:items-center sm:justify-center" onClick={() => setShowModal(false)}>
          <div
            className="w-full rounded-t-[28px] border border-white/10 bg-card p-6 shadow-[0_-30px_80px_rgba(0,0,0,0.45)] sm:max-w-md sm:rounded-[28px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-medium">{editMonitor ? 'Edit Monitor' : 'Add Monitor'}</h3>
              <button onClick={() => setShowModal(false)} className="rounded-lg bg-card-surface2 p-2">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={saveMonitor} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs text-muted">URL *</label>
                <input
                  type="text"
                  value={form.url}
                  onChange={(e) => setForm({ ...form, url: e.target.value })}
                  placeholder="https://example.com"
                  className="w-full rounded-[12px] border border-white/10 bg-card-surface2 px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary/50"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted">Name</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="My Service"
                  className="w-full rounded-[12px] border border-white/10 bg-card-surface2 px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary/50"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-muted">Type</label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                    className="w-full rounded-[12px] border border-white/10 bg-card-surface2 px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary/50"
                  >
                    <option value="http">HTTP</option>
                    <option value="ping">Ping</option>
                    <option value="tcp">TCP</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted">Interval (seconds)</label>
                  <select
                    value={form.interval}
                    onChange={(e) => setForm({ ...form, interval: Number(e.target.value) })}
                    className="w-full rounded-[12px] border border-white/10 bg-card-surface2 px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary/50"
                  >
                    <option value={30}>30s</option>
                    <option value={60}>60s</option>
                    <option value={120}>2m</option>
                    <option value={300}>5m</option>
                  </select>
                </div>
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
                  {saving ? 'Saving...' : editMonitor ? 'Save Changes' : 'Add Monitor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
