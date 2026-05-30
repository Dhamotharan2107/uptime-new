import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Trash2, Bell, BellOff, Edit3, Clock, CalendarDays, List, StickyNote, Sparkles, CheckSquare, Square } from 'lucide-react';
import BottomNav from '../components/BottomNav';

type Note = {
  id: number;
  user_id: number;
  title: string;
  content: string;
  reminder_at: string | null;
  reminder_sent: number;
  done: number;
  done_at: string | null;
  created_at: string;
  updated_at: string;
};

type NotesScore = {
  total: number;
  done: number;
  score: number;
};

const NOTE_PALETTES = [
  { bg: 'bg-yellow-100', border: 'border-yellow-200', dot: 'bg-yellow-400', tag: 'bg-yellow-200 text-yellow-800', icon: 'bg-yellow-200 text-yellow-700' },
  { bg: 'bg-pink-100', border: 'border-pink-200', dot: 'bg-pink-400', tag: 'bg-pink-200 text-pink-800', icon: 'bg-pink-200 text-pink-700' },
  { bg: 'bg-green-100', border: 'border-green-200', dot: 'bg-green-400', tag: 'bg-green-200 text-green-800', icon: 'bg-green-200 text-green-700' },
  { bg: 'bg-blue-100', border: 'border-blue-200', dot: 'bg-blue-400', tag: 'bg-blue-200 text-blue-800', icon: 'bg-blue-200 text-blue-700' },
  { bg: 'bg-purple-100', border: 'border-purple-200', dot: 'bg-purple-400', tag: 'bg-purple-200 text-purple-800', icon: 'bg-purple-200 text-purple-700' },
  { bg: 'bg-orange-100', border: 'border-orange-200', dot: 'bg-orange-400', tag: 'bg-orange-200 text-orange-800', icon: 'bg-orange-200 text-orange-700' },
  { bg: 'bg-teal-100', border: 'border-teal-200', dot: 'bg-teal-400', tag: 'bg-teal-200 text-teal-800', icon: 'bg-teal-200 text-teal-700' },
];

