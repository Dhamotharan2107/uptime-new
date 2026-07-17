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

  const toggleAnswer = async (checkinId: number, newAnswer: 'right' | 'wrong') => {
    try {
      const token = getAuthCookie();
      
      // First get the checkin data to see current answer
      const checkinRes = await fetch(`/api/daily/checkins/${checkinId}`, {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
      });
      
      if (!checkinRes.ok) {
        console.error('Failed to get checkin:', checkinRes.statusText);
        return;
      }
      
      const checkinData = await checkinRes.json();
      const currentAnswer = (checkinData.answer || 'right').toLowerCase();
      
      // Only update if the new answer is different from current
      if (currentAnswer === newAnswer) {
        return;
      }
      
      // Now toggle the answer using the API
      await fetch(`/api/daily/checkins/${checkinId}/toggle-answer`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ answer: newAnswer }),
      });
      await load(selected);
    } catch (error) {
      console.error('Error toggling answer:', error);
    }
  };
