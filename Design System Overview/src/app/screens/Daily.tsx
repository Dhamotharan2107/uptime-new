import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, X, Lock, Unlock, Check, X as XIcon, TrendingDown } from 'lucide-react';
import BottomNav from '../components/BottomNav';

type Question = {
  id: number;
  question: string;
  active?: number;
  schedule_type?: 'daily' | 'weekly' | 'specific';
  weekday?: number;
  start_date?: string;
};

type Checkin = {
  question_id: number;
  question?: string;
  checkin_date?: string;
  answer?: 'right' | 'wrong';
  restricted?: number;
  id?: number;
};

type Restriction = {
  question_id: number;
  question?: string;
  checkin_date?: string;
  answer?: 'right' | 'wrong';
  restricted: number;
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

function displayDate(dateStr: string) {
  const d = new Date(`${dateStr}T00:00:00`);
  return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
}

function weekdayIndex(dateStr: string) {
  return new Date(`${dateStr}T00:00:00`).getDay();
}

function labelForQuestion(q: Pick<Question, 'schedule_type' | 'weekday'>) {
  if (q.schedule_type === 'weekly') return `Every ${WEEKDAYS[q.weekday ?? 0]}`;
  if (q.schedule_type === 'specific') return 'Specific day';
  return 'Every day';
}

function isQuestionActiveOnDate(q: Question, dateStr: string) {
  if (q.start_date && dateStr < q.start_date) return false;
  if (q.schedule_type === 'weekly') return (q.weekday ?? 0) === weekdayIndex(dateStr);
  return true;
}

function getAuthCookie() {
  const cookies = document.cookie.split(';');
  const authCookie = cookies.find(c => c.trim().startsWith('token='));
  return authCookie ? authCookie.split('=')[1] : '';
}

export default function Daily() {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [restrictions, setRestrictions] = useState<Restriction[]>([]);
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
  const [questionStartDate, setQuestionStartDate] = useState(() => isoDate(new Date()));

  const byId = useMemo(() => new Map(checkins.map(r => [r.question_id, r])), [checkins]);

  const load = async (date = selected) => {
    const token = getAuthCookie();
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const [qRes, cRes, rRes] = await Promise.all([
      fetch('/api/daily/questions', { headers }),
      fetch(`/api/daily/checkins?date=${encodeURIComponent(date)}`, { headers }),
      fetch('/api/daily/restrictions', { headers }),
    ]);

    if (qRes.ok) setQuestions(await qRes.json());
    if (cRes.ok) setCheckins(await cRes.json());
    if (rRes.ok) setRestrictions(await rRes.json());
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
    return questions.filter(q => {
      if (!q.active && q.active !== 0) return true;
      return isQuestionActiveOnDate(q, selected);
    });
  }, [questions, selected]);

  const openAddQuestion = () => {
    setEditingQuestion(null);
    setQuestionText('');
    setScheduleType('daily');
    setWeekday(1);
    setQuestionStartDate(selected);
    setShowQuestionModal(true);
  };

  const openEditQuestion = (q: Question) => {
    setEditingQuestion(q);
    setQuestionText(q.question);
    setScheduleType(q.schedule_type || 'daily');
    setWeekday(q.weekday ?? 1);
    setQuestionStartDate(q.start_date || selected);
    setShowQuestionModal(true);
  };

  const saveQuestion = async () => {
    const token = getAuthCookie();
    const payload = { question: questionText.trim(), schedule_type: scheduleType, weekday, start_date: questionStartDate };
    if (!payload.question) return;
    const url = editingQuestion ? `/api/daily/questions/${editingQuestion.id}` : '/api/daily/questions';
    const method = editingQuestion ? 'PUT' : 'POST';
    await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    setShowQuestionModal(false);
    await load(selected);
  };

  const toggleAnswer = async (checkinId: number, answer: 'right' | 'wrong') => {
    const token = getAuthCookie();
    const payload = { answer };

    await fetch(`/api/daily/checkins/${checkinId}/toggle-answer`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    await load(selected);
  };

  const toggleRestriction = async (checkinId: number, restricted: boolean) => {
    const token = getAuthCookie();
    const payload = { restricted };

    await fetch(`/api/daily/checkins/${checkinId}/toggle-restrict`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    await load(selected);
  };

  const bulkRestrict = async (days: number, answerType: 'right' | 'wrong') => {
    const token = getAuthCookie();
    const payload = { days, answer_type: answerType };

    const resp = await fetch('/api/daily/restrict', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    if (resp.ok) {
      alert(`Successfully restricted ${days} days of ${answerType} answers`);
      await load(selected);
    } else {
      alert('Failed to restrict answers');
    }
  };

  const saveDay = async () => {
    const token = getAuthCookie();
    const answers = questionsForSelectedDay.map(q => {
      const checkin = byId.get(q.id);
      const currentAnswer = checkin?.answer || 'right';
      return {
        question_id: q.id,
        answer: currentAnswer,
        restricted: checkin?.restricted === 1,
      };
    });

    await fetch('/api/daily/checkins', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        date: selected,
        answers,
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
      <div className="px-5 pt-12 md:pt-8 pb-3 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black tracking-tight">Daily Follow</h1>
          <p className="text-xs text-muted-foreground mt-0.5">Click a day to check in. Add questions from the top. Use right/wrong for answers.</p>
        </div>
        <button onClick={openAddQuestion} className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
          <Plus size={18} />
        </button>
      </div>

      <div className="px-4 md:px-6">
        <div className="rounded-[20px] border border-border bg-card p-4 shadow-sm">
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

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground mb-2">
            {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => <div key={d} className="py-1">{d}</div>)}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {days.map((day) => {
              const dateStr = isoDate(day);
              const active = dateStr === selected;
              const inMonth = day.getMonth() === month.getMonth();
              const dayQuestions = questions.filter(q => {
                if (!q.active && q.active !== 0) return true;
                return isQuestionActiveOnDate(q, dateStr);
              });
              const hasItems = dayQuestions.length > 0;

              return (
                <button
                  key={dateStr}
                  onClick={() => { setSelected(dateStr); setShowDayModal(true); }}
                  className={`min-h-[54px] rounded-2xl border border-border bg-card p-2 text-left transition-all duration-200 sm:min-h-[62px] ${active ? 'border-primary bg-primary/10 ring-2 ring-primary/20' : ''} ${!inMonth ? 'opacity-40' : ''}`}
                >
                  <div className={`flex items-start justify-between gap-1 text-[11px] font-semibold sm:text-sm ${active ? 'text-primary' : 'text-foreground'}`}>
                    <span>{day.getDate()}</span>
                    {active && <span className="mt-1 h-2 w-2 rounded-full bg-primary" />}
                  </div>
                  {hasItems && <div className="mt-2 h-1.5 w-1.5 rounded-full bg-muted-foreground/50" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {showDayModal && (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/60 p-3 backdrop-blur-sm sm:items-center sm:p-6" onClick={() => setShowDayModal(false)}>
          <div className="w-full max-w-2xl rounded-[28px] border border-border bg-card p-4 shadow-2xl animate-[sheetUp_0.35s_cubic-bezier(0.16,1,0.3,1)] sm:p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Daily check-in</div>
                <h3 className="mt-1 text-lg font-black text-foreground">{displayDate(selected)}</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">Tap Right or Wrong to answer. Tap lock icon to restrict.</p>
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
                const checkin = byId.get(q.id);
                const value = (checkin?.answer || 'right').toLowerCase();
                const isRestricted = checkin?.restricted === 1;

                return (
                  <div key={q.id} className={`rounded-2xl border border-border bg-secondary/30 p-3 sm:p-4 ${isRestricted ? 'border-primary/30' : ''}`}>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <button className="text-left text-sm font-semibold text-foreground hover:text-primary transition-colors" onClick={() => openEditQuestion(q)}>
                        {q.question}
                      </button>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full border border-border bg-background/40 px-2.5 py-1 text-[10px] font-medium text-muted-foreground">
                          {labelForQuestion(q)}
                        </span>
                        <button
                          className={`p-1 rounded-lg transition-colors ${isRestricted ? 'text-primary' : 'text-muted-foreground hover:text-foreground'}`}
                          onClick={() => toggleRestriction(checkin?.id || q.id, !isRestricted)}
                          title={isRestricted ? "Unrestrict" : "Restrict"}
                        >
                          {isRestricted ? <Lock size={16} /> : <Unlock size={16} />}
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => toggleAnswer(checkin?.id || q.id, 'right')}
                        className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-4 py-3 text-sm font-semibold transition-all ${
                          value === 'right' ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-background/40 text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        <Check size={20} />
                        <span>Right</span>
                      </button>
                      <button
                        onClick={() => toggleAnswer(checkin?.id || q.id, 'wrong')}
                        className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-4 py-3 text-sm font-semibold transition-all ${
                          value === 'wrong' ? 'border-red-500 bg-red-500/10 text-red-500' : 'border-border bg-background/40 text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        <XIcon size={20} />
                        <span>Wrong</span>
                      </button>
                    </div>
                    {isRestricted && (
                      <div className="mt-2 flex items-center gap-1 text-[10px] text-primary">
                        <Lock size={12} />
                        <span>Restricted</span>
                      </div>
                    )}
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

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">Start date</label>
                <input
                  type="date"
                  className={inputCls}
                  value={questionStartDate}
                  onChange={(e) => setQuestionStartDate(e.target.value)}
                />
              </div>

              <div className="rounded-xl border border-border bg-secondary/40 p-3 text-xs text-muted-foreground">
                Choose <strong className="text-foreground">Every day</strong> for full daily tracking or <strong className="text-foreground">Specific weekday</strong> for Monday-only type questions.
                Earlier dates stay neutral and do not change color.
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
