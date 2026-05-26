import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Trash2, Bell, BellOff, Edit3, Sparkles, Clock, CalendarDays, List } from 'lucide-react';
import BottomNav from '../components/BottomNav';

type Note = {
  id: number;
  user_id: number;
  title: string;
  content: string;
  reminder_at: string | null;
  reminder_sent: number;
  created_at: string;
  updated_at: string;
};

export default function Notes() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editNote, setEditNote] = useState<Note | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [reminderDate, setReminderDate] = useState('');
  const [reminderTime, setReminderTime] = useState('');
  const [busy, setBusy] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [calendarMonth, setCalendarMonth] = useState(() => new Date().getMonth());
  const [calendarYear, setCalendarYear] = useState(() => new Date().getFullYear());

  const loadNotes = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/notes');
      if (res.ok) {
        const data = await res.json();
        setNotes(Array.isArray(data) ? data : []);
      }
    } catch {
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadNotes(); }, []);

  const openCreate = () => {
    setEditNote(null);
    setTitle('');
    setContent('');
    setReminderDate('');
    setReminderTime('');
    setShowModal(true);
  };

  const openEdit = (note: Note) => {
    setEditNote(note);
    setTitle(note.title);
    setContent(note.content);
    if (note.reminder_at) {
      const d = new Date(note.reminder_at.replace(' ', 'T'));
      setReminderDate(d.toISOString().split('T')[0]);
      setReminderTime(d.toTimeString().slice(0, 5));
    } else {
      setReminderDate('');
      setReminderTime('');
    }
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!title.trim()) return;
    setBusy(true);
    try {
      const reminder_at = reminderDate && reminderTime
        ? `${reminderDate} ${reminderTime}:00`
        : '';
      const url = editNote ? `/api/notes/${editNote.id}` : '/api/notes';
      const method = editNote ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim(), content, reminder_at }),
      });
      if (res.ok) {
        setShowModal(false);
        await loadNotes();
      }
    } catch {
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this note?')) return;
    try {
      const res = await fetch(`/api/notes/${id}`, { method: 'DELETE' });
      if (res.ok) await loadNotes();
    } catch {}
  };

  const filtered = notes.filter((n) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q);
  });

  return (
    <div className="min-h-screen bg-background pb-[calc(9rem+env(safe-area-inset-bottom))] text-foreground">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-24 top-12 h-72 w-72 rounded-full bg-fuchsia-500/10 blur-3xl" />
        <div className="absolute right-[-5rem] top-32 h-80 w-80 rounded-full bg-cyan-400/10 blur-3xl" />
      </div>

      <div className="relative z-10 space-y-6 p-4 sm:p-6">
        <section className="overflow-hidden rounded-[28px] border border-white/10 bg-gradient-to-br from-card/90 via-card/80 to-white/5 p-5 shadow-[0_18px_50px_rgba(0,0,0,0.22)] backdrop-blur-md">
          <div className="flex items-start justify-between gap-4">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-foreground/70">
                <Sparkles size={14} className="text-cyan-300" />
                My notes
              </div>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Notes</h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
                Save your thoughts, set reminders, and stay organized.
              </p>
            </div>
            <button
              onClick={openCreate}
              className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-primary text-primary-foreground shadow-[0_0_24px_rgba(139,92,246,0.28)] transition-transform active:scale-95"
            >
              <Plus size={18} />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="rounded-[14px] border border-white/10 bg-white/5 p-3">
              <div className="text-[10px] uppercase tracking-[0.22em] text-muted">Total</div>
              <div className="mt-1 text-lg font-semibold">{notes.length}</div>
            </div>
            <div className="rounded-[14px] border border-white/10 bg-white/5 p-3">
              <div className="text-[10px] uppercase tracking-[0.22em] text-muted">Reminders</div>
              <div className="mt-1 text-lg font-semibold text-cyan-300">{notes.filter((n) => n.reminder_at && !n.reminder_sent).length}</div>
            </div>
            <div className="rounded-[14px] border border-white/10 bg-white/5 p-3">
              <div className="text-[10px] uppercase tracking-[0.22em] text-muted">Sent</div>
              <div className="mt-1 text-lg font-semibold text-emerald-400">{notes.filter((n) => n.reminder_sent).length}</div>
            </div>
          </div>
        </section>

        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notes..."
              className="w-full rounded-[14px] border-none bg-card-surface2 py-3 pl-12 pr-4 text-foreground outline-none"
            />
          </div>
          <div className="flex rounded-[14px] border border-white/10 bg-card-surface2 p-1">
            <button
              onClick={() => setViewMode('list')}
              className={`rounded-[10px] p-2 transition-colors ${viewMode === 'list' ? 'bg-primary text-primary-foreground' : 'text-muted'}`}
            >
              <List size={18} />
            </button>
            <button
              onClick={() => setViewMode('calendar')}
              className={`rounded-[10px] p-2 transition-colors ${viewMode === 'calendar' ? 'bg-primary text-primary-foreground' : 'text-muted'}`}
            >
              <CalendarDays size={18} />
            </button>
          </div>
        </div>

        {loading && <div className="rounded-[18px] border border-white/10 bg-card/75 p-6 text-muted">Loading notes...</div>}

        {!loading && viewMode === 'calendar' && (
          <CalendarView
            notes={filtered}
            month={calendarMonth}
            year={calendarYear}
            onPrev={() => {
              if (calendarMonth === 0) {
                setCalendarMonth(11);
                setCalendarYear(calendarYear - 1);
              } else {
                setCalendarMonth(calendarMonth - 1);
              }
            }}
            onNext={() => {
              if (calendarMonth === 11) {
                setCalendarMonth(0);
                setCalendarYear(calendarYear + 1);
              } else {
                setCalendarMonth(calendarMonth + 1);
              }
            }}
            onNoteClick={openEdit}
          />
        )}

        {!loading && viewMode === 'list' && (
          <div className="grid gap-3">
            {filtered.map((note) => (
              <article
                key={note.id}
                className="animate-[slideUp_0.45s_ease-out] rounded-[22px] border border-white/10 bg-card p-4 shadow-[0_14px_36px_rgba(0,0,0,0.18)]"
              >
                <div className="flex items-start gap-3">
                  <button
                    onClick={() => openEdit(note)}
                    className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-gradient-to-br from-fuchsia-500/20 to-violet-500/20"
                  >
                    <Edit3 size={16} className="text-foreground" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="truncate text-lg font-medium">{note.title}</h3>
                      <div className="flex items-center gap-2">
                        {note.reminder_at && (
                          <span className={`flex items-center gap-1 rounded-full px-2 py-1 text-[11px] uppercase tracking-[0.18em] ${
                            note.reminder_sent ? 'bg-emerald-500/20 text-emerald-300' : 'bg-cyan-500/20 text-cyan-300'
                          }`}>
                            {note.reminder_sent ? <BellOff size={12} /> : <Bell size={12} />}
                            {note.reminder_sent ? 'sent' : 'active'}
                          </span>
                        )}
                        <button
                          onClick={(e) => { e.stopPropagation(); handleDelete(note.id); }}
                          className="rounded-lg bg-rose-500/15 p-1.5 text-rose-400 hover:bg-rose-500/25"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    {note.content && (
                      <p className="mt-2 text-sm leading-6 text-muted line-clamp-2">{note.content}</p>
                    )}
                    {note.reminder_at && (
                      <div className="mt-2 flex items-center gap-1.5 text-xs text-muted">
                        <Clock size={12} />
                        {new Date(note.reminder_at.replace(' ', 'T')).toLocaleString()}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            ))}
            {filtered.length === 0 && (
              <div className="rounded-[18px] border border-white/10 bg-card/75 p-6 text-center text-muted">
                {searchQuery ? 'No notes match your search.' : 'No notes yet. Tap + to create one.'}
              </div>
            )}
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/60 sm:items-center sm:justify-center sm:p-4" onClick={() => setShowModal(false)}>
          <div
            className="w-full rounded-t-[28px] border border-white/10 bg-card p-5 shadow-[0_-30px_80px_rgba(0,0,0,0.45)] sm:max-w-md sm:rounded-[28px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs uppercase tracking-[0.18em] text-muted">Notes</div>
                <h3 className="mt-1 text-xl font-medium">{editNote ? 'Edit Note' : 'New Note'}</h3>
              </div>
              <button onClick={() => setShowModal(false)} className="rounded-lg bg-card-surface2 px-3 py-2 text-sm">Close</button>
            </div>
            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-2 block text-sm font-medium">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Note title"
                  className="w-full rounded-[14px] border border-white/10 bg-input-background px-4 py-3 outline-none transition-colors focus:border-primary"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium">Content</label>
                <textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Write something..."
                  rows={4}
                  className="w-full resize-none rounded-[14px] border border-white/10 bg-input-background px-4 py-3 outline-none transition-colors focus:border-primary"
                />
              </div>
              <div>
                <label className="mb-2 flex items-center gap-2 text-sm font-medium">
                  <Bell size={14} className="text-cyan-300" />
                  Reminder (optional)
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="date"
                    value={reminderDate}
                    onChange={(e) => setReminderDate(e.target.value)}
                    className="w-full rounded-[14px] border border-white/10 bg-input-background px-4 py-3 outline-none transition-colors focus:border-primary"
                  />
                  <input
                    type="time"
                    value={reminderTime}
                    onChange={(e) => setReminderTime(e.target.value)}
                    className="w-full rounded-[14px] border border-white/10 bg-input-background px-4 py-3 outline-none transition-colors focus:border-primary"
                  />
                </div>
              </div>
              <div className="flex gap-3">
                <button onClick={() => setShowModal(false)} className="flex-1 rounded-[14px] bg-card-surface2 py-3 font-medium">Cancel</button>
                <button
                  onClick={handleSave}
                  disabled={busy || !title.trim()}
                  className="flex-1 rounded-[14px] bg-primary py-3 font-medium text-primary-foreground disabled:opacity-60"
                >
                  {editNote ? 'Update' : 'Save'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function CalendarView({ notes, month, year, onPrev, onNext, onNoteClick }: {
  notes: Note[];
  month: number;
  year: number;
  onPrev: () => void;
  onNext: () => void;
  onNoteClick: (note: Note) => void;
}) {
  const reminderMap = useMemo(() => {
    const map: Record<string, Note[]> = {};
    for (const n of notes) {
      if (!n.reminder_at) continue;
      const d = new Date(n.reminder_at.replace(' ', 'T'));
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      if (!map[key]) map[key] = [];
      map[key].push(n);
    }
    return map;
  }, [notes]);

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDay = new Date(year, month, 1).getDay();
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${today.getMonth()}-${today.getDate()}`;

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <div className="rounded-[22px] border border-white/10 bg-card p-4 shadow-[0_14px_36px_rgba(0,0,0,0.18)]">
      <div className="mb-4 flex items-center justify-between">
        <button onClick={onPrev} className="rounded-lg bg-card-surface2 px-3 py-1.5 text-sm text-muted">&larr;</button>
        <div className="text-lg font-medium">{MONTHS[month]} {year}</div>
        <button onClick={onNext} className="rounded-lg bg-card-surface2 px-3 py-1.5 text-sm text-muted">&rarr;</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted mb-2">
        {DAYS.map(d => <div key={d} className="py-1 uppercase tracking-[0.1em]">{d.slice(0,2)}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((day, i) => {
          const key = day ? `${year}-${month}-${day}` : `empty-${i}`;
          const dayNotes = day ? reminderMap[`${year}-${month}-${day}`] || [] : [];
          const isToday = day ? `${year}-${month}-${day}` === todayKey : false;
          return (
            <div
              key={key}
              onClick={() => dayNotes.length === 1 && onNoteClick(dayNotes[0])}
              className={`relative min-h-[44px] rounded-[12px] p-1.5 text-sm transition-colors ${
                day ? 'bg-white/5 hover:bg-white/10 cursor-pointer' : ''
              } ${isToday ? 'ring-1 ring-primary' : ''}`}
            >
              {day && (
                <>
                  <div className={`font-medium ${isToday ? 'text-primary' : 'text-foreground'}`}>{day}</div>
                  {dayNotes.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-0.5">
                      {dayNotes.slice(0, 3).map((n, j) => (
                        <div
                          key={j}
                          className={`h-1.5 w-1.5 rounded-full ${n.reminder_sent ? 'bg-emerald-400' : 'bg-cyan-400'}`}
                          title={n.title}
                        />
                      ))}
                      {dayNotes.length > 3 && (
                        <span className="text-[9px] text-muted">+{dayNotes.length - 3}</span>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}