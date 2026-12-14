import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { api } from '../api.js';

const todayISO = () => new Date().toISOString().slice(0, 10);

export default function EventsPage({ events, setEvents, gradientCSS, notify }) {
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(todayISO());
  const [evTime, setEvTime] = useState('10:00');
  const [evRecurrence, setEvRecurrence] = useState('None');

  const handleAddEvent = async (e) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    const created = await api.createEvent({
      title: evTitle.trim(), date: evDate, time: evTime, category: 'Personal', recurrence: evRecurrence
    });
    setEvents([...events, created]);
    setEvTitle('');
    notify('Event scheduled!');
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleAddEvent} className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row gap-3">
        <input value={evTitle} onChange={(e) => setEvTitle(e.target.value)} placeholder="Event title" className="flex-1 px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
        <input type="date" value={evDate} onChange={(e) => setEvDate(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
        <input type="time" value={evTime} onChange={(e) => setEvTime(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
        <select value={evRecurrence} onChange={(e) => setEvRecurrence(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm">
          <option value="None">One-time</option><option value="Monthly">Monthly</option><option value="Yearly">Yearly</option>
        </select>
        <button type="submit" style={{ background: gradientCSS }} className="px-4 py-2 rounded-xl text-white text-sm font-semibold">Add Event</button>
      </form>
      {events.map((ev) => (
        <div key={ev.id} className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 flex justify-between items-center">
          <div>
            <p className="font-bold">{ev.title}</p>
            <p className="text-xs text-stone-500">{ev.date} • {ev.time} {ev.recurrence && ev.recurrence !== 'None' ? '• ' + ev.recurrence : ''}</p>
          </div>
          <button onClick={async () => { await api.deleteEvent(ev.id); setEvents(events.filter((x) => x.id !== ev.id)); }} className="text-stone-400 hover:text-rose-600">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
