import { useEffect, useMemo, useState } from 'react';
import BottomNav from '../components/BottomNav';

type Question = { id: number; question: string; active?: number };
type CheckinRow = { question_id: number; question: string; active?: number; checkin_id?: number; answer?: string };

function isoDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function Daily() {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [rows, setRows] = useState<CheckinRow[]>([]);
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selected, setSelected] = useState(() => isoDate(new Date()));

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

  const saveDay = async () => {
    await fetch('/api/daily/checkins', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        date: selected,
        answers: questions.map(q => ({ question_id: q.id, answer: (document.getElementById(`ans-${q.id}`) as HTMLSelectElement)?.value || 'yes' })),
      }),
    });
    await load(selected);
  };

  const addQuestion = async () => {
    const question = window.prompt('Daily question:');
    if (!question) return;
    await fetch('/api/daily/questions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    });
    await load(selected);
  };

  return (
    <div className="page">
      <div className="page-title">
        <div>
          <h1>Daily Follow</h1>
          <div className="sub">Create yes/no questions once, then mark them by calendar day.</div>
        </div>
        <div className="actions">
          <button className="btn btn-s" onClick={addQuestion}>+ Add Question</button>
          <button className="btn btn-p" onClick={saveDay}>Save day</button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_.85fr]">
        <section className="rounded-3xl bg-card/90 border border-border p-4">
          <div className="flex items-center justify-between mb-4">
            <button className="btn btn-s" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>&larr;</button>
            <div className="font-bold">{month.toLocaleString(undefined, { month: 'long', year: 'numeric' })}</div>
            <button className="btn btn-s" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>&rarr;</button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-gray-400 mb-2">
            {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => <div key={d} className="py-1">{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((day) => {
              const dateStr = isoDate(day);
              const active = dateStr === selected;
              const inMonth = day.getMonth() === month.getMonth();
              return (
                <button
                  key={dateStr}
                  onClick={() => setSelected(dateStr)}
                  className={`min-h-[56px] rounded-2xl border p-2 text-left transition-all ${active ? 'border-primary bg-primary/10' : 'border-border bg-white/5'} ${!inMonth ? 'opacity-50' : ''}`}
                >
                  <div className={`text-sm font-semibold ${active ? 'text-primary' : 'text-foreground'}`}>{day.getDate()}</div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="rounded-3xl bg-card/90 border border-border p-4">
          <div className="mb-4">
            <div className="font-bold">{selected}</div>
            <div className="text-xs text-muted-foreground mt-1">Pick yes or no for each question.</div>
          </div>
          <div className="space-y-3">
            {questions.length === 0 ? (
              <div className="rounded-2xl border border-border p-4 text-sm text-muted-foreground">
                No daily questions yet.
              </div>
            ) : questions.map((q) => {
              const row = byId.get(q.id);
              const value = (row?.answer || 'yes').toLowerCase();
              return (
                <div key={q.id} className="rounded-2xl border border-border p-3">
                  <div className="font-medium mb-2">{q.question}</div>
                  <select
                    id={`ans-${q.id}`}
                    defaultValue={value}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                  >
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <BottomNav />
    </div>
  );
}
