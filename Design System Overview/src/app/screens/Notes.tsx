import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Trash2, Bell, BellOff, Edit3, Clock, CalendarDays, List, StickyNote, Sparkles } from 'lucide-react';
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
      // Use local date parts to prevent timezone shifting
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

  const filtered = notes.filter((n) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q);
  });

  const activeReminders = notes.filter((n) => n.reminder_at && !n.reminder_sent).length;
  const sentReminders = notes.filter((n) => n.reminder_sent).length;

  return (
    <div className="min-h-screen bg-background pb-32 md:pb-8 md:ml-64 text-foreground">
      {/* Header */}
      <div className="px-5 pt-12 md:pt-8 pb-3 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black tracking-tight">Notes</h1>
          <p className="text-xs text-muted-foreground mt-0.5">{notes.length} note{notes.length !== 1 ? 's' : ''}</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={openCreate} className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Plus size={18} />
          </button>
        </div>
      </div>

        {/* Search + view toggle */}
        <div className="px-5 pb-3 flex items-center gap-3">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notes..."
              className="w-full rounded-xl border border-border bg-card py-2.5 pl-9 pr-4 text-sm text-foreground placeholder-muted-foreground/50 outline-none focus:border-primary/30 transition-all"
            />
          </div>
          <div className="flex rounded-lg border border-border bg-card p-0.5">
            <button
              onClick={() => setViewMode('list')}
              className={`rounded-lg p-2 transition-all ${viewMode === 'list' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            >
              <List size={14} />
            </button>
            <button
              onClick={() => setViewMode('calendar')}
              className={`rounded-lg p-2 transition-all ${viewMode === 'calendar' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            >
              <CalendarDays size={14} />
            </button>
          </div>
        </div>

        {loading && (
          <div className="mx-5 space-y-3">
            {[1,2,3].map(i => <div key={i} className="h-[88px] rounded-[18px] bg-card border border-border animate-pulse" />)}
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
          <div className="px-5 space-y-3 pb-4">
            {filtered.map((note, idx) => (
              <div
                key={note.id}
                className="rounded-[18px] bg-card border border-border p-4 transition-all hover:border-foreground/15 hover:shadow-sm"
                style={{ animation: `slideUp 0.35s cubic-bezier(0.16,1,0.3,1) ${idx * 0.04}s both` }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <button onClick={() => openEdit(note)} className="w-full text-left">
                      <h3 className="font-bold text-foreground text-[15px] leading-snug">{note.title}</h3>
                      {note.content && (
                        <p className="mt-1 text-sm text-muted-foreground line-clamp-2 leading-relaxed">{note.content}</p>
                      )}
                    </button>
                    <div className="mt-3 flex items-center gap-3">
                      {note.reminder_at && (
                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-medium ${
                          note.reminder_sent ? 'bg-success/10 text-success' : 'bg-primary/10 text-primary'
                        }`}>
                          <Clock size={10} />
                          {new Date(note.reminder_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </span>
                      )}
                      <span className="text-[10px] text-muted-foreground">
                        {new Date(note.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => openEdit(note)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-border/60 text-muted-foreground hover:text-foreground transition-all">
                      <Edit3 size={13} />
                    </button>
                    <button onClick={() => handleDelete(note.id)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-border/60 text-muted-foreground hover:text-destructive hover:border-destructive/30 transition-all">
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
            {filtered.length === 0 && !loading && (
              <div className="rounded-[18px] border-2 border-dashed border-border bg-card/50 p-12 text-center">
                <StickyNote size={32} className="mx-auto text-muted-foreground/40 mb-3" />
                <h3 className="text-base font-bold text-foreground mb-1">
                  {searchQuery ? 'No matches' : 'No notes yet'}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {searchQuery ? 'Try a different search' : 'Create your first note'}
                </p>
              </div>
            )}
          </div>
        )}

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
  const reminderMap: Record<string, Note[]> = {};
  for (const n of notes) {
    if (!n.reminder_at) continue;
    const [y, m, d] = n.reminder_at.split(' ')[0].split('-').map(Number);
    const key = `${y}-${m - 1}-${d}`;
    if (!reminderMap[key]) reminderMap[key] = [];
    reminderMap[key].push(n);
  }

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
                          className={`h-1.5 w-1.5 rounded-full ${n.reminder_sent ? 'bg-green-400' : 'bg-pink-400'}`}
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
