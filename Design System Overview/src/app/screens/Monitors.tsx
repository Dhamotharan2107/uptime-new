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
    <div className="min-h-screen bg-background pb-[calc(10rem+env(safe-area-inset-bottom))] md:pb-8 md:ml-64 text-foreground">
      {/* Background bubbles */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute left-[-2rem] top-20 h-40 w-40 rounded-full bg-blue-300/20 blur-2xl" />
        <div className="absolute right-[-2rem] bottom-40 h-60 w-60 rounded-full bg-pink-300/20 blur-3xl" />
      </div>

      <div className="relative z-10 space-y-6 p-6">
        {/* Header section with cartoon style */}
        <section className="rounded-[40px] border-4 border-primary/20 bg-card p-6 shadow-[0_12px_0_rgba(0,0,0,0.05)] transition-all hover:translate-y-1 hover:shadow-[0_6px_0_rgba(0,0,0,0.05)]">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-blue-100 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-blue-600">
                <Globe size={12} className="animate-spin-slow" />
                Live Status
              </div>
              <h1 className="mt-2 text-3xl font-black text-foreground">Monitors</h1>
              <p className="text-sm font-bold text-muted-foreground">Checking your systems! ✨</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => loadMonitors()}
                className="flex h-12 w-12 items-center justify-center rounded-2xl bg-secondary border-4 border-black/5 shadow-[0_4px_0_rgba(0,0,0,0.05)]"
              >
                <RefreshCw size={20} className={`text-primary ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                onClick={openAdd}
                className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground border-4 border-black/5 shadow-[0_4px_0_rgba(0,0,0,0.05)]"
              >
                <Plus size={24} strokeWidth={3} />
              </button>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-3">
            {[
              { label: 'Total', value: monitors.length, color: 'text-primary' },
              { label: 'Up', value: upCount, color: 'text-success' },
              { label: 'Down', value: downCount, color: downCount > 0 ? 'text-destructive' : 'text-muted-foreground' }
            ].map((stat) => (
              <div key={stat.label} className="rounded-2xl border-4 border-black/5 bg-black/5 p-3 text-center">
                <div className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{stat.label}</div>
                <div className={`mt-1 text-2xl font-black ${stat.color}`}>{stat.value}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Donut chart */}
        {monitors.length > 0 && !loading && (
          <div className="flex items-center justify-center py-4">
            <div className="relative cursor-pointer">
              <PieChart width={160} height={160}>
                <Pie
                  data={[
                    { name: 'Up', value: upCount, filter: 'up' },
                    { name: 'Down', value: downCount, filter: 'down' },
                    { name: 'Other', value: monitors.length - upCount - downCount, filter: 'all' }
                  ].filter(d => d.value > 0)}
                  cx={76} cy={76} innerRadius={44} outerRadius={68}
                  paddingAngle={3} dataKey="value" stroke="none"
                  onClick={(entry: any) => setFilter(entry.filter)}
                >
                  <Cell fill="#10b981"/>
                  <Cell fill="#ef4444"/>
                  <Cell fill="#94a3b8"/>
                </Pie>
                <Tooltip formatter={(val, name) => [val, name]} />
              </PieChart>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <div className="text-2xl font-black">{monitors.length}</div>
                <div className="text-[10px] text-muted-foreground">total</div>
              </div>
            </div>
            <div className="ml-4 space-y-2">
              {[{label:'Up',count:upCount,color:'bg-green-500',f:'up'},{label:'Down',count:downCount,color:'bg-red-500',f:'down'}].map(item => (
                <button key={item.label} onClick={() => setFilter(item.f)} className="flex items-center gap-2 text-sm hover:opacity-70 transition-opacity">
                  <div className={`h-3 w-3 rounded-full ${item.color}`}/>
                  <span className="text-muted-foreground">{item.label}</span>
                  <span className="font-bold ml-1">{item.count}</span>
                </button>
              ))}
              <button onClick={() => setFilter('all')} className="flex items-center gap-2 text-sm hover:opacity-70 transition-opacity">
                <div className="h-3 w-3 rounded-full bg-gray-400"/>
                <span className="text-muted-foreground">All</span>
                <span className="font-bold ml-1">{monitors.length}</span>
              </button>
            </div>
          </div>
        )}

        {/* Filter chips */}
        <div className="flex gap-3 px-2">
          {['all', 'up', 'down'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-2xl px-5 py-2 text-sm font-black capitalize transition-all active:scale-95 ${
                filter === f 
                  ? 'bg-primary text-primary-foreground shadow-[0_4px_0_#be185d]' 
                  : 'bg-card border-4 border-black/5 text-muted-foreground'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        {loading && <div className="rounded-3xl border-4 border-black/5 bg-card p-8 text-center font-bold text-muted-foreground">✨ Finding your monitors... ✨</div>}
        {error && !loading && <div className="rounded-3xl border-4 border-destructive/20 bg-destructive/10 p-6 font-bold text-destructive">{error}</div>}

        {!loading && !error && (
          <div className="space-y-6 md:space-y-0 md:grid md:grid-cols-2 md:gap-4">
            {filteredMonitors.map((monitor, index) => (
              <div
                key={monitor.id}
                className={`group relative animate-[slideUp_0.45s_ease-out] rounded-[32px] border-4 p-5 shadow-[0_12px_0_rgba(0,0,0,0.05)] transition-all hover:translate-y-1 hover:shadow-[0_6px_0_rgba(0,0,0,0.05)] ${
                  monitor.isDown ? 'border-destructive/30 bg-red-50' : 'border-black/5 bg-card'
                }`}
                style={{ animationDelay: `${index * 0.04}s` }}
              >
                <div className="mb-4 flex items-start gap-4">
                  <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-secondary text-2xl font-black shadow-inner">
                    {monitor.favicon}
                    <div className="absolute -right-2 -top-2 h-6 w-6 rounded-full border-4 border-white bg-white p-0.5 shadow-sm">
                      <div className={`h-full w-full rounded-full ${monitor.isDown ? 'bg-destructive' : 'bg-success animate-pulse'}`} />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center gap-2">
                      <span className="truncate text-lg font-black text-foreground">{monitor.name || monitor.url || `Monitor ${monitor.id}`}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] font-black uppercase tracking-widest ${monitor.isDown ? 'text-destructive' : 'text-success'}`}>
                        {monitor.status || 'unknown'}
                      </span>
                      {monitor.url && <span className="truncate text-xs font-bold text-muted-foreground">• {monitor.url}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      onClick={() => openEdit(monitor)}
                      className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary transition-transform active:scale-90"
                    >
                      <Edit2 size={16} strokeWidth={3} />
                    </button>
                    <button
                      onClick={() => deleteMonitor(monitor.id, monitor.name)}
                      className="flex h-10 w-10 items-center justify-center rounded-xl bg-destructive/10 text-destructive transition-transform active:scale-90"
                    >
                      <Trash2 size={16} strokeWidth={3} />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  {[
                    { val: monitor.uptime, label: 'Uptime', color: 'bg-green-100 text-green-700' },
                    { val: monitor.ssl, label: 'SSL', color: 'bg-blue-100 text-blue-700' },
                    { val: monitor.ping, label: 'Ping', color: 'bg-orange-100 text-orange-700' }
                  ].map((stat) => (
                    <div key={stat.label} className={`rounded-2xl px-3 py-2 text-center border-4 border-black/5 ${stat.color}`}>
                      <div className="text-xs font-black">{stat.val}</div>
                      <div className="text-[10px] font-bold uppercase tracking-widest opacity-70">{stat.label}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {filteredMonitors.length === 0 && (
              <div className="rounded-[40px] border-4 border-dashed border-black/10 bg-card/50 p-12 text-center">
                <div className="text-6xl mb-4 animate-bounce">🌍</div>
                <h2 className="text-xl font-black mb-1">No monitors found!</h2>
                <p className="text-sm font-bold text-muted-foreground mb-6">
                  {monitors.length === 0 ? 'Start your first adventure by adding a monitor!' : 'No systems match your current search.'}
                </p>
                {monitors.length === 0 && (
                  <button
                    onClick={openAdd}
                    className="inline-flex items-center gap-2 rounded-2xl bg-primary px-8 py-3 text-sm font-black text-primary-foreground shadow-[0_8px_0_#be185d]"
                  >
                    <Plus size={20} strokeWidth={3} /> Add Monitor
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Cartoon-style Modal */}
      {showModal && (
        <div className="fixed inset-0 z-[200] flex items-end bg-black/60 p-4 sm:items-center sm:justify-center" onClick={() => setShowModal(false)}>
          <div
            className="w-full animate-[slideUp_0.3s_ease-out] rounded-[40px] border-8 border-primary/10 bg-card p-8 shadow-[0_40px_100px_rgba(0,0,0,0.5)] sm:max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h3 className="text-2xl font-black">{editMonitor ? 'Edit Monitor ✨' : 'New Monitor 📡'}</h3>
                <p className="text-xs font-bold text-muted-foreground">Fill in the super details below!</p>
              </div>
              <button onClick={() => setShowModal(false)} className="rounded-2xl bg-secondary p-3 text-muted-foreground hover:text-foreground">
                <X size={20} strokeWidth={3} />
              </button>
            </div>
            <form onSubmit={saveMonitor} className="space-y-5">
              <div className="space-y-1">
                <label className="px-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Destination URL *</label>
                <input
                  type="text"
                  value={form.url}
                  onChange={(e) => setForm({ ...form, url: e.target.value })}
                  placeholder="https://awesome-site.com"
                  className="w-full rounded-2xl border-4 border-black/5 bg-secondary px-4 py-3 text-sm font-bold text-foreground outline-none focus:border-primary/50"
                />
              </div>
              <div className="space-y-1">
                <label className="px-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Super Name</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="My Awesome Service"
                  className="w-full rounded-2xl border-4 border-black/5 bg-secondary px-4 py-3 text-sm font-bold text-foreground outline-none focus:border-primary/50"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="px-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Type</label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                    className="w-full rounded-2xl border-4 border-black/5 bg-secondary px-4 py-3 text-sm font-black text-foreground outline-none focus:border-primary/50 appearance-none"
                  >
                    <option value="http">HTTP</option>
                    <option value="ping">Ping</option>
                    <option value="tcp">TCP</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="px-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Every...</label>
                  <select
                    value={form.interval}
                    onChange={(e) => setForm({ ...form, interval: Number(e.target.value) })}
                    className="w-full rounded-2xl border-4 border-black/5 bg-secondary px-4 py-3 text-sm font-black text-foreground outline-none focus:border-primary/50 appearance-none"
                  >
                    <option value={30}>30s</option>
                    <option value={60}>1m</option>
                    <option value={120}>2m</option>
                    <option value={300}>5m</option>
                  </select>
                </div>
              </div>
              {saveError && <p className="text-center text-xs font-black text-destructive">Oops! {saveError}</p>}
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 rounded-2xl border-4 border-black/5 bg-secondary py-3 text-sm font-black"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-2xl bg-primary py-3 text-sm font-black text-primary-foreground shadow-[0_8px_0_#be185d] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Ready! ✨'}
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
