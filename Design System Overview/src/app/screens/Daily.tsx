import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Check, X } from 'lucide-react';
import BottomNav from '../components/BottomNav';

type Question = { id: number; question: string; active?: number };
type CheckinRow = { question_id: number; question: string; active?: number; checkin_id?: number; answer?: string };

function isoDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function monthLabel(d: Date) {
  return d.toLocaleString(undefined, { month: 'long', year: 'numeric' });
}

export default function Daily() {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [rows, setRows] = useState<CheckinRow[]>([]);
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selected, setSelected] = useState(() => isoDate(new Date()));
  const [questionText, setQuestionText] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const byId = useMemo(() => new Map(rows.map(r => [r.question_id, r])), [rows]);

  const load = async (date = selected) => {
    setLoading(true);
    try {
      const [qRes, cRes] = await Promise.all([
        fetch('/api/daily/questions'),
        fetch(`/api/daily/checkins?date=${encodeURIComponent(date)}`),
      ]);
      if (qRes.ok) setQuestions(await qRes.json());
      if (cRes.ok) setRows(await cRes.json());
    } finally {
      setLoading(false);
    }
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

  const saveDay = async () => {
    setSaving(true);
    try {
      await fetch('/api/daily/checkins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: selected,
          answers: questions.map(q => ({
            question_id: q.id,
            answer: (document.querySelector(`input[name="q-${q.id}"]:checked`) as HTMLInputElement)?.value || 'yes',
          })),
        }),
      });
      await load(selected);
    } finally {
      setSaving(false);
    }
  };

  const addQuestion = async () => {
    const text = questionText.trim();
    if (!text) return;
    await fetch('/api/daily/questions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: text }),
    });
    setQuestionText('');
    await load(selected);
  };

  return (
    <div className="page pb-32 md:pb-10">
      <div className="mx-auto w-full max-w-7xl space-y-4">
        <div className="page-title">
          <div>
            <h1>Daily Follow</h1>
            <div className="sub">Track yes/no habits by date. Add questions from the top and save each day.</div>
          </div>
          <div className="actions">
            <button className="btn btn-s" onClick={saveDay} disabled={saving}>
              {saving ? 'Saving...' : 'Save day'}
            </button>
          </div>
        </div>

        <section className="rounded-[28px] border border-border bg-card/90 p-4 shadow-sm backdrop-blur-md md:p-5">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
            <div className="min-w-0 flex-1">
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                <Plus size={14} />
                Add question
              </div>
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addQuestion();
                  }}
                  placeholder="Today spent 1 hour reading"
                  className="min-w-0 flex-1 rounded-2xl border border-border bg-background px-4 py-3 text-sm outline-none transition-colors focus:border-primary/60"
                />
                <button className="btn btn-p shrink-0" onClick={addQuestion} disabled={!questionText.trim()}>
                  Add Question
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:min-w-[340px]">
              <div className="rounded-2xl border border-border bg-white/5 px-4 py-3">
                <div className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Questions</div>
                <div className="mt-1 text-lg font-bold text-foreground">{questions.length}</div>
              </div>
              <div className="rounded-2xl border border-border bg-white/5 px-4 py-3">
                <div className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Selected</div>
                <div className="mt-1 text-lg font-bold text-foreground">{selected}</div>
              </div>
              <div className="hidden rounded-2xl border border-border bg-white/5 px-4 py-3 sm:block">
                <div className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Mode</div>
                <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-primary">
                  <CalendarDays size={15} />
                  Daily
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="grid gap-4 xl:grid-cols-[1.08fr_.92fr]">
          <section className="rounded-[28px] border border-border bg-card/90 p-4 shadow-sm backdrop-blur-md md:p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <button
                className="btn btn-s h-10 w-10 shrink-0 rounded-xl p-0"
                onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
                aria-label="Previous month"
              >
                <ChevronLeft size={18} />
              </button>
              <div className="text-sm font-bold text-foreground sm:text-base">{monthLabel(month)}</div>
              <button
                className="btn btn-s h-10 w-10 shrink-0 rounded-xl p-0"
                onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
                aria-label="Next month"
              >
                <ChevronRight size={18} />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground sm:text-[11px]">
              {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => <div key={d} className="py-1">{d}</div>)}
            </div>

            <div className="mt-2 grid grid-cols-7 gap-1">
              {days.map((day) => {
              const dateStr = isoDate(day);
              const active = dateStr === selected;
              const inMonth = day.getMonth() === month.getMonth();
              const hasNotes = (questions.length > 0);
              return (
                <button
                  key={dateStr}
                  onClick={() => setSelected(dateStr)}
                  className={`min-h-[50px] rounded-2xl border p-2 text-left transition-all duration-200 sm:min-h-[56px] ${active ? 'border-primary bg-primary/10 shadow-[0_0_0_1px_rgba(34,211,238,.18)]' : 'border-border bg-white/10 hover:bg-white/15'} ${!inMonth ? 'opacity-45' : ''}`}
                >
                  <div className={`flex items-start justify-between gap-2 text-[11px] font-semibold sm:text-sm ${active ? 'text-primary' : 'text-foreground'}`}>
                    <span>{day.getDate()}</span>
                    {active && <span className="mt-1 h-2 w-2 rounded-full bg-primary" />}
                  </div>
                  {hasNotes && inMonth && <div className="mt-2 h-1.5 w-1.5 rounded-full bg-muted-foreground/60" />}
                </button>
              );
              })}
            </div>
          </section>

          <section className="rounded-[28px] border border-border bg-card/90 p-4 shadow-sm backdrop-blur-md md:p-5">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-foreground">{selected}</div>
                <div className="mt-1 text-xs text-muted-foreground">Mark each question for this day.</div>
              </div>
              <div className="rounded-2xl border border-border bg-white/5 px-3 py-2 text-xs text-muted-foreground">
                {loading ? 'Loading...' : `${questions.length} item(s)`}
              </div>
            </div>

            {questions.length === 0 ? (
              <div className="rounded-2xl border border-border bg-white/5 p-4 text-sm text-muted-foreground">
                No daily questions yet. Add one above to start tracking.
              </div>
            ) : (
              <div className="space-y-3">
                {questions.map((q) => {
                  const row = byId.get(q.id);
                  const value = (row?.answer || 'yes').toLowerCase();
                  return (
                    <div key={q.id} className="rounded-2xl border border-border bg-white/5 p-3 sm:p-4">
                      <div className="mb-3 text-sm font-medium leading-6 text-foreground">
                        {q.question}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className={`flex cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-semibold transition-all ${value === 'yes' ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300' : 'border-border bg-background/40 text-muted-foreground hover:text-foreground'}`}>
                          <input type="radio" name={`q-${q.id}`} value="yes" defaultChecked={value === 'yes'} className="sr-only" />
                          <Check size={16} />
                          Yes
                        </label>
                        <label className={`flex cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-semibold transition-all ${value === 'no' ? 'border-rose-400/40 bg-rose-500/10 text-rose-300' : 'border-border bg-background/40 text-muted-foreground hover:text-foreground'}`}>
                          <input type="radio" name={`q-${q.id}`} value="no" defaultChecked={value === 'no'} className="sr-only" />
                          <X size={16} />
                          No
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      <BottomNav />
    </div>
  );
}
