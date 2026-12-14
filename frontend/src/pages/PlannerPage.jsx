import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { api } from '../api.js';

export default function PlannerPage({ goals, setGoals, gradientCSS, notify }) {
  const [goalTitle, setGoalTitle] = useState('');
  const [goalQuarter, setGoalQuarter] = useState('Q4');

  const handleAddGoal = async (e) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    const created = await api.createGoal({ title: goalTitle.trim(), quarter: goalQuarter, progress: 0 });
    setGoals([created, ...goals]);
    setGoalTitle('');
    notify('Goal added!');
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleAddGoal} className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row gap-3">
        <input value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} placeholder="Add annual goal..." className="flex-1 px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
        <select value={goalQuarter} onChange={(e) => setGoalQuarter(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm">
          <option>Q1</option><option>Q2</option><option>Q3</option><option>Q4</option>
        </select>
        <button type="submit" style={{ background: gradientCSS }} className="px-4 py-2 rounded-xl text-white text-sm font-semibold">Add Goal</button>
      </form>
      {goals.map((g) => (
        <div key={g.id} className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-2">
          <div className="flex justify-between items-center font-bold">
            <span>[{g.quarter}] {g.title}</span>
            <div className="flex items-center gap-3">
              <span>{g.progress}%</span>
              <button onClick={async () => { await api.deleteGoal(g.id); setGoals(goals.filter((x) => x.id !== g.id)); }} className="text-stone-400 hover:text-rose-600">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
          <input
            type="range" min="0" max="100" step="5" value={g.progress}
            onChange={async (e) => {
              const updated = await api.updateGoal(g.id, Number(e.target.value));
              setGoals(goals.map((x) => (x.id === g.id ? updated : x)));
            }}
            className="w-full"
          />
        </div>
      ))}
    </div>
  );
}
