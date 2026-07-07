import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, X, Clock, Check, XCircle, Star, Zap } from 'lucide-react';
import BottomNav from '../components/BottomNav';
import { cn } from '../lib/utils';

type Question = {
  id: number;
  question: string;
  active?: number;
  schedule_type?: 'daily' | 'weekly' | 'specific';
  weekday?: number;
};

type DayRow = {
  question_id: number;
  question: string;
  active?: number;
  schedule_type?: 'daily' | 'weekly' | 'specific';
  weekday?: number;
  checkin_id?: number;
  answer?: string;
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function isoDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function monthLabel(d: Date) {
  return d.toLocaleString(undefined, { month: 'long', year: 'numeric' });
}

function weekdayIndex(dateStr: string) {
  return new Date(`${dateStr}T00:00:00`).getDay();
}

function labelForQuestion(q: Pick<Question, 'schedule_type' | 'weekday'>) {
  if (q.schedule_type === 'weekly') return `Every ${WEEKDAYS[q.weekday ?? 0]}`;
  if (q.schedule_type === 'specific') return 'Specific day';
  return 'Every day';
}

export default function Daily() {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [rows, setRows] = useState<DayRow[]>([]);
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selected, setSelected] = useState(() => isoDate(new Date()));
  const [showDayModal, setShowDayModal] = useState(false);
  const [showQuestionModal, setShowQuestionModal] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [questionText, setQuestionText] = useState('');
  const [scheduleType, setScheduleType] = useState<'daily' | 'weekly' | 'specific'>('daily');
  const [weekday, setWeekday] = useState(1);

  const byId = useMemo(() => new Map(rows.map(r => [r.question_id, r])), [rows]);

  const load = async (date = selected) => {
    const [qRes, cRes] = await Promise.all([
      fetch('/api/daily/questions'),
      fetch(`/api/daily/checkins?date=${encodeURIComponent(date)}`),
    ]);
    if (qRes.ok) setQuestions(await qRes.json());
    if (cRes.ok) setRows(await cRes.json());
  };

  useEffect(() => { load(); }, []);
  useEffect(() => { load(selected); }, [selected]);

  const days = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const start = new Date(first);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [month]);

  const questionsForSelectedDay = useMemo(() => {
    const wd = weekdayIndex(selected);
    return questions.filter(q => {
      if (!q.active && q.active !== 0) return true;
      if (q.schedule_type === 'weekly') return (q.weekday ?? 0) === wd;
      return true;
    });
  }, [questions, selected]);

  const openAddQuestion = () => {
    setEditingQuestion(null);
    setQuestionText('');
    setScheduleType('daily');
    setWeekday(1);
    setShowQuestionModal(true);
  };

  const openEditQuestion = (q: Question) => {
    setEditingQuestion(q);
    setQuestionText(q.question);
    setScheduleType(q.schedule_type || 'daily');
    setWeekday(q.weekday ?? 1);
    setShowQuestionModal(true);
  };

  const saveQuestion = async () => {
    const payload = { question: questionText.trim(), schedule_type: scheduleType, weekday };
    if (!payload.question) return;
    const url = editingQuestion ? `/api/daily/questions/${editingQuestion.id}` : '/api/daily/questions';
    const method = editingQuestion ? 'PUT' : 'POST';
    await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    setShowQuestionModal(false);
    await load(selected);
  };

  const saveDay = async () => {
    await fetch('/api/daily/checkins', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        date: selected,
        answers: questionsForSelectedDay.map(q => ({
          question_id: q.id,
          answer: (document.querySelector(`input[name="q-${q.id}"]:checked`) as HTMLInputElement)?.value || 'yes',
        })),
      }),
    });
    await load(selected);
    setShowDayModal(false);
  };

  return (
    <div className="page pb-32 md:pb-10">
      <div className="mx-auto w-full max-w-7xl space-y-4">
        <div className="page-title">
          <div>
            <h1>Daily Follow</h1>
            <div className="sub">Click a day to open a popup. Add questions from the top.</div>
          </div>
          <div className="actions">
            <button className="btn btn-s" onClick={openAddQuestion}>
              <Plus size={16} />
              Add
            </button>
          </div>
        </div>

        <section className="rounded-[28px] border border-border bg-card/90 p-4 shadow-sm backdrop-blur-md md:p-5">
          <div className="flex items-center justify-between gap-3">
            <button
              className="btn btn-s h-10 w-10 rounded-xl p-0"
              onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
              aria-label="Previous month"
            >
              <ChevronLeft size={18} />
            </button>
            <div className="flex items-center gap-2 text-sm font-bold text-foreground sm:text-base">
              <CalendarDays size={16} className="text-primary" />
              {monthLabel(month)}
            </div>
            <button
              className="btn btn-s h-10 w-10 rounded-xl p-0"
              onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
              aria-label="Next month"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground sm:text-[11px]">
            {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => <div key={d} className="py-1">{d}</div>)}
          </div>

          <div className="mt-2 grid grid-cols-7 gap-1">
            {days.map((day) => {
              const dateStr = isoDate(day);
              const active = dateStr === selected;
              const inMonth = day.getMonth() === month.getMonth();
              const hasItems = questions.filter(q => q.schedule_type !== 'weekly' || (q.weekday ?? 0) === day.getDay()).length > 0;
              return (
                <button
                  key={dateStr}
                  onClick={() => {
                    setSelected(dateStr);
                    setShowDayModal(true);
                  }}
                  className={`min-h-[54px] rounded-2xl border p-2 text-left transition-all duration-200 sm:min-h-[62px] ${active ? 'border-primary bg-primary/10 shadow-[0_0_0_1px_rgba(34,211,238,.18)]' : 'border-border bg-white/10 hover:bg-white/15'} ${!inMonth ? 'opacity-45' : ''}`}
                >
                  <div className={`flex items-start justify-between gap-2 text-[11px] font-semibold sm:text-sm ${active ? 'text-primary' : 'text-foreground'}`}>
                    <span>{day.getDate()}</span>
                    {active && <span className="mt-1 h-2 w-2 rounded-full bg-primary" />}
                  </div>
                  {hasItems && <div className="mt-2 h-1.5 w-1.5 rounded-full bg-muted-foreground/60" />}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {showDayModal && (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/50 p-3 backdrop-blur-sm sm:items-center sm:p-6" onClick={() => setShowDayModal(false)}>
          <div className="w-full max-w-2xl rounded-[28px] border border-border bg-card p-4 shadow-2xl sm:p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Daily check-in</div>
                <h3 className="mt-1 text-xl font-bold text-foreground">{selected}</h3>
                <p className="mt-1 text-xs text-muted-foreground">Tap yes or no for each question, then save.</p>
              </div>
              <div className="flex items-center gap-2">
                <button className="btn btn-s" onClick={openAddQuestion}>
                  <Plus size={16} />
                </button>
                <button className="btn btn-s" onClick={() => setShowDayModal(false)}>
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="space-y-3 max-h-[60vh] overflow-auto pr-1">
              {questionsForSelectedDay.length === 0 ? (
                <div className="rounded-2xl border border-border bg-white/5 p-4 text-sm text-muted-foreground">
                  No questions scheduled for this day.
                </div>
              ) : questionsForSelectedDay.map((q) => {
                const row = byId.get(q.id);
                const value = (row?.answer || 'yes').toLowerCase();
                return (
                  <div key={q.id} className="rounded-2xl border border-border bg-white/5 p-3 sm:p-4">
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                      <button className="text-left text-sm font-medium text-foreground" onClick={() => openEditQuestion(q)}>
                        {q.question}
                      </button>
                      <span className="rounded-full border border-border bg-background/40 px-2.5 py-1 text-[11px] text-muted-foreground">
                        {labelForQuestion(q)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className={`flex cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-semibold transition-all ${value === 'yes' ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300' : 'border-border bg-background/40 text-muted-foreground hover:text-foreground'}`}>
                        <input type="radio" name={`q-${q.id}`} value="yes" defaultChecked={value === 'yes'} className="sr-only" />
                        Yes
                      </label>
                      <label className={`flex cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-semibold transition-all ${value === 'no' ? 'border-rose-400/40 bg-rose-500/10 text-rose-300' : 'border-border bg-background/40 text-muted-foreground hover:text-foreground'}`}>
                        <input type="radio" name={`q-${q.id}`} value="no" defaultChecked={value === 'no'} className="sr-only" />
                        No
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button className="btn btn-s" onClick={() => setShowDayModal(false)}>Close</button>
              <button className="btn btn-p" onClick={saveDay}>Save day</button>
            </div>
          </div>
        </div>
      )}

      {showQuestionModal && (
        <div className="fixed inset-0 z-[130] flex items-end justify-center bg-black/50 p-3 backdrop-blur-sm sm:items-center sm:p-6" onClick={() => setShowQuestionModal(false)}>
          <div className="w-full max-w-xl rounded-[28px] border border-border bg-card p-4 shadow-2xl sm:p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
                  {editingQuestion ? 'Edit question' : 'Add question'}
                </div>
                <h3 className="mt-1 text-xl font-bold text-foreground">
                  {editingQuestion ? 'Update daily question' : 'Create daily question'}
                </h3>
              </div>
              <button className="btn btn-s" onClick={() => setShowQuestionModal(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3">
              <div className="f">
                <label>Question</label>
                <input
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  placeholder="Today spent 1 hour reading"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="f">
                  <label>Repeat</label>
                  <select value={scheduleType} onChange={(e) => setScheduleType(e.target.value as any)}>
                    <option value="daily">Every day</option>
                    <option value="weekly">Specific weekday</option>
                    <option value="specific">Specific day only</option>
                  </select>
                </div>
                <div className="f">
                  <label>Weekday</label>
                  <select value={weekday} onChange={(e) => setWeekday(Number(e.target.value))} disabled={scheduleType !== 'weekly'}>
                    {WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
                  </select>
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-white/5 p-3 text-xs text-muted-foreground">
                Choose <strong className="text-foreground">Every day</strong> for full daily tracking or <strong className="text-foreground">Specific weekday</strong> for Monday-only type questions.
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                <button className="btn btn-s" onClick={() => setShowQuestionModal(false)}>Cancel</button>
                <button className="btn btn-p" onClick={saveQuestion} disabled={!questionText.trim()}>
                  {editingQuestion ? 'Update' : 'Add'}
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
