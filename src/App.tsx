import { useEffect, useState } from 'react';
import { TaskBoard } from './components/TaskBoard';

// The whole app is the task board. This file only keeps the page-level dark mode class in step.
export default function App() {
  const [dark, setDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('sheettotask.theme');
      if (saved) return saved !== 'light';
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#131314' : '#f4f2ee');
  }, [dark]);

  return <TaskBoard dark={dark} onToggleDark={() => setDark((d) => !d)} />;
}
