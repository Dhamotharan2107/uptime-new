import { useEffect, useMemo, useState } from 'react';
import { Edit2, Globe, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { PieChart, Pie, Cell, Tooltip } from 'recharts';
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
    <div className="min-h-screen bg-background pb-32 md:pb-8 md:ml-64 text-foreground">
      {/* Header */}
      <div className="px-5 pt-12 md:pt-8 pb-3 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black tracking-tight">Monitors</h1>
          <p className="text-xs text-muted-foreground mt-0.5">{monitors.length} monitor{monitors.length !== 1 ? 's' : ''} tracked</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => loadMonitors()} className="flex h-9 w-9 items-center justify-center rounded-xl bg-card border border-border text-muted-foreground hover:text-foreground transition-all">
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
          <button onClick={openAdd} className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Plus size={18} />
          </button>
        </div>
      </div>

      {/* Summary cards */}
      {!loading && (
        <div className="px-5 pb-3">
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'Total', value: monitors.length, color: 'text-foreground' },
              { label: 'Up', value: upCount, color: 'text-success' },
              { label: 'Down', value: downCount, color: downCount > 0 ? 'text-destructive' : 'text-muted-foreground' }
            ].map((stat) => (
              <div key={stat.label} className="rounded-[16px] bg-card border border-border p-3.5 text-center">
                <div className={`text-xl font-black tabular-nums ${stat.color}`}>{stat.value}</div>
                <div className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider mt-0.5">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter chips */}
      <div className="px-5 pb-3">
        <div className="flex gap-2 overflow-x-auto scrollbar-hide">
          {['all', 'up', 'down'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize transition-all flex-shrink-0 ${
                filter === f 
                  ? 'bg-primary text-primary-foreground shadow-sm' 
                  : 'bg-card border border-border text-muted-foreground hover:text-foreground hover:border-foreground/20'
              }`}
            >
              {f === 'up' && '✓ '}{f === 'down' && '✗ '}{f}
              {f === 'all' && ` (${filteredMonitors.length})`}
              {f === 'up' && ` (${upCount})`}
              {f === 'down' && ` (${downCount})`}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="px-5 space-y-3">
          {[1,2,3].map(i => <div key={i} className="h-[120px] rounded-[20px] bg-card border border-border animate-pulse" />)}
        </div>
      )}
      {error && !loading && <div className="mx-5 rounded-[16px] bg-destructive/8 border border-destructive/20 p-4 text-sm font-medium text-destructive">{error}</div>}

      {!loading && !error && (
        <div className="px-5 space-y-3">
          {filteredMonitors.map((monitor, index) => (
            <div
              key={monitor.id}
              className={`group relative rounded-[20px] border p-4 transition-all hover:shadow-sm ${
                monitor.isDown ? 'bg-red-500/5 border-red-500/15' : 'bg-card border-border'
              }`}
              style={{ animation: `slideUp 0.35s cubic-bezier(0.16,1,0.3,1) ${index * 0.04}s both` }}
            >
              <div className="flex items-start gap-3.5">
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-base font-bold ${
                  monitor.isDown ? 'bg-red-500/15 text-red-500' : 'bg-primary/10 text-primary'
                }`}>
                  <Globe size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-sm font-semibold text-foreground truncate">{monitor.name || monitor.url || `Monitor ${monitor.id}`}</span>
                    <div className={`h-2 w-2 shrink-0 rounded-full ${monitor.isDown ? 'bg-destructive' : 'bg-success'}`} />
                  </div>
                  {monitor.url && <div className="text-[11px] text-muted-foreground truncate">{monitor.url}</div>}
                  <div className="flex items-center gap-3 mt-2">
                    <span className={`text-[10px] font-semibold uppercase tracking-wider ${monitor.isDown ? 'text-destructive' : 'text-success'}`}>
                      {monitor.status || 'unknown'}
                    </span>
                    {monitor.response_time != null && (
                      <span className="text-[10px] text-muted-foreground font-mono">{monitor.response_time}ms</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button onClick={() => openEdit(monitor)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-card border border-border/60 transition-all">
                    <Edit2 size={13} />
                  </button>
                  <button onClick={() => deleteMonitor(monitor.id, monitor.name)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 border border-border/60 transition-all">
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </div>
          ))}

          {filteredMonitors.length === 0 && (
            <div className="rounded-[20px] border-2 border-dashed border-border bg-card/50 p-12 text-center">
              <Globe size={32} className="mx-auto text-muted-foreground/40 mb-3" />
              <h3 className="text-base font-bold text-foreground mb-1">
                {monitors.length === 0 ? 'No monitors yet' : 'No matches'}
              </h3>
              <p className="text-xs text-muted-foreground mb-5 max-w-xs mx-auto">
                {monitors.length === 0 ? 'Add your first monitor to start tracking uptime' : 'Try a different filter'}
              </p>
              {monitors.length === 0 && (
                <button onClick={openAdd} className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm">
                  <Plus size={15} /> Add Monitor
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-[200] flex items-end bg-black/60 backdrop-blur-sm p-4 sm:items-center sm:justify-center" onClick={() => setShowModal(false)}>
          <div
            className="w-full sm:max-w-md rounded-[28px] bg-card border border-white/10 p-6 shadow-2xl animate-[sheetUp_0.35s_cubic-bezier(0.16,1,0.3,1)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-lg font-bold">{editMonitor ? 'Edit monitor' : 'New monitor'}</h3>
                <p className="text-xs text-muted-foreground mt-0.5">Configure your uptime check</p>
              </div>
              <button onClick={() => setShowModal(false)} className="rounded-xl bg-secondary p-2 text-muted-foreground hover:text-foreground transition-colors">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={saveMonitor} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">URL *</label>
                <input type="text" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })}
                  placeholder="https://example.com"
                  className="w-full rounded-xl border border-border bg-secondary px-3.5 py-3 text-sm text-foreground outline-none focus:border-primary/40 transition-colors" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">Name</label>
                <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="My Service"
                  className="w-full rounded-xl border border-border bg-secondary px-3.5 py-3 text-sm text-foreground outline-none focus:border-primary/40 transition-colors" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">Type</label>
                  <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}
                    className="w-full rounded-xl border border-border bg-secondary px-3.5 py-3 text-sm text-foreground outline-none focus:border-primary/40 transition-colors">
                    <option value="http">HTTP</option>
                    <option value="ping">Ping</option>
                    <option value="tcp">TCP</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">Interval</label>
                  <select value={form.interval} onChange={(e) => setForm({ ...form, interval: Number(e.target.value) })}
                    className="w-full rounded-xl border border-border bg-secondary px-3.5 py-3 text-sm text-foreground outline-none focus:border-primary/40 transition-colors">
                    <option value={30}>30s</option>
                    <option value={60}>1m</option>
                    <option value={120}>2m</option>
                    <option value={300}>5m</option>
                  </select>
                </div>
              </div>
              {saveError && <p className="text-xs text-destructive bg-destructive/8 rounded-lg px-3 py-2">{saveError}</p>}
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowModal(false)}
                  className="flex-1 rounded-xl border border-border bg-secondary py-3 text-sm font-semibold text-foreground hover:bg-secondary/80 transition-colors">
                  Cancel
                </button>
                <button type="submit" disabled={saving}
                  className="flex-1 rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50 shadow-sm">
                  {saving ? 'Saving...' : editMonitor ? 'Update' : 'Add'}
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
