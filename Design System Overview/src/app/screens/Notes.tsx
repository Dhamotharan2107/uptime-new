import { useState } from 'react';
import { Plus, Search, X, Edit2, Trash2, Clock } from 'lucide-react';
import BottomNav from '../components/BottomNav';

interface Note {
  id: number;
  title: string;
  content: string;
  color: string;
  createdAt: string;
}

export default function Notes() {
  const [notes, setNotes] = useState<Note[]>([
    {
      id: 1,
      title: 'Security Reminder',
      content: 'Update SSL certificates for api.example.com by next week',
      color: 'var(--card-purple)',
      createdAt: '2024-01-15 10:30 AM',
    },
    {
      id: 2,
      title: 'Password Change',
      content: 'Remember to change GitHub password - last changed 6 months ago',
      color: 'var(--card-pink)',
      createdAt: '2024-01-14 3:45 PM',
    },
    {
      id: 3,
      title: 'Backup Schedule',
      content: 'Weekly backup runs every Sunday at 2 AM. Check logs on Monday.',
      color: 'var(--card-yellow)',
      createdAt: '2024-01-12 9:00 AM',
    },
  ]);

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [newNote, setNewNote] = useState({ title: '', content: '', color: 'var(--card-purple)' });
  const [searchQuery, setSearchQuery] = useState('');

  const colors = [
    { name: 'Purple', value: 'var(--card-purple)' },
    { name: 'Pink', value: 'var(--card-pink)' },
    { name: 'Yellow', value: 'var(--card-yellow)' },
    { name: 'Green', value: 'var(--card-green)' },
    { name: 'Blue', value: 'var(--card-blue)' },
    { name: 'Coral', value: 'var(--card-coral)' },
  ];

  const handleAddNote = () => {
    if (newNote.title.trim() && newNote.content.trim()) {
      const note: Note = {
        id: Date.now(),
        title: newNote.title,
        content: newNote.content,
        color: newNote.color,
        createdAt: new Date().toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        }),
      };
      setNotes([note, ...notes]);
      setNewNote({ title: '', content: '', color: 'var(--card-purple)' });
      setShowAddModal(false);
    }
  };

  const handleUpdateNote = () => {
    if (editingNote && newNote.title.trim() && newNote.content.trim()) {
      setNotes(
        notes.map((n) =>
          n.id === editingNote.id
            ? { ...n, title: newNote.title, content: newNote.content, color: newNote.color }
            : n
        )
      );
      setEditingNote(null);
      setNewNote({ title: '', content: '', color: 'var(--card-purple)' });
      setShowAddModal(false);
    }
  };

  const handleDeleteNote = (id: number) => {
    setNotes(notes.filter((n) => n.id !== id));
  };

  const handleEditNote = (note: Note) => {
    setEditingNote(note);
    setNewNote({ title: note.title, content: note.content, color: note.color });
    setShowAddModal(true);
  };

  const filteredNotes = notes.filter(
    (note) =>
      note.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      note.content.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-background pb-20">
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-medium text-foreground">Notes</h1>
          <button
            onClick={() => {
              setShowAddModal(true);
              setEditingNote(null);
              setNewNote({ title: '', content: '', color: 'var(--card-purple)' });
            }}
            className="w-10 h-10 rounded-[10px] bg-primary flex items-center justify-center hover:opacity-90 transition-opacity"
          >
            <Plus size={20} className="text-primary-foreground" />
          </button>
        </div>

        <div className="relative">
          <Search
            size={20}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search notes..."
            className="w-full pl-12 pr-4 py-3 bg-card-surface2 rounded-[10px] text-foreground placeholder-muted border-none outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4">
          {filteredNotes.map((note, index) => (
            <div
              key={note.id}
              className="rounded-[14px] p-4 relative overflow-hidden slide-up"
              style={{ backgroundColor: note.color, animationDelay: `${index * 0.1}s` }}
            >
              <div className="flex items-start justify-between gap-3 mb-2">
                <h3 className="text-lg font-medium text-foreground flex-1">
                  {note.title}
                </h3>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleEditNote(note)}
                    className="w-8 h-8 rounded-lg bg-white/30 hover:bg-white/50 flex items-center justify-center transition-colors"
                  >
                    <Edit2 size={16} className="text-foreground" />
                  </button>
                  <button
                    onClick={() => handleDeleteNote(note.id)}
                    className="w-8 h-8 rounded-lg bg-white/30 hover:bg-destructive/70 flex items-center justify-center transition-colors"
                  >
                    <Trash2 size={16} className="text-foreground" />
                  </button>
                </div>
              </div>
              <p className="text-foreground/80 text-sm mb-3 line-clamp-3">
                {note.content}
              </p>
              <div className="flex items-center gap-1 text-xs text-foreground/60">
                <Clock size={12} />
                <span>{note.createdAt}</span>
              </div>
            </div>
          ))}

          {filteredNotes.length === 0 && (
            <div className="text-center py-12">
              <p className="text-muted text-lg">No notes found</p>
              <p className="text-muted text-sm mt-2">
                {searchQuery ? 'Try a different search' : 'Create your first note!'}
              </p>
            </div>
          )}
        </div>
      </div>

      {showAddModal && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-6"
          onClick={() => {
            setShowAddModal(false);
            setEditingNote(null);
          }}
        >
          <div
            className="w-full max-w-md bg-card rounded-[14px] p-6 space-y-6 scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-medium text-foreground">
                {editingNote ? 'Edit Note' : 'New Note'}
              </h3>
              <button
                onClick={() => {
                  setShowAddModal(false);
                  setEditingNote(null);
                }}
                className="w-8 h-8 rounded-lg bg-card-surface2 flex items-center justify-center"
              >
                <X size={20} className="text-foreground" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-foreground text-sm font-medium mb-2">
                  Title
                </label>
                <input
                  type="text"
                  value={newNote.title}
                  onChange={(e) => setNewNote({ ...newNote, title: e.target.value })}
                  placeholder="Enter note title"
                  className="w-full px-4 py-3 bg-input-background rounded-[10px] text-foreground placeholder-muted border-2 border-transparent focus:border-primary outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-foreground text-sm font-medium mb-2">
                  Content
                </label>
                <textarea
                  value={newNote.content}
                  onChange={(e) => setNewNote({ ...newNote, content: e.target.value })}
                  placeholder="Write your note here..."
                  rows={5}
                  className="w-full px-4 py-3 bg-input-background rounded-[10px] text-foreground placeholder-muted border-2 border-transparent focus:border-primary outline-none transition-colors resize-none"
                />
              </div>

              <div>
                <label className="block text-foreground text-sm font-medium mb-2">
                  Color
                </label>
                <div className="grid grid-cols-6 gap-2">
                  {colors.map((color) => (
                    <button
                      key={color.value}
                      onClick={() => setNewNote({ ...newNote, color: color.value })}
                      className={`h-10 rounded-lg transition-all ${
                        newNote.color === color.value
                          ? 'ring-2 ring-primary ring-offset-2 ring-offset-background scale-110'
                          : 'hover:scale-105'
                      }`}
                      style={{ backgroundColor: color.value }}
                      title={color.name}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setShowAddModal(false);
                  setEditingNote(null);
                  setNewNote({ title: '', content: '', color: 'var(--card-purple)' });
                }}
                className="flex-1 py-3 rounded-[10px] bg-card-surface2 text-foreground font-medium"
              >
                Cancel
              </button>
              <button
                onClick={editingNote ? handleUpdateNote : handleAddNote}
                className="flex-1 py-3 rounded-[10px] bg-primary text-primary-foreground font-medium"
              >
                {editingNote ? 'Update' : 'Create'}
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
