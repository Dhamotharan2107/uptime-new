import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import BottomNav from '../components/BottomNav';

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

function getDayColor(questionsForDay: Question[], rows: DayRow[]): string {
  const dayQuestions = questionsForDay.filter(q => q.schedule_type !== 'weekly' || (q.weekday ?? 0) === day.getDay());
  if (dayQuestions.length === 0) return '';
  
  let correct = 0;
  dayQuestions.forEach(q => {
    const row = rows.find(r => r.question_id === q.id);
    if (row?.answer?.toLowerCase() === 'yes') correct++;
  });
  
  const percentage = correct / dayQuestions.length;
  if (percentage === 1) return 'bg-emerald-500 border-emerald-500/50 text-emerald-400';
  if (percentage >= 0.75) return 'bg-emerald-400 border-emerald-400/50 text-emerald-300';
  if (percentage >= 0.5) return 'bg-yellow-400 border-yellow-400/50 text-yellow-300';
  if (percentage >= 0.25) return 'bg-orange-400 border-orange-400/50 text-orange-300';
  return 'bg-red-500 border-red-500/50 text-red-400';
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
  }, [month, rows, questions]);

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

  const inputCls = 'w-full rounded-xl border border-border bg-secondary px-3.5 py-3 text-sm text-foreground outline-none focus:border-primary/40 transition-colors';
  const btnSecondary = 'flex items-center justify-center gap-1.5 rounded-xl border border-border bg-secondary px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-secondary/80 transition-all';
  const btnPrimary = 'flex items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm disabled:opacity-50 transition-all';
  const btnIcon = 'flex h-9 w-9 items-center justify-center rounded-xl bg-card border border-border text-muted-foreground hover:text-foreground transition-all';

  return (
    <div className="min-h-screen bg-background pb-32 md:pb-8 md:ml-64 text-foreground">
      {/* Header */}
      <div className="px-5 pt-12 md:pt-8 pb-3 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black tracking-tight">Daily Follow</h1>
          <p className="text-xs text-muted-foreground mt-0.5">Click a day to check in. Add questions from the top.</p>
        </div>
        <button onClick={openAddQuestion} className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
          <Plus size={18} />
        </button>
      </div>

      {/* Calendar card */}
      <div className="px-4 md:px-6">
        <div className="rounded-[20px] border border-border bg-card p-4 shadow-sm">
          {/* Month nav */}
          <div className="flex items-center justify-between gap-3 mb-4">
            <button
              className={btnIcon}
              onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
              aria-label="Previous month"
            >
              <ChevronLeft size={18} />
            </button>
            <div className="flex items-center gap-2 text-sm font-bold text-foreground">
              <CalendarDays size={15} className="text-primary" />
              {monthLabel(month)}
            </div>
            <button
              className={btnIcon}
              onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
              aria-label="Next month"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground mb-2">
            {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => <div key={d} className="py-1">{d}</div>)}
          </div>

          {/* Day grid */}
          <div className="grid grid-cols-7 gap-1">
            {days.map((day) => {
              const dateStr = isoDate(day);
              const active = dateStr === selected;
              const inMonth = day.getMonth() === month.getMonth();
              
              const wd = weekdayIndex(dateStr);
              const dayQuestions = questions.filter(q => {
                if (!q.active && q.active !== 0) return true;
                if (q.schedule_type === 'weekly') return (q.weekday ?? 0) === wd;
                return true;
              });
              const dayRows = rows.filter(r => r.question_id !== undefined);
              const dayColors = getDayColor(dayQuestions, dayRows);
              const hasItems = dayQuestions.length > 0;
              
              return (
                <button
                  key={dateStr}
                  onClick={() => { setSelected(dateStr); setShowDayModal(true); }}
                  className={`min-h-[54px] rounded-2xl border p-2 text-left transition-all duration-200 sm:min-h-[62px] ${active ? 'border-primary bg-primary/10' : dayColors} ${!inMonth ? 'opacity-40' : ''}`}
                >
                  <div className={`flex items-start justify-between gap-1 text-[11px] font-semibold sm:text-sm ${active ? 'text-primary' : 'text-foreground'}`}>
                    <span>{day.getDate()}</span>
                    {active && <span className="mt-1 h-2 w-2 rounded-full bg-primary" />}
                  </div>
                  {hasItems && <div className={`mt-2 h-1.5 w-1.5 rounded-full ${dayColors.split(' ').find(c => c.startsWith('bg-')) || 'bg-muted-foreground/50'}`} />}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Day check-in modal */}
      {showDayModal && (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/60 p-3 backdrop-blur-sm sm:items-center sm:p-6" onClick={() => setShowDayModal(false)}>
          <div className="w-full max-w-2xl rounded-[28px] border border-border bg-card p-4 shadow-2xl animate-[sheetUp_0.35s_cubic-bezier(0.16,1,0.3,1)] sm:p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Daily check-in</div>
                <h3 className="mt-1 text-lg font-black text-foreground">{selected}</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">Tap checkmark or X for each question, then save.</p>
              </div>
              <div className="flex items-center gap-2">
                <button className={btnIcon} onClick={openAddQuestion}><Plus size={16} /></button>
                <button className={btnIcon} onClick={() => setShowDayModal(false)}><X size={16} /></button>
              </div>
            </div>

            <div className="space-y-3 max-h-[60vh] overflow-auto pr-1">
              {questionsForSelectedDay.length === 0 ? (
                <div className="rounded-2xl border border-border bg-secondary/40 p-4 text-sm text-muted-foreground text-center">
                  No questions scheduled for this day.
                </div>
              ) : questionsForSelectedDay.map((q) => {
                const row = byId.get(q.id);
                const value = (row?.answer || 'yes').toLowerCase();
                return (
                  <div key={q.id} className="rounded-2xl border border-border bg-secondary/30 p-3 sm:p-4">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <button className="text-left text-sm font-semibold text-foreground hover:text-primary transition-colors" onClick={() => openEditQuestion(q)}>
                        {q.question}
                      </button>
                      <span className="rounded-full border border-border bg-background/40 px-2.5 py-1 text-[10px] font-medium text-muted-foreground">
                        {labelForQuestion(q)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-all ${value === 'yes' ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-400' : 'border-border bg-background/40 text-muted-foreground hover:text-foreground'}`}>
                        <input type="radio" name={`q-${q.id}`} value="yes" defaultChecked={value === 'yes'} className="sr-only" />
                        <span className="text-lg">✓</span>
                      </label>
                      <label className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-all ${value === 'no' ? 'border-rose-400/40 bg-rose-500/10 text-rose-400' : 'border-border bg-background/40 text-muted-foreground hover:text-foreground'}`}>
                        <input type="radio" name={`q-${q.id}`} value="no" defaultChecked={value === 'no'} className="sr-only" />
                        <span className="text-lg">✗</span>
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button className={btnSecondary} onClick={() => setShowDayModal(false)}>Close</button>
              <button className={btnPrimary} onClick={saveDay}>Save day</button>
            </div>
          </div>
        </div>
      )}

      {/* Add/edit question modal */}
      {showQuestionModal && (
        <div className="fixed inset-0 z-[130] flex items-end justify-center bg-black/60 p-3 backdrop-blur-sm sm:items-center sm:p-6" onClick={() => setShowQuestionModal(false)}>
          <div className="w-full max-w-xl rounded-[28px] border border-border bg-card p-4 shadow-2xl animate-[sheetUp_0.35s_cubic-bezier(0.16,1,0.3,1)] sm:p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
                  {editingQuestion ? 'Edit question' : 'Add question'}
                </div>
                <h3 className="mt-1 text-lg font-black text-foreground">
                  {editingQuestion ? 'Update daily question' : 'Create daily question'}
                </h3>
              </div>
              <button className={btnIcon} onClick={() => setShowQuestionModal(false)}><X size={16} /></button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">Question</label>
                <input
                  className={inputCls}
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  placeholder="Today spent 1 hour reading"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">Repeat</label>
                  <select className={inputCls} value={scheduleType} onChange={(e) => setScheduleType(e.target.value as any)}>
                    <option value="daily">Every day</option>
                    <option value="weekly">Specific weekday</option>
                    <option value="specific">Specific day only</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">Weekday</label>
                  <select className={inputCls} value={weekday} onChange={(e) => setWeekday(Number(e.target.value))} disabled={scheduleType !== 'weekly'}>
                    {WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
                  </select>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-secondary/40 p-3 text-xs text-muted-foreground">
                Choose <strong className="text-foreground">Every day</strong> for full daily tracking or <strong className="text-foreground">Specific weekday</strong> for Monday-only type questions.
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                <button className={btnSecondary} onClick={() => setShowQuestionModal(false)}>Cancel</button>
                <button className={btnPrimary} onClick={saveQuestion} disabled={!questionText.trim()}>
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