export default function Notes() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [notesScore, setNotesScore] = useState<NotesScore>({ total: 0, done: 0, score: 0 });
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
      const [notesRes, scoreRes] = await Promise.all([
        fetch('/api/notes'),
        fetch('/api/notes/score'),
      ]);
      if (notesRes.ok) {
        const data = await notesRes.json();
        setNotes(Array.isArray(data) ? data : []);
      }
      if (scoreRes.ok) {
        const data = await scoreRes.json();
        setNotesScore(data);
      }
    } catch {
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadNotes(); }, []);

  const openCreate = (prefillDate?: string) => {
    setEditNote(null);
    setTitle('');
    setContent('');
    setReminderDate(prefillDate || '');
    setReminderTime(prefillDate ? '09:00' : '');
    setShowModal(true);
  };

  const openEdit = (note: Note) => {
    setEditNote(note);
    setTitle(note.title);
    setContent(note.content);
    if (note.reminder_at) {
      const [datePart, timePart] = note.reminder_at.split(' ');
      setReminderDate(datePart);
      if (timePart) {
        setReminderTime(timePart.slice(0, 5));
      }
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
    if (!window.confirm('Delete this note?')) return;
    try {
      const res = await fetch(`/api/notes/${id}`, { method: 'DELETE' });
      if (res.ok) await loadNotes();
    } catch {}
  };

  const toggleDone = async (note: Note) => {
    try {
      const res = await fetch(`/api/notes/${note.id}/done`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ done: !note.done }),
      });
      if (res.ok) await loadNotes();
    } catch {}
  };

  const filtered = notes.filter((n) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q);
  });

  const activeReminders = notes.filter((n) => n.reminder_at && !n.reminder_sent && !n.done).length;

  return (
    <div className="min-h-screen bg-background pb-[calc(9rem+env(safe-area-inset-bottom))] md:pb-8 md:ml-64 text-foreground">
      <div className="pointer-events-none fixed inset-0 overflow-hidden dark:hidden">
        <div className="absolute -left-16 top-8 h-48 w-48 rounded-full bg-pink-200/40 blur-3xl" />
        <div className="absolute right-[-3rem] top-24 h-56 w-56 rounded-full bg-purple-200/30 blur-3xl" />
        <div className="absolute bottom-32 left-1/4 h-40 w-40 rounded-full bg-yellow-200/30 blur-3xl" />
      </div>

      <div className="relative z-10 space-y-5 p-4 sm:p-6">
        {/* Hero header */}
        <section className="overflow-hidden rounded-[28px] bg-card/90 p-5 shadow-[0_8px_32px_rgba(244,114,182,0.12)] backdrop-blur-md border border-border">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-pink-100 px-3 py-1 text-xs font-semibold text-pink-600">
                <StickyNote size={12} />
                My Notes
              </div>
              <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl flex items-center gap-2">
                Notes 
                <Sparkles className="text-yellow-400" size={32} />
              </h1>
              <p className="mt-1 text-sm text-muted">Save thoughts, set reminders, stay organized.</p>
            </div>
            <button
              onClick={openCreate}
              className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-400 to-purple-400 text-white shadow-[0_4px_20px_rgba(244,114,182,0.45)] transition-transform active:scale-95 hover:shadow-[0_6px_24px_rgba(244,114,182,0.55)]"
            >
              <Plus size={20} />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-pink-50 p-3 text-center">
              <div className="text-2xl font-bold text-pink-500">{notes.length}</div>
              <div className="text-[11px] font-medium text-pink-400 mt-0.5">Total</div>
            </div>
            <div className="rounded-2xl bg-purple-50 p-3 text-center">
              <div className="text-2xl font-bold text-purple-500">{activeReminders}</div>
              <div className="text-[11px] font-medium text-purple-400 mt-0.5">Reminders</div>
            </div>
            <div className="rounded-2xl bg-emerald-50 p-3 text-center">
              <div className="text-2xl font-bold text-emerald-500">{notesScore.done}/{notesScore.total}</div>
              <div className="text-[11px] font-medium text-emerald-400 mt-0.5">Done</div>
            </div>
          </div>
          {notesScore.total > 0 && (
            <div className="mt-3 h-2 rounded-full bg-pink-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-pink-400 to-purple-400 transition-all duration-500"
                style={{ width: `${notesScore.score}%` }}
              />
            </div>
          )}
        </section>

        {/* Search + view toggle */}
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notes..."
              className="w-full rounded-2xl border border-border bg-card py-3 pl-10 pr-4 text-foreground placeholder-muted outline-none shadow-sm focus:border-primary focus:shadow-[0_0_0_3px_rgba(244,114,182,0.12)] transition-all"
            />
          </div>
          <div className="flex rounded-2xl border border-border bg-card p-1 shadow-sm">
            <button
              onClick={() => setViewMode('list')}
              className={`rounded-xl p-2.5 transition-all ${viewMode === 'list' ? 'bg-pink-400 text-white shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
            >
              <List size={16} />
            </button>
            <button
              onClick={() => setViewMode('calendar')}
              className={`rounded-xl p-2.5 transition-all ${viewMode === 'calendar' ? 'bg-pink-400 text-white shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
            >
              <CalendarDays size={16} />
            </button>
          </div>
        </div>

        {loading && (
          <div className="rounded-3xl bg-card/80 p-8 text-center shadow-sm border border-border">
            <div className="animate-pulse text-2xl">🌸</div>
            <p className="mt-2 text-sm text-muted">Loading notes...</p>
          </div>
        )}

        {!loading && viewMode === 'calendar' && (
          <CalendarView
            notes={filtered}
            month={calendarMonth}
            year={calendarYear}
            onPrev={() => {
              if (calendarMonth === 0) { setCalendarMonth(11); setCalendarYear(calendarYear - 1); }
              else setCalendarMonth(calendarMonth - 1);
            }}
            onNext={() => {
              if (calendarMonth === 11) { setCalendarMonth(0); setCalendarYear(calendarYear + 1); }
              else setCalendarMonth(calendarMonth + 1);
            }}
            onNoteClick={openEdit}
            onDateClick={(dateStr) => openCreate(dateStr)}
          />
        )}

        {!loading && viewMode === 'list' && (
          <div className="grid gap-3 sm:grid-cols-2">
            {filtered.map((note, idx) => {
              const palette = NOTE_PALETTES[Math.abs(note.id) % NOTE_PALETTES.length];
              const isDone = note.done === 1;
              if (isDone) {
                return (
                  <article
                    key={note.id}
                    className="animate-[slideUp_0.4s_ease-out] rounded-[24px] border border-emerald-200 bg-emerald-50/60 p-4 shadow-[0_4px_20px_rgba(0,0,0,0.04)]"
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <button
                        onClick={() => toggleDone(note)}
                        className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-emerald-200 text-emerald-600 hover:bg-emerald-300 transition-colors"
                      >
                        <CheckSquare size={18} />
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); handleDelete(note.id); }}
                        className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-white/60 text-red-400 hover:bg-red-50 transition-colors"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    <button onClick={() => openEdit(note)} className="w-full text-left">
                      <h3 className="font-bold text-gray-400 dark:text-gray-500 text-base leading-snug line-clamp-2 line-through">{note.title}</h3>
                      {note.content && (
                        <p className="mt-1.5 text-sm text-gray-400 dark:text-gray-500 line-clamp-3 leading-relaxed line-through">{note.content}</p>
                      )}
                    </button>

                    <div className="mt-3 flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold bg-emerald-100 text-emerald-600">
                        <CheckSquare size={11} />
                        Done
                      </span>
                      <span className="ml-auto text-[11px] text-gray-400">
                        {new Date(note.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                      </span>
                    </div>
                  </article>
                );
              }
              return (
                <article
                  key={note.id}
                  className={`animate-[slideUp_0.4s_ease-out] rounded-[24px] border ${palette.bg} ${palette.border} p-4 shadow-[0_4px_20px_rgba(0,0,0,0.06)] transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_28px_rgba(0,0,0,0.1)]`}
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <button
                      onClick={() => toggleDone(note)}
                      className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl ${palette.icon} hover:opacity-80 transition-opacity`}
                    >
                      <Square size={15} />
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDelete(note.id); }}
                      className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-white/60 text-red-400 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <button onClick={() => openEdit(note)} className="w-full text-left">
                    <h3 className="font-bold text-gray-800 dark:text-gray-100 text-base leading-snug line-clamp-2">{note.title}</h3>
                    {note.content && (
                      <p className="mt-1.5 text-sm text-gray-600 dark:text-gray-300 line-clamp-3 leading-relaxed">{note.content}</p>
                    )}
                  </button>

                  <div className="mt-3 flex items-center gap-2 flex-wrap">
                    {note.reminder_at && (
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                        note.reminder_sent ? 'bg-green-100 text-green-700' : `${palette.tag}`
                      }`}>
                        {note.reminder_sent ? <BellOff size={11} /> : <Bell size={11} />}
                        {note.reminder_sent ? 'Sent' : 'Reminder'}
                      </span>
                    )}
                    {note.reminder_at && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-gray-500">
                        <Clock size={11} />
                        {new Date(note.reminder_at.replace(' ', 'T')).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                      </span>
                    )}
                    <span className="ml-auto text-[11px] text-gray-400">
                      {new Date(note.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                    </span>
                  </div>
                </article>
              );
            })}

            {filtered.length === 0 && !loading && (
              <div className="col-span-2 rounded-3xl bg-card/80 p-10 text-center border border-border shadow-sm">
                <div className="text-5xl mb-3">📝</div>
                <p className="font-semibold text-foreground">
                  {searchQuery ? 'No notes match your search.' : 'No notes yet!'}
                </p>
                <p className="text-sm text-muted mt-1">
                  {searchQuery ? 'Try a different keyword.' : 'Tap + to create your first note.'}
                </p>
                {!searchQuery && (
                  <button
                    onClick={openCreate}
                    className="mt-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-pink-400 to-purple-400 px-5 py-2.5 text-sm font-semibold text-white shadow-md hover:shadow-lg transition-all active:scale-95"
                  >
                    <Plus size={16} /> Create note
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create/Edit modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-[100] flex items-end bg-black/30 backdrop-blur-sm sm:items-center sm:justify-center sm:p-4"
          onClick={() => setShowModal(false)}
        >
          <div
            className="w-full rounded-t-[32px] bg-card p-6 shadow-[0_-30px_80px_rgba(244,114,182,0.2)] sm:max-w-md sm:rounded-[32px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-1 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-widest text-primary">Notes</div>
                <h3 className="mt-0.5 text-xl font-bold text-foreground flex items-center gap-2">
                  {editNote ? 'Edit Note' : 'New Note'} 
                  {!editNote && <Sparkles size={18} className="text-yellow-400" />}
                </h3>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="rounded-xl bg-card-surface2 px-3 py-2 text-sm font-medium text-muted hover:opacity-80 transition-colors"
              >
                Close
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-foreground">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="What's on your mind?"
                  className="w-full rounded-2xl border border-border bg-input-background px-4 py-3 text-foreground placeholder-muted outline-none focus:border-primary transition-all"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-foreground">Content</label>
                <textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Write something..."
                  rows={4}
                  className="w-full resize-none rounded-2xl border border-border bg-input-background px-4 py-3 text-foreground placeholder-muted outline-none focus:border-primary transition-all"
                />
              </div>
              <div>
                <label className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Bell size={13} className="text-primary" />
                  Reminder (optional)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={reminderDate}
                    onChange={(e) => setReminderDate(e.target.value)}
                    className="w-full rounded-2xl border border-border bg-input-background px-3 py-3 text-sm text-foreground outline-none focus:border-primary transition-all"
                  />
                  <input
                    type="time"
                    value={reminderTime}
                    onChange={(e) => setReminderTime(e.target.value)}
                    className="w-full rounded-2xl border border-border bg-input-background px-3 py-3 text-sm text-foreground outline-none focus:border-primary transition-all"
                  />
                </div>
              </div>
              <div className="flex gap-3 pt-1">
                <button
                  onClick={() => setShowModal(false)}
                  className="flex-1 rounded-2xl bg-card-surface2 py-3 text-sm font-semibold text-foreground hover:opacity-80 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={busy || !title.trim()}
                  className="flex-1 rounded-2xl bg-gradient-to-r from-pink-400 to-purple-400 py-3 text-sm font-semibold text-white shadow-md disabled:opacity-60 hover:shadow-lg transition-all active:scale-95"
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

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function CalendarView({ notes, month, year, onPrev, onNext, onNoteClick, onDateClick }: {
  notes: Note[];
  month: number;
  year: number;
  onPrev: () => void;
  onNext: () => void;
  onNoteClick: (note: Note) => void;
  onDateClick: (dateStr: string) => void;
}) {
  const reminderMap = useMemo(() => {
    const map: Record<string, Note[]> = {};
    for (const n of notes) {
      if (!n.reminder_at) continue;
      const [y, m, d] = n.reminder_at.split(' ')[0].split('-').map(Number);
      const key = `${y}-${m - 1}-${d}`;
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
    <div className="rounded-3xl bg-card/90 p-4 shadow-[0_4px_20px_rgba(244,114,182,0.1)] border border-border backdrop-blur-md">
      <div className="mb-4 flex items-center justify-between">
        <button onClick={onPrev} className="flex h-9 w-9 items-center justify-center rounded-xl bg-pink-50 text-pink-500 font-bold hover:bg-pink-100 transition-colors">&larr;</button>
        <div className="font-bold text-foreground">{MONTHS[month]} {year}</div>
        <button onClick={onNext} className="flex h-9 w-9 items-center justify-center rounded-xl bg-pink-50 text-pink-500 font-bold hover:bg-pink-100 transition-colors">&rarr;</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-gray-400 mb-2">
        {DAYS.map(d => <div key={d} className="py-1">{d.slice(0,2)}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((day, i) => {
          const key = day ? `${year}-${month}-${day}` : `empty-${i}`;
          const dayNotes = day ? reminderMap[`${year}-${month}-${day}`] || [] : [];
          const isToday = day ? `${year}-${month}-${day}` === todayKey : false;
          return (
            <div
              key={key}
              onClick={() => {
                if (!day) return;
                const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                if (dayNotes.length === 0) onDateClick(dateStr);
                else if (dayNotes.length === 1) onNoteClick(dayNotes[0]);
                else onNoteClick(dayNotes[0]);
              }}
              className={`relative min-h-[44px] rounded-2xl p-1.5 text-sm transition-all ${
                day ? 'hover:bg-pink-50 cursor-pointer' : ''
              } ${isToday ? 'bg-pink-100 ring-2 ring-pink-400' : ''}`}
            >
              {day && (
                <>
                  <div className={`text-center text-xs font-semibold ${isToday ? 'text-pink-600' : 'text-gray-600'}`}>{day}</div>
                  {dayNotes.length > 0 && (
                    <div className="mt-1 flex flex-wrap justify-center gap-0.5">
                      {dayNotes.slice(0, 3).map((n, j) => (
                        <div
                          key={j}
                          className={`h-1.5 w-1.5 rounded-full ${n.reminder_sent ? 'bg-green-400' : n.done ? 'bg-emerald-400' : 'bg-pink-400'}`}
                        />
                      ))}
                      {dayNotes.length > 3 && <span className="text-[9px] text-gray-400">+{dayNotes.length - 3}</span>}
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
