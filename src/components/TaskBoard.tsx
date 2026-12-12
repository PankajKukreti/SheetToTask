import { useEffect, useMemo, useRef, useState, Fragment } from 'react';
import { TaskReport } from './TaskReport';
import { ImportDialog } from './ImportDialog';
import { SyncButton } from './SyncButton';
import { RepeatingPanel } from './RepeatingPanel';
import type { SimpleTaskRow, SortMode } from '../types';
import { getTagColorVar, PRESET_TAGS } from '../lib/tags';
import {
  TODAY,
  addDays,
  addMonthsKeepDay,
  REPEAT_PLANS,
  repeatPlan,
  repeatDate,
  isDailyRepeat,
  DAILY_AHEAD,
  shiftMonth,
  formatMonthTitle,
  getMonthGridCells,
  formatDayHeader,
  formatThreeDayRange,
} from '../lib/dates';
import { splitTitleAndDetail, extractUrls, renderDetailWithLinks } from '../lib/taskText';
import { buildFourColumnCsv, sortTasksList } from '../lib/csv';
import { SAMPLE_TASKS } from '../data/sampleTasks';
import { useCloudSync } from '../data/cloudSync';
import {
  AlignLeft,
  ArrowLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Columns2,
  Download,
  ExternalLink,
  GripVertical,
  LayoutGrid,
  Moon,
  Plus,
  Upload,
  Search,
  Sun,
  Table,
  Tag,
  Repeat,
  PieChart,
  Trash2,
  StickyNote,
  X,
} from 'lucide-react';

interface ActiveDragState {
  task: SimpleTaskRow;
  x: number;
  y: number;
  width: number;
  sourceDate: string;
}

interface DropTargetState {
  date: string;
  index: number;
}

type BoardTheme = 'light' | 'darker';
type BoardViewMode = 'split' | '3day' | 'month' | 'report';

const STORAGE_KEY = 'sheettotask.tasks.v1';
const THEME_STORAGE_KEY = 'sheettotask.theme';
const LAST_TAG_KEY = 'sheettotask.lastTag';
const MAX_CALENDAR_TASKS = 3;

interface TaskBoardProps {
  dark: boolean;
  onToggleDark: () => void;
}

export function TaskBoard({ dark, onToggleDark }: TaskBoardProps) {
  const [tasks, setTasks] = useState<SimpleTaskRow[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return SAMPLE_TASKS;
  });

  const [boardTheme, setBoardTheme] = useState<BoardTheme>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light') return 'light';
      if (saved === 'darker' || saved === 'dim') return 'darker';
      // No choice saved yet: follow the laptop / phone setting
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'darker' : 'light';
    } catch {
      return dark ? 'darker' : 'light';
    }
  });

  const themeChosenRef = useRef<boolean>(
    (() => {
      try {
        return !!localStorage.getItem(THEME_STORAGE_KEY);
      } catch {
        return false;
      }
    })()
  );

  const [viewMode, setViewMode] = useState<BoardViewMode>('3day');
  const [selectedDate, setSelectedDate] = useState<string>(TODAY);
  const [windowStart, setWindowStart] = useState<string>(addDays(TODAY, -1)); // today sits in the middle
  const [monthCursor, setMonthCursor] = useState<string>(TODAY.slice(0, 7));

  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [hiddenTags, setHiddenTags] = useState<Record<string, boolean>>({});
  const [sortMode, setSortMode] = useState<SortMode>('manual');
  const [keepShowAllDates, setKeepShowAllDates] = useState<boolean>(false);

  const [activeDrag, setActiveDrag] = useState<ActiveDragState | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTargetState | null>(null);
  const [justDroppedId, setJustDroppedId] = useState<string | null>(null);
  const [showCompletedByDay, setShowCompletedByDay] = useState<Record<string, boolean>>({});
  const [showSheetView, setShowSheetView] = useState(false);

  // Quick 1-line inline title composer (Keep Panel & 3-Day column)

  // Full-Screen Google-Style Distraction-Free Task Editor (Create or Edit)
  const [editorMode, setEditorMode] = useState<'create' | 'edit' | null>(null);
  const [editorTaskId, setEditorTaskId] = useState<string | null>(null);
  const [editorDate, setEditorDate] = useState<string>(TODAY);
  const [editorDone, setEditorDone] = useState<boolean>(false);
  const [editorTag, setEditorTag] = useState<string>('Work');
  const [editorTitle, setEditorTitle] = useState<string>('');
  const [editorNote, setEditorNote] = useState<string>(''); // what happened (shown in Report)
  // Snapshot of the task when the edit screen opened, to spot what changed
  const editorOriginalRef = useRef<{ title: string; notes: string; note: string; tag: string; done: boolean } | null>(null);
  const [autoUnticked, setAutoUnticked] = useState(false); // a done task was edited, so it was un-ticked
  const doneDecidedRef = useRef(false); // user already chose done / not done in the banner
  type EditorPrompt = 'scope' | 'done' | 'delete';
  const [editorPrompt, setEditorPrompt] = useState<EditorPrompt | null>(null);
  const saveChoicesRef = useRef<{ scope?: 'one' | 'all'; keepDone?: boolean }>({});
  const [editorNotes, setEditorNotes] = useState<string>('');
  const [editorRepeatEvery, setEditorRepeatEvery] = useState<number | null>(null); // null = one-time; 0 = daily; else months
  const [editorRepeatOpen, setEditorRepeatOpen] = useState<boolean>(false);
  // Warning shown when a repeating task's repeat is changed while editing; holds the option to go back to
  const [repeatWarn, setRepeatWarn] = useState<{ previous: number | null } | null>(null);
  const [lastTag, setLastTag] = useState<string>(() => {
    try {
      return localStorage.getItem(LAST_TAG_KEY) || '';
    } catch {
      return '';
    }
  });
  const editorDateInputRef = useRef<HTMLInputElement | null>(null);

  const colRefs = useRef<Record<string, HTMLElement | null>>({});
  const keepPanelRef = useRef<HTMLElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const pendingDragRef = useRef<{
    task: SimpleTaskRow;
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
    width: number;
    sourceDate: string;
  } | null>(null);
  const activeDragRef = useRef<ActiveDragState | null>(null);
  const dropTargetRef = useRef<DropTargetState | null>(null);
  const tasksRef = useRef<SimpleTaskRow[]>(tasks);
  tasksRef.current = tasks;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      // ignore
    }
  }, [tasks]);

  useEffect(() => {
    try {
      // Remember only a choice the user made with the switch
      if (themeChosenRef.current) localStorage.setItem(THEME_STORAGE_KEY, boardTheme);
    } catch {
      // ignore
    }
    const wantGlobalDark = boardTheme !== 'light';
    if (wantGlobalDark !== dark) {
      onToggleDark();
    }
  }, [boardTheme, dark, onToggleDark]);

  useEffect(() => {
    if (!editorMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditorMode(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editorMode]);

  const cycleTheme = () => {
    themeChosenRef.current = true;
    setBoardTheme((cur) => (cur === 'light' ? 'darker' : 'light'));
  };

  // Until the user picks a theme, follow the device if it switches light/dark
  useEffect(() => {
    if (themeChosenRef.current) return;
    try {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onChange = () => {
        if (!themeChosenRef.current) setBoardTheme(mq.matches ? 'darker' : 'light');
      };
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    } catch {
      return undefined;
    }
  }, []);

  const [threeDaySlideDir, setThreeDaySlideDir] = useState<'next' | 'prev' | null>(null);
  const wheelAccumRef = useRef(0);
  const wheelLockUntilRef = useRef(0);
  const touchSwipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const slideTimerRef = useRef<number | null>(null);

  const stepThreeDays = (delta: number) => {
    if (!delta) return;
    if (slideTimerRef.current) window.clearTimeout(slideTimerRef.current);
    setThreeDaySlideDir(null);
    setWindowStart((d) => addDays(d, delta));
    window.requestAnimationFrame(() => {
      setThreeDaySlideDir(delta > 0 ? 'next' : 'prev');
      slideTimerRef.current = window.setTimeout(() => {
        setThreeDaySlideDir(null);
      }, 670);
    });
  };

  useEffect(() => {
    if (editorMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if ((e.key === 'n' || e.key === 'N') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        openCreateScreenRef.current();
        return;
      }
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const dir = e.key === 'ArrowRight' ? 1 : -1;
      e.preventDefault();
      if (viewMode === '3day') {
        stepThreeDays(dir);
      } else if (viewMode === 'split') {
        const next = addDays(selectedDateRef.current, dir);
        setSelectedDate(next);
        setMonthCursor(next.slice(0, 7));
        setKeepShowAllDates(false);
      } else {
        setMonthCursor((m) => shiftMonth(m, dir));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode, editorMode]);

  const threeDays = useMemo(
    () => [windowStart, addDays(windowStart, 1), addDays(windowStart, 2)],
    [windowStart]
  );
  const monthGridCells = useMemo(() => getMonthGridCells(monthCursor), [monthCursor]);

  const visibleDatesRef = useRef<string[]>(threeDays);
  visibleDatesRef.current =
    viewMode === '3day' ? threeDays : monthGridCells.map((c) => c.date);
  const viewModeRef = useRef<BoardViewMode>(viewMode);
  viewModeRef.current = viewMode;
  const selectedDateRef = useRef<string>(selectedDate);
  selectedDateRef.current = selectedDate;

  // Tags that have at least one task (the filter bar shows only these)
  // Open tasks per tag (done tasks are not counted); a repeating task counts once
  const openTagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    const seenRepeat = new Set<string>();
    tasks.forEach((t) => {
      const clean = (t.tag || '').trim();
      if (!clean || t.done) return;
      if (t.repeatId) {
        if (seenRepeat.has(t.repeatId) || t.repeatEnded) return;
        seenRepeat.add(t.repeatId);
      }
      counts.set(clean.toLowerCase(), (counts.get(clean.toLowerCase()) || 0) + 1);
    });
    return counts;
  }, [tasks]);

  const usedTags = useMemo(() => {
    const map = new Map<string, string>();
    tasks.forEach((t) => {
      if (t.done) return;
      const clean = (t.tag || '').trim();
      if (clean && !map.has(clean.toLowerCase())) map.set(clean.toLowerCase(), clean);
    });
    const order = PRESET_TAGS.map((p) => p.name.toLowerCase());
    return Array.from(map.values()).sort((a, b) => {
      const ia = order.indexOf(a.toLowerCase());
      const ib = order.indexOf(b.toLowerCase());
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
    });
  }, [tasks]);

  const availableTags = useMemo(() => {
    const map = new Map<string, string>();
    PRESET_TAGS.forEach((p) => map.set(p.name.toLowerCase(), p.name));
    tasks.forEach((t) => {
      const clean = (t.tag || '').trim();
      if (clean && !map.has(clean.toLowerCase())) {
        map.set(clean.toLowerCase(), clean);
      }
    });
    return Array.from(map.values());
  }, [tasks]);

  const flashDroppedCard = (id: string, ms = 620) => {
    setJustDroppedId(id);
    window.setTimeout(() => {
      setJustDroppedId((cur) => (cur === id ? null : cur));
    }, ms);
  };

  const moveTask = (taskId: string, targetDate: string, targetIndex?: number) => {
    if (!targetDate) return;
    setTasks((prev) => {
      const moving = prev.find((t) => t.id === taskId);
      if (!moving) return prev;

      const others = prev.filter((t) => t.id !== taskId);
      const destActive = others
        .filter((t) => t.date === targetDate && !t.done)
        .sort((a, b) => a.order - b.order);
      const destDone = others
        .filter((t) => t.date === targetDate && t.done)
        .sort((a, b) => a.order - b.order);

      const updatedMoving: SimpleTaskRow = { ...moving, date: targetDate };

      if (moving.done) {
        destDone.push(updatedMoving);
      } else {
        const idx =
          typeof targetIndex === 'number'
            ? Math.max(0, Math.min(targetIndex, destActive.length))
            : destActive.length;
        destActive.splice(idx, 0, updatedMoving);
      }

      const reindexedDest = [...destActive, ...destDone].map((item, i) => ({
        ...item,
        order: i + 1,
      }));

      const nonDest = others.filter((t) => t.date !== targetDate);
      return [...nonDest, ...reindexedDest];
    });
    flashDroppedCard(taskId);
  };

  const openCreateScreen = (prefillDate?: string) => {
    const targetDate =
      prefillDate || (viewMode === '3day' ? (threeDays.includes(TODAY) ? TODAY : threeDays[1]) : selectedDate);
    const activeVisibleTag = availableTags.find((t) => !hiddenTags[t.toLowerCase()]);
    setEditorMode('create');
    setEditorTaskId(null);
    setEditorDate(targetDate);
    setEditorDone(false);
    setEditorTag(lastTag || activeVisibleTag || 'Work');
    setEditorTitle('');
    setEditorNote('');
    setEditorNotes('');
    editorOriginalRef.current = null;
    setAutoUnticked(false);
    setEditorPrompt(null);
    saveChoicesRef.current = {};
    setEditorRepeatEvery(null);
    setEditorRepeatOpen(false);
    setRepeatWarn(null);
  };

  const openTaskEditor = (task: SimpleTaskRow) => {
    const { title, detail } = splitTitleAndDetail(task.text);
    setEditorMode('edit');
    setEditorTaskId(task.id);
    setEditorDate(task.date);
    setEditorDone(task.done);
    setEditorTag(task.tag || '');
    setEditorTitle(title);
    setEditorNotes(detail);
    setEditorNote(task.note || '');
    editorOriginalRef.current = { title, notes: detail, note: task.note || '', tag: task.tag || '', done: task.done };
    setAutoUnticked(false);
    setEditorPrompt(null);
    saveChoicesRef.current = {};
    setEditorRepeatEvery(task.repeatId ? task.repeatEvery ?? 1 : null);
    setEditorRepeatOpen(false);
    setRepeatWarn(null);
  };

  // Daily repeats keep going until stopped: top them up so there are always DAILY_AHEAD days ahead.
  useEffect(() => {
    const horizon = addDays(TODAY, DAILY_AHEAD - 1);
    const lastBySeries = new Map<string, SimpleTaskRow>();
    tasks.forEach((t) => {
      if (!isDailyRepeat(t) || t.repeatEnded) return;
      const cur = lastBySeries.get(t.repeatId!);
      if (!cur || t.date > cur.date) lastBySeries.set(t.repeatId!, t);
    });
    const extra: SimpleTaskRow[] = [];
    lastBySeries.forEach((last) => {
      let date = last.date;
      let index = last.repeatIndex || 1;
      while (date < horizon) {
        date = addDays(date, 1);
        index += 1;
        extra.push({ ...last, id: `${last.repeatId}-${index}`, date, done: false, repeatIndex: index, repeatTotal: index, order: 99 });
      }
    });
    if (extra.length > 0) setTasks((prev) => [...prev, ...extra]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const editingTask = editorMode === 'edit' && editorTaskId ? tasks.find((t) => t.id === editorTaskId) : undefined;

  const openCreateScreenRef = useRef(() => openCreateScreen());
  openCreateScreenRef.current = () => openCreateScreen();

  // Unticked tasks from days before today
  const overdueTasks = tasks.filter((t) => !t.done && t.date < TODAY && !isDailyRepeat(t));
  const moveOverdueToToday = () => {
    setTasks((prev) => {
      let order = prev.filter((t) => t.date === TODAY).length;
      return prev.map((t) => (!t.done && t.date < TODAY && !isDailyRepeat(t) ? { ...t, date: TODAY, order: ++order } : t));
    });
  };

  const openTaskEditorRef = useRef(openTaskEditor);
  openTaskEditorRef.current = openTaskEditor;

  useEffect(() => {
    const computeHit = (clientX: number, clientY: number, draggedId: string): DropTargetState | null => {
      const mode = viewModeRef.current;

      if (mode === 'split' && keepPanelRef.current) {
        const kr = keepPanelRef.current.getBoundingClientRect();
        if (
          clientX >= kr.left &&
          clientX <= kr.right &&
          clientY >= kr.top &&
          clientY <= kr.bottom
        ) {
          const hitDate = selectedDateRef.current;
          const activeIds = tasksRef.current
            .filter((t) => t.date === hitDate && !t.done && t.id !== draggedId)
            .sort((a, b) => a.order - b.order)
            .map((t) => t.id);

          let insertIdx = activeIds.length;
          for (let i = 0; i < activeIds.length; i++) {
            const cardEl = cardRefs.current[activeIds[i]];
            if (!cardEl) continue;
            const cr = cardEl.getBoundingClientRect();
            if (clientY < cr.top + cr.height / 2) {
              insertIdx = i;
              break;
            }
          }
          return { date: hitDate, index: insertIdx };
        }
      }

      const days = visibleDatesRef.current;
      const isCalendarGrid = mode === 'month' || mode === 'split';
      const padX = isCalendarGrid ? 0 : 8;
      const padTop = isCalendarGrid ? 0 : 16;
      const padBottom = isCalendarGrid ? 0 : 24;
      let hitDate: string | null = null;

      for (const d of days) {
        const el = colRefs.current[d];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (
          clientX >= rect.left - padX &&
          clientX <= rect.right + padX &&
          clientY >= rect.top - padTop &&
          clientY <= rect.bottom + padBottom
        ) {
          hitDate = d;
          break;
        }
      }

      if (!hitDate) return null;

      const activeIdsInCol = tasksRef.current
        .filter((t) => t.date === hitDate && !t.done && t.id !== draggedId)
        .sort((a, b) => a.order - b.order)
        .map((t) => t.id);

      let insertIdx = activeIdsInCol.length;
      if (mode === '3day') {
        for (let i = 0; i < activeIdsInCol.length; i++) {
          const cardEl = cardRefs.current[activeIdsInCol[i]];
          if (!cardEl) continue;
          const cr = cardEl.getBoundingClientRect();
          if (clientY < cr.top + cr.height / 2) {
            insertIdx = i;
            break;
          }
        }
      }

      return { date: hitDate, index: insertIdx };
    };

    const handlePointerMove = (e: PointerEvent) => {
      const pending = pendingDragRef.current;
      if (!activeDragRef.current && pending) {
        const dist = Math.hypot(e.clientX - pending.startX, e.clientY - pending.startY);
        if (dist < 6) return;
        const started: ActiveDragState = {
          task: pending.task,
          x: e.clientX - pending.offsetX,
          y: e.clientY - pending.offsetY,
          width: pending.width,
          sourceDate: pending.sourceDate,
        };
        activeDragRef.current = started;
        setActiveDrag(started);
        const hit = computeHit(e.clientX, e.clientY, started.task.id);
        dropTargetRef.current = hit;
        setDropTarget(hit);
        return;
      }

      const current = activeDragRef.current;
      if (!current || !pending) return;

      const nextDrag: ActiveDragState = {
        ...current,
        x: e.clientX - pending.offsetX,
        y: e.clientY - pending.offsetY,
      };
      activeDragRef.current = nextDrag;
      setActiveDrag(nextDrag);

      const hit = computeHit(e.clientX, e.clientY, current.task.id);
      dropTargetRef.current = hit;
      setDropTarget(hit);
    };

    const finishDrag = () => {
      const pending = pendingDragRef.current;
      const current = activeDragRef.current;
      const target = dropTargetRef.current;

      if (current) {
        if (target) {
          moveTask(current.task.id, target.date, target.index);
        }
      } else if (pending) {
        openTaskEditorRef.current(pending.task);
      }

      pendingDragRef.current = null;
      activeDragRef.current = null;
      dropTargetRef.current = null;
      setActiveDrag(null);
      setDropTarget(null);
    };

    const cancelDrag = () => {
      pendingDragRef.current = null;
      activeDragRef.current = null;
      dropTargetRef.current = null;
      setActiveDrag(null);
      setDropTarget(null);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', cancelDrag);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', cancelDrag);
    };
  }, []);

  const startPointerTracking = (
    e: React.PointerEvent<HTMLElement>,
    task: SimpleTaskRow,
    fromHandle = false
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('input, a, button, textarea, select, form')) return;

    if (e.pointerType === 'touch' && !fromHandle && !targetEl?.closest('[data-drag-handle]')) {
      return;
    }

    const cardEl = cardRefs.current[task.id] || e.currentTarget;
    const rect = cardEl.getBoundingClientRect();
    pendingDragRef.current = {
      task,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: Math.min(e.clientX - rect.left, Math.max(rect.width - 28, 120)),
      offsetY: Math.min(e.clientY - rect.top, 28),
      width: Math.min(Math.max(rect.width, 220), 330),
      sourceDate: task.date,
    };
  };

  const toggleDone = (taskId: string) => {
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t)));
  };

  const deleteTask = (taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    if (editorTaskId === taskId) setEditorMode(null);
  };

  const updateTaskTag = (taskId: string, nextTag: string) => {
    const clean = nextTag.trim();
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, tag: clean || undefined } : t))
    );
  };

  const jumpToDate = (targetDate: string, nextMode?: BoardViewMode) => {
    setSelectedDate(targetDate);
    setWindowStart(addDays(targetDate, -1)); // the chosen day sits in the middle of the 3 days
    setMonthCursor(targetDate.slice(0, 7));
    setShowSheetView(false);
    if (nextMode) setViewMode(nextMode);
  };

  // Editing a done task: the first change un-ticks it (with a small animation); we ask on save
  const markEdited = () => {
    const orig = editorOriginalRef.current;
    if (editorMode === 'edit' && orig?.done && editorDone && !autoUnticked && !doneDecidedRef.current) {
      setEditorDone(false);
      setAutoUnticked(true);
    }
  };

  const handleEditorSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (repeatWarn) return; // answer OK / Cancel on the repeat warning first
    const title = editorTitle.trim();
    if (!title) return;
    const targetDate = editorDate || TODAY;
    const description = editorNotes.trim();
    const combined = description ? `${title}\n${description}` : title;
    const cleanTag = editorTag.trim();
    const cleanNote = editorNote.trim();
    const choices = saveChoicesRef.current;

    // Questions before saving (each asked once)
    const orig = editorOriginalRef.current;
    const editingRepeat = editorMode === 'edit' && !!tasks.find((t) => t.id === editorTaskId)?.repeatId;
    const sharedChanged =
      !!orig && (orig.title !== title || orig.notes.trim() !== description || orig.tag !== cleanTag);
    const sameRepeat = editingRepeat && (tasks.find((t) => t.id === editorTaskId)?.repeatEvery ?? 1) === editorRepeatEvery;
    if (editingRepeat && sameRepeat && sharedChanged && !choices.scope) {
      setEditorPrompt('scope');
      return;
    }
    if (autoUnticked && choices.keepDone === undefined) {
      setEditorPrompt('done');
      return;
    }
    const finalDone = autoUnticked && choices.keepDone ? true : editorDone;

    // Builds one task, or a whole repeating series, starting on targetDate
    const buildRows = (base: SimpleTaskRow[]): SimpleTaskRow[] => {
      const stamp = Date.now() + '-' + Math.random().toString(36).slice(2, 6);
      const plan = editorRepeatEvery !== null ? repeatPlan(editorRepeatEvery) : null;
      const total = plan ? plan.count : 1;
      const repeatId = plan ? 'r-' + stamp : undefined;
      const rows: SimpleTaskRow[] = [];
      for (let i = 0; i < total; i++) {
        const date = plan ? repeatDate(targetDate, plan.every, i) : targetDate;
        rows.push({
          id: 't-' + stamp + (repeatId ? '-' + (i + 1) : ''),
          created: Date.now(),
          date,
          done: i === 0 ? finalDone : false,
          tag: cleanTag || undefined,
          text: combined,
          ...(i === 0 && cleanNote ? { note: cleanNote } : {}),
          // New one-time tasks go to the top of their day; repeats go after
          order: plan
            ? base.filter((t) => t.date === date).length + 1
            : Math.min(1, ...base.filter((t) => t.date === date).map((t) => t.order)) - 1,
          ...(repeatId && plan ? { repeatId, repeatIndex: i + 1, repeatTotal: total, repeatEvery: plan.every } : {}),
        });
      }
      return rows;
    };

    const existingTask = editorTaskId ? tasks.find((t) => t.id === editorTaskId) : undefined;
    const oldEvery = existingTask?.repeatId ? existingTask.repeatEvery ?? 1 : null;
    const repeatChanged = editorMode === 'edit' && !!existingTask && oldEvery !== editorRepeatEvery;

    if (editorMode === 'create') {
      const newRows = buildRows(tasks);
      setTasks((prev) => [...prev, ...newRows]);
      flashDroppedCard(newRows[0].id);
    } else if (repeatChanged && existingTask) {
      // Repeat changed while editing: replace this task (and its later copies) with the new plan.
      // Earlier copies of the old repeat stay as they were.
      const kept = tasks
        .filter((t) =>
          existingTask.repeatId
            ? !(t.repeatId === existingTask.repeatId && t.date >= existingTask.date)
            : t.id !== existingTask.id
        )
        .map((t) => (existingTask.repeatId && t.repeatId === existingTask.repeatId ? { ...t, repeatEnded: true } : t));
      const newRows = buildRows(kept);
      setTasks([...kept, ...newRows]);
      flashDroppedCard(newRows[0].id);
    } else if (editorMode === 'edit' && editorTaskId) {
      setTasks((prev) => {
        const existing = prev.find((t) => t.id === editorTaskId);
        if (!existing) return prev;
        const dateChanged = existing.date !== targetDate;
        const nextOrder = dateChanged
          ? prev.filter((t) => t.date === targetDate).length + 1
          : existing.order;
        return prev.map((t) => {
          if (t.id === editorTaskId) {
            return {
              ...t,
              date: targetDate,
              done: finalDone,
              tag: cleanTag || undefined,
              text: combined,
              note: cleanNote || undefined,
              order: nextOrder,
            };
          }
          // "All entries": same name, description and tag on every entry of this repeat
          if (choices.scope === 'all' && existing.repeatId && t.repeatId === existing.repeatId) {
            return { ...t, tag: cleanTag || undefined, text: combined };
          }
          return t;
        });
      });
      flashDroppedCard(editorTaskId);
    }

    if (cleanTag) {
      setHiddenTags((prev) => ({ ...prev, [cleanTag.toLowerCase()]: false }));
      setLastTag(cleanTag);
      try {
        localStorage.setItem(LAST_TAG_KEY, cleanTag);
      } catch {
        /* browser storage off: just don't remember */
      }
    }
    setSelectedDate(targetDate);
    if (viewMode === '3day' && !threeDays.includes(targetDate)) {
      setWindowStart(addDays(targetDate, -1));
    }
    if ((viewMode === 'month' || viewMode === 'split') && targetDate.slice(0, 7) !== monthCursor) {
      setMonthCursor(targetDate.slice(0, 7));
    }
    setEditorPrompt(null);
    saveChoicesRef.current = {};
    setEditorMode(null);
  };

  const answerPrompt = (choice: { scope?: 'one' | 'all'; keepDone?: boolean }) => {
    saveChoicesRef.current = { ...saveChoicesRef.current, ...choice };
    setEditorPrompt(null);
    handleEditorSave();
  };

  // Delete from the edit screen: a repeat deletes all its entries (after a warning)
  const deleteFromEditor = () => {
    const t = tasks.find((x) => x.id === editorTaskId);
    if (!t) return;
    if (t.repeatId) setTasks((prev) => prev.filter((x) => x.repeatId !== t.repeatId));
    else setTasks((prev) => prev.filter((x) => x.id !== t.id));
    setEditorPrompt(null);
    setEditorMode(null);
  };

  const handleDownloadCsv = () => {
    const csv = buildFourColumnCsv(tasks);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SheetToTask-${TODAY}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const sampleCount = tasks.filter((t) => t.id.startsWith('s-')).length;
  const [sampleJustCleared, setSampleJustCleared] = useState(false);
  const clearSampleTasks = () => {
    setTasks((prev) => prev.filter((t) => !t.id.startsWith('s-')));
    setSampleJustCleared(true);
  };
  // Bring the sample tasks back (your own tasks are never touched)
  const showSampleTasks = () => {
    setTasks((prev) => {
      const have = new Set(prev.map((t) => t.id));
      return [...prev, ...SAMPLE_TASKS.filter((t) => !have.has(t.id))];
    });
    setSampleJustCleared(false);
  };

  const [importOpen, setImportOpen] = useState(false);
  const [showRepeating, setShowRepeating] = useState(false);
  const SHEET_PAGE = 15;
  const [sheetLimit, setSheetLimit] = useState(SHEET_PAGE);
  const [searchShowAll, setSearchShowAll] = useState(false);
  const [sheetSort, setSheetSort] = useState<'date' | 'name' | 'created' | 'tag'>('date');
  const repeatingCount = new Set(tasks.filter((t) => t.repeatId).map((t) => t.repeatId)).size;
  const sync = useCloudSync(tasks, setTasks);

  const isTagVisible = (task: SimpleTaskRow) => {
    const key = (task.tag || '').trim().toLowerCase() || '__untagged__';
    return !hiddenTags[key];
  };

  // Tap a tag = show only that tag. Tap it again = show all.
  const toggleTagCheckbox = (tagName: string) => {
    const key = tagName.toLowerCase();
    const onlyThisShown =
      !hiddenTags[key] && usedTags.every((t) => t.toLowerCase() === key || hiddenTags[t.toLowerCase()]);
    if (onlyThisShown) {
      setHiddenTags({});
      return;
    }
    const next: Record<string, boolean> = { __untagged__: true };
    usedTags.forEach((t) => (next[t.toLowerCase()] = t.toLowerCase() !== key));
    setHiddenTags(next);
  };

  const showAllTags = () => setHiddenTags({});
  const anyTagHidden = Object.values(hiddenTags).some(Boolean);

  const sortedSheetRows = useMemo(() => {
    const filtered = tasks.filter(isTagVisible);
    return filtered.sort((a, b) => {
      if (sortMode === 'tag') {
        const ta = (a.tag || 'zzzz').toLowerCase();
        const tb = (b.tag || 'zzzz').toLowerCase();
        return ta.localeCompare(tb) || a.date.localeCompare(b.date) || a.order - b.order;
      }
      if (sortMode === 'open') {
        return Number(a.done) - Number(b.done) || a.date.localeCompare(b.date) || a.order - b.order;
      }
      return a.date.localeCompare(b.date) || Number(a.done) - Number(b.done) || a.order - b.order;
    });
  }, [tasks, hiddenTags, sortMode]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return sortedSheetRows.filter(
      (r) =>
        r.text.toLowerCase().includes(q) ||
        (r.note || '').toLowerCase().includes(q) ||
        r.date.toLowerCase().includes(q) ||
        (r.tag || '').toLowerCase().includes(q)
    );
  }, [searchQuery, sortedSheetRows]);

  useEffect(() => {
    setSheetLimit(15);
    setSearchShowAll(false);
  }, [searchQuery]);
  // Sheet view: one-time tasks (sorted, 15 at a time) + one row per repeating task
  const createdAt = (t: SimpleTaskRow) => t.created ?? (Number(t.id.split('-')[1]) || 0);
  const sheetCompare = (a: SimpleTaskRow, b: SimpleTaskRow) => {
    const ta = splitTitleAndDetail(a.text).title.toLowerCase();
    const tb = splitTitleAndDetail(b.text).title.toLowerCase();
    if (sheetSort === 'name') return ta.localeCompare(tb) || a.date.localeCompare(b.date);
    if (sheetSort === 'created') return createdAt(b) - createdAt(a) || a.date.localeCompare(b.date);
    if (sheetSort === 'tag')
      return (a.tag || '~').toLowerCase().localeCompare((b.tag || '~').toLowerCase()) || a.date.localeCompare(b.date);
    return a.date.localeCompare(b.date) || Number(a.done) - Number(b.done) || a.order - b.order;
  };
  const sheetBase = searchQuery.trim() ? searchResults : tasks.filter(isTagVisible);
  const sheetRowsAll = sheetBase.filter((t) => !t.repeatId).sort(sheetCompare);
  const sheetRows = sheetRowsAll.slice(0, sheetLimit);
  const sheetRepeatRows = (() => {
    const groups = new Map<string, SimpleTaskRow[]>();
    sheetBase.forEach((t) => {
      if (t.repeatId) groups.set(t.repeatId, [...(groups.get(t.repeatId) || []), t]);
    });
    return [...groups.values()]
      .map((list) => {
        const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
        return sorted.find((t) => !t.done && t.date >= TODAY) || sorted[sorted.length - 1];
      })
      .sort(sheetCompare);
  })();
  const shownSearch = searchShowAll ? searchResults : searchResults.slice(0, 5);

  const isDraggingAny = activeDrag !== null;
  const draggedTitle = activeDrag ? splitTitleAndDetail(activeDrag.task.text).title : '';
  const draggedDetail = activeDrag ? splitTitleAndDetail(activeDrag.task.text).detail : '';
  const draggedColorVar = activeDrag ? getTagColorVar(activeDrag.task.tag) : '--c1';
  const editorUrls = useMemo(
    () => extractUrls(`${editorNotes}\n${editorNote}`),
    [editorNotes, editorNote]
  );

  const selectedDayMeta = formatDayHeader(selectedDate);

  const keepPanelTasks = useMemo(() => {
    const base = keepShowAllDates
      ? tasks.filter(isTagVisible)
      : tasks.filter((t) => t.date === selectedDate && isTagVisible(t));
    return sortTasksList(base, sortMode);
  }, [tasks, selectedDate, keepShowAllDates, hiddenTags, sortMode]);

  const keepActiveTasks = keepPanelTasks.filter((t) => !t.done);
  const keepDoneTasks = keepPanelTasks.filter((t) => t.done);
  const keepVisibleActive = isDraggingAny
    ? keepActiveTasks.filter((t) => t.id !== activeDrag.task.id)
    : keepActiveTasks;
  const isKeepPanelHovered = isDraggingAny && viewMode === 'split' && dropTarget?.date === selectedDate;
  const keepCompletedExpanded = showCompletedByDay[keepShowAllDates ? '__ALL__' : selectedDate] !== false; // open by default

  // From the Report: go to the task's day and highlight it (does not open it)
  const showTaskOnBoard = (task: SimpleTaskRow) => {
    setHiddenTags({});
    jumpToDate(task.date, '3day');
    window.setTimeout(() => {
      document.querySelector(`[data-task-id="${task.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      flashDroppedCard(task.id, 2000);
    }, 120);
  };

  // Month & Split calendars: mouse wheel / swipe / ‹ › change the month (like the 3-day view)
  const monthWheelLockRef = useRef(0);
  const monthNavProps = {
    onWheel: (e: React.WheelEvent) => {
      if (isDraggingAny) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(delta) < 30 || Date.now() < monthWheelLockRef.current) return;
      monthWheelLockRef.current = Date.now() + 650;
      setMonthCursor((m) => shiftMonth(m, delta > 0 ? 1 : -1));
    },
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0];
      if (t) touchSwipeStartRef.current = { x: t.clientX, y: t.clientY };
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const start = touchSwipeStartRef.current;
      touchSwipeStartRef.current = null;
      const t = e.changedTouches[0];
      if (!start || !t || isDraggingAny) return;
      const dx = t.clientX - start.x;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(t.clientY - start.y) * 1.25) {
        setMonthCursor((m) => shiftMonth(m, dx < 0 ? 1 : -1));
      }
    },
  };
  const renderMonthBar = () => (
    <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[var(--line)] shrink-0">
      <button
        type="button"
        onClick={() => setMonthCursor((m) => shiftMonth(m, -1))}
        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs rounded-full border border-[var(--line)] bg-[var(--bg)] hover:border-[var(--pri-bg)] hover:text-[var(--pri-bg)] cursor-pointer"
      >
        <ChevronLeft className="w-3.5 h-3.5" />
        {formatMonthTitle(shiftMonth(monthCursor, -1))}
      </button>
      <span className="text-sm font-semibold">{formatMonthTitle(monthCursor)}</span>
      <button
        type="button"
        onClick={() => setMonthCursor((m) => shiftMonth(m, 1))}
        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs rounded-full border border-[var(--line)] bg-[var(--bg)] hover:border-[var(--pri-bg)] hover:text-[var(--pri-bg)] cursor-pointer"
      >
        {formatMonthTitle(shiftMonth(monthCursor, 1))}
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  const renderRepeatBadge = (task: SimpleTaskRow) => {
    if (!task.repeatId) return null;
    return (
      <span
        title={task.repeatEvery === 0 ? 'Every day, until you stop it' : `${repeatPlan(task.repeatEvery).label} — ${task.repeatIndex} of ${task.repeatTotal}`}
        className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded border border-[var(--line)] text-[var(--mut)] tabular-nums"
      >
        <Repeat className="w-3 h-3" />
        {task.repeatEvery === 0 ? 'Daily' : `${task.repeatIndex}/${task.repeatTotal}`}
      </span>
    );
  };

  const renderTagBadge = (tag?: string) => {
    const clean = (tag || '').trim();
    if (!clean) return null;
    const cVar = getTagColorVar(clean);
    return (
      <span
        style={{
          color: `var(${cVar})`,
          backgroundColor: `color-mix(in srgb, var(${cVar}) 13%, transparent)`,
        }}
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium leading-none"
      >
        <span
          aria-hidden="true"
          style={{ backgroundColor: `var(${cVar})` }}
          className="w-1.5 h-1.5 rounded-full shrink-0"
        />
        {clean}
      </span>
    );
  };

  return (
    <div
      className={`min-h-screen flex flex-col bg-[var(--bg)] text-[var(--fg)] ${
        boardTheme === 'darker' ? 'taskboard-darker' : ''
      } ${isDraggingAny ? 'select-none' : ''}`}
    >
      {/* Heavy Accessible Dim + Frosted Blur Backdrop while dragging */}
      <div
        aria-hidden="true"
        className={`fixed inset-0 z-30 pointer-events-none transition-all duration-200 ${
          isDraggingAny
            ? 'opacity-100 bg-black/65 backdrop-blur-[5px]'
            : 'opacity-0 bg-black/0 backdrop-blur-none'
        }`}
      />

      {/* High-Contrast Floating Picked Card */}
      {activeDrag && (
        <div
          style={{
            transform: `translate3d(${activeDrag.x}px, ${activeDrag.y}px, 0) scale(1.03) rotate(1deg)`,
            width: `${activeDrag.width}px`,
            borderColor: `var(${draggedColorVar})`,
            boxShadow: `0 24px 48px -12px rgba(0,0,0,0.55), 0 0 0 4px color-mix(in srgb, var(${draggedColorVar}) 28%, transparent)`,
          }}
          className="fixed left-0 top-0 z-50 pointer-events-none rounded-xl border-2 bg-[var(--panel)] text-[var(--fg)] p-3"
        >
          <div className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={activeDrag.task.done}
              readOnly
              className="mt-1 w-4 h-4 accent-[var(--ok)] shrink-0"
            />
            <div className="min-w-0 flex-1">
              {activeDrag.task.tag && <div className="mb-1">{renderTagBadge(activeDrag.task.tag)}</div>}
              <div
                className={`text-sm font-semibold leading-snug break-words ${
                  activeDrag.task.done ? 'line-through text-[var(--mut)]' : 'text-[var(--fg)]'
                }`}
              >
                {draggedTitle}
              </div>
              {draggedDetail && (
                <p className="mt-1 text-xs text-[var(--mut)] line-clamp-2 break-words">
                  {draggedDetail}
                </p>
              )}
            </div>
            <GripVertical className="w-4 h-4 mt-0.5 shrink-0" style={{ color: `var(${draggedColorVar})` }} />
          </div>
        </div>
      )}

      {/* ======================== TOP BAR: FULL-WIDTH DATE + PROMINENT SEARCH + VIEW SWITCHER ======================== */}
      <header className="sticky top-0 z-20 border-b border-[var(--line)] bg-[var(--bg)]/95 backdrop-blur-sm">
        <div className="w-full px-3 sm:px-5 h-14 flex items-center justify-between gap-2 sm:gap-4">
          {/* Left cluster: Back + Today + < > + Date Title */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => {
                jumpToDate(TODAY, '3day');
                setSearchQuery('');
                setShowRepeating(false);
              }}
              title="Home: today in the 3-day view"
              className="hidden lg:inline text-base font-semibold tracking-tight text-[var(--fg)] pr-1 shrink-0 cursor-pointer hover:opacity-80"
            >
              SheetToTask
            </button>

            <button
              type="button"
              onClick={() => jumpToDate(TODAY, '3day')}
              className="inline-flex px-3 sm:px-3.5 py-1.5 text-xs font-medium rounded-full border border-[var(--line)] bg-[var(--panel)] hover:border-[var(--fg)]/40 cursor-pointer shrink-0"
            >
              Today
            </button>

            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (viewMode === '3day') stepThreeDays(-1);
                  else setMonthCursor((m) => shiftMonth(m, -1));
                }}
                aria-label="Previous"
                className="p-1.5 rounded-full hover:bg-[var(--panel)] text-[var(--mut)] hover:text-[var(--fg)] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (viewMode === '3day') stepThreeDays(1);
                  else setMonthCursor((m) => shiftMonth(m, 1));
                }}
                aria-label="Next"
                className="p-1.5 rounded-full hover:bg-[var(--panel)] text-[var(--mut)] hover:text-[var(--fg)] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <h1 className="text-sm sm:text-base lg:text-lg font-medium text-[var(--fg)] truncate tabular-nums">
              {viewMode === '3day' ? formatThreeDayRange(threeDays) : formatMonthTitle(monthCursor)}
            </h1>
          </div>

          {/* Center Zone (Desktop & Tablet md+): Spacious, Always-Visible Highlighted Search Bar */}
          <div className="hidden md:flex flex-1 max-w-xl mx-2">
            <div className="w-full flex items-center gap-2.5 pl-4 pr-3 py-1.5 rounded-full border-2 border-[var(--c1)]/45 bg-[var(--panel)] shadow-sm hover:border-[var(--c1)]/80 focus-within:border-[var(--pri-bg)] focus-within:ring-2 focus-within:ring-[var(--pri-bg)]/20 transition-all">
              <Search className="w-4 h-4 text-[var(--pri-bg)] shrink-0 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tasks, links, notes, or tags…"
                aria-label="Search all tasks"
                className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-[var(--fg)] placeholder:text-[var(--mut)] outline-none"
              />
              {searchQuery.trim() && (
                <>
                  <span className="text-[11px] font-medium text-[var(--pri-bg)] tabular-nums whitespace-nowrap shrink-0">
                    {searchResults.length} found
                  </span>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="p-0.5 rounded-full text-[var(--mut)] hover:text-[var(--fg)] hover:bg-[var(--bg)] cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Right cluster: Mobile Search + 3-Day/Split/Month + Sheet + Theme */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Toggle search"
              title="Search tasks, links & tags"
              className={`md:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-xs cursor-pointer ${
                searchOpen || searchQuery.trim()
                  ? 'border-[var(--pri-bg)] bg-[var(--pri-bg)] text-[var(--pri-fg)] font-semibold'
                  : 'border-[var(--c1)]/50 bg-[var(--panel)] text-[var(--fg)]'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Search</span>
            </button>

            {/* 3-Way Layout Switcher (3-Day default · Split · Month) */}
            <div
              role="tablist"
              aria-label="Board layout"
              className="inline-flex rounded-full border border-[var(--line)] bg-[var(--panel)] p-0.5 gap-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={!showSheetView && viewMode === '3day'}
                onClick={() => {
                  setShowSheetView(false);
                  setViewMode('3day');
                }}
                className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 text-xs rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  !showSheetView && viewMode === '3day'
                    ? 'bg-[var(--pri-bg)] text-[var(--pri-fg)] font-semibold shadow-sm'
                    : 'text-[var(--mut)] hover:text-[var(--fg)]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">3-Day</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={!showSheetView && viewMode === 'split'}
                onClick={() => {
                  setShowSheetView(false);
                  setViewMode('split');
                }}
                className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 text-xs rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  !showSheetView && viewMode === 'split'
                    ? 'bg-[var(--pri-bg)] text-[var(--pri-fg)] font-semibold shadow-sm'
                    : 'text-[var(--mut)] hover:text-[var(--fg)]'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Split</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={!showSheetView && viewMode === 'month'}
                onClick={() => {
                  setShowSheetView(false);
                  setMonthCursor(selectedDate.slice(0, 7));
                  setViewMode('month');
                }}
                className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 text-xs rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  !showSheetView && viewMode === 'month'
                    ? 'bg-[var(--pri-bg)] text-[var(--pri-fg)] font-semibold shadow-sm'
                    : 'text-[var(--mut)] hover:text-[var(--fg)]'
                }`}
              >
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Month</span>
              </button>
              <span aria-hidden="true" className="w-px h-5 bg-[var(--line)] mx-1 self-center" />
              <button
                type="button"
                role="tab"
                aria-selected={!showSheetView && viewMode === 'report'}
                onClick={() => {
                  setShowSheetView(false);
                  setMonthCursor(selectedDate.slice(0, 7));
                  setViewMode('report');
                }}
                className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 text-xs rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  !showSheetView && viewMode === 'report'
                    ? 'bg-[var(--pri-bg)] text-[var(--pri-fg)] font-semibold shadow-sm'
                    : 'text-[var(--mut)] hover:text-[var(--fg)]'
                }`}
              >
                <PieChart className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Report</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowSheetView((v) => !v)}
              title="Toggle 4-Column Sheet"
              className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 text-xs rounded-full border transition-colors cursor-pointer whitespace-nowrap ${
                showSheetView
                  ? 'border-[var(--pri-bg)] bg-[var(--pri-bg)] text-[var(--pri-fg)] font-semibold shadow-sm'
                  : 'border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] hover:border-[var(--fg)]/40'
              }`}
            >
              <Table className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Sheet</span>
            </button>

            <SyncButton sync={sync} />

            <button
              type="button"
              onClick={cycleTheme}
              title={boardTheme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-full border border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] hover:border-[var(--fg)]/40 cursor-pointer whitespace-nowrap"
            >
              {boardTheme === 'light' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{boardTheme === 'light' ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </div>

        {/* Mobile Expandable Highlighted Search Row (<md) */}
        {searchOpen && (
          <div className="md:hidden px-3 pb-2.5">
            <div className="w-full flex items-center gap-2 pl-3.5 pr-2.5 py-1.5 rounded-full border-2 border-[var(--pri-bg)] bg-[var(--panel)] shadow-sm">
              <Search className="w-4 h-4 text-[var(--pri-bg)] shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tasks, links, notes, or tags…"
                autoFocus
                className="flex-1 min-w-0 bg-transparent text-xs text-[var(--fg)] outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="p-0.5 text-[var(--mut)] hover:text-[var(--fg)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* ======================== MAIN BODY: FULL-VIEWPORT EDGE-TO-EDGE WORKSPACE ======================== */}
      <div className="w-full px-3 sm:px-5 pt-3 pb-4 flex-1 flex flex-col min-h-0">
        <main className="flex-1 min-w-0 min-h-0 flex flex-col gap-3">
          {/* Action Strip Below Date: Elevated + Create (directly above Friday box) + Tags + Sort/CSV/Reset */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 sm:gap-4 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => openCreateScreen()}
                style={{ backgroundColor: 'color-mix(in srgb, var(--c1) 10%, var(--panel))' }}
                title="Create task (N)"
                className="hidden sm:inline-flex items-center gap-2.5 pl-5 pr-7 py-3.5 rounded-2xl border border-[var(--c1)]/30 text-[var(--fg)] shadow-md shadow-black/15 hover:shadow-lg hover:border-[var(--c1)]/60 hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer font-semibold text-base shrink-0"
              >
                <Plus className="w-6 h-6 text-[var(--c1)]" strokeWidth={2.5} />
                <span>Create</span>
              </button>

              {/* Horizontal Tag Checkboxes */}
              <div className="flex items-center gap-2 sm:gap-3 overflow-x-auto max-w-full py-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--mut)] shrink-0">
                  <Tag className="w-3 h-3" />
                  Tags:
                </span>
                {usedTags.map((tName) => {
                  const checked = !hiddenTags[tName.toLowerCase()];
                  const cVar = getTagColorVar(tName);
                  return (
                    <button
                      key={tName}
                      type="button"
                      onClick={() => toggleTagCheckbox(tName)}
                      aria-pressed={checked}
                      title={`Show only ${tName} (tap again to show all)`}
                      className="inline-flex items-center gap-1.5 px-2 py-1 text-xs rounded-full cursor-pointer whitespace-nowrap shrink-0 hover:bg-[var(--panel)]"
                    >
                      <span
                        aria-hidden="true"
                        style={
                          checked
                            ? { backgroundColor: `var(${cVar})` }
                            : { boxShadow: `inset 0 0 0 1.5px var(${cVar})` }
                        }
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                      />
                      <span className={checked ? 'text-[var(--fg)]' : 'text-[var(--mut)] line-through'}>
                        {tName}
                      </span>
                      <span className="tabular-nums text-[var(--mut)]">{openTagCounts.get(tName.toLowerCase()) || ''}</span>
                    </button>
                  );
                })}
                <span aria-hidden="true" className="w-px h-4 bg-[var(--line)] shrink-0" />
                <button
                  type="button"
                  onClick={() => setShowRepeating((v) => !v)}
                  aria-pressed={showRepeating}
                  title="See all monthly repeating tasks"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-full border cursor-pointer whitespace-nowrap shrink-0 ${
                    showRepeating
                      ? 'border-[var(--c5)] bg-[var(--c5)]/15 font-semibold text-[var(--fg)]'
                      : 'border-[var(--line)] bg-[var(--panel)] text-[var(--mut)] hover:text-[var(--fg)]'
                  }`}
                >
                  <Repeat className="w-3.5 h-3.5" />
                  Repeating{repeatingCount > 0 ? ` (${repeatingCount})` : ''}
                </button>
                {anyTagHidden && (
                  <button
                    type="button"
                    onClick={showAllTags}
                    className="text-[11px] font-medium text-[var(--c1)] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                  >
                    All
                  </button>
                )}
              </div>
            </div>

            {/* Right: Sort Menu + CSV + Reset */}
            <div className="flex items-center gap-2 shrink-0 ml-auto">
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                aria-label="Sort tasks"
                className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] cursor-pointer"
              >
                <option value="manual">Sort: Manual</option>
                <option value="tag">Sort: By Tag</option>
                <option value="open">Sort: Open first</option>
              </select>

              <button
                type="button"
                onClick={handleDownloadCsv}
                title="Export all tasks as CSV (opens in Excel / Google Sheets)"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] hover:border-[var(--fg)]/40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Export</span>
              </button>

              <button
                type="button"
                onClick={() => setImportOpen(true)}
                title="Import tasks from .csv or calendar (.ics)"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] hover:border-[var(--fg)]/40 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Import</span>
              </button>
            </div>
          </div>
          {/* Global Search Results Banner (hidden in Sheet view, which filters inline) */}
          {!showSheetView && searchQuery.trim() && (
            <section className="rounded-xl border border-[var(--c1)]/50 bg-[var(--panel)] p-3.5 grid gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-semibold">
                  Search results ({searchResults.length} matching &ldquo;{searchQuery.trim()}&rdquo;)
                </span>
                <span className="text-[11px] text-[var(--mut)]">
                  Click any task to open full editor
                </span>
              </div>
              {searchResults.length === 0 ? (
                <p className="text-xs text-[var(--mut)] py-2">No tasks match that search.</p>
              ) : (
                <div className="grid gap-1.5 max-h-56 overflow-y-auto">
                  {shownSearch.map((r) => {
                    const { title, detail } = splitTitleAndDetail(r.text);
                    return (
                      <div
                        key={r.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--bg)]/60 px-3 py-2"
                      >
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={r.done}
                            onChange={() => toggleDone(r.id)}
                            className="mt-1 w-4 h-4 accent-[var(--ok)] cursor-pointer shrink-0"
                          />
                          <button
                            type="button"
                            onClick={() => openTaskEditor(r)}
                            className="text-left min-w-0 flex-1 cursor-pointer"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              {renderTagBadge(r.tag)}
                              <span
                                className={`text-sm font-medium break-words ${
                                  r.done ? 'line-through text-[var(--mut)]' : ''
                                }`}
                              >
                                {title}
                              </span>
                            </div>
                            {detail && (
                              <div className="text-xs text-[var(--mut)] truncate mt-0.5">{detail}</div>
                            )}
                          </button>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <input
                            type="date"
                            value={r.date}
                            onChange={(e) => moveTask(r.id, e.target.value)}
                            className="px-2 py-1 text-xs rounded-md border border-[var(--line)] bg-[var(--panel)] font-mono-num"
                          />
                          <button
                            type="button"
                            onClick={() => jumpToDate(r.date)}
                            className="px-2.5 py-1 text-xs rounded-md border border-[var(--line)] bg-[var(--panel)] hover:border-[var(--c1)] hover:text-[var(--c1)] cursor-pointer whitespace-nowrap"
                          >
                            Focus
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {searchResults.length > 5 && (
                    <button
                      type="button"
                      onClick={() => setSearchShowAll((v) => !v)}
                      className="justify-self-start px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] hover:border-[var(--fg)]/40 cursor-pointer"
                    >
                      {searchShowAll ? 'Show top 5' : `Show all ${searchResults.length}`}
                    </button>
                  )}
                </div>
              )}
            </section>
          )}

          {/* ======================== SHEET VIEW (table of all tasks) ======================== */}
          {showSheetView && (() => {
            const renderRow = (row: SimpleTaskRow, isRepeat: boolean) => {
              const { title, detail } = splitTitleAndDetail(row.text);
              const meta = formatDayHeader(row.date);
              return (
                <tr
                  key={row.id}
                  onClick={() => openTaskEditor(row)}
                  className="border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--c1)]/10 cursor-pointer"
                >
                  <td className="py-2 px-3.5 whitespace-nowrap text-xs" onClick={(e) => isRepeat || e.stopPropagation()}>
                    {isRepeat ? (
                      <span className="grid">
                        <span className="text-[var(--fg)]">Next: {meta.dayNum} {meta.monthShort}</span>
                        <span className="text-[11px] text-[var(--mut)]">↻ {repeatPlan(row.repeatEvery).short}</span>
                      </span>
                    ) : (
                      <input
                        type="date"
                        value={row.date}
                        onChange={(e) => e.target.value && moveTask(row.id, e.target.value)}
                        aria-label="Change date"
                        className="px-2.5 py-1 text-xs rounded-md border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] font-mono-num"
                      />
                    )}
                  </td>
                  <td className="py-2 px-3" onClick={(e) => e.stopPropagation()}>
                    <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={row.done}
                        onChange={() => toggleDone(row.id)}
                        className="w-4 h-4 accent-[var(--ok)] cursor-pointer"
                      />
                      <span className={row.done ? 'text-[var(--ok)] font-medium' : 'text-[var(--fg)]'}>{row.done ? 'Done' : 'Open'}</span>
                    </label>
                  </td>
                  <td className="py-2 px-3" onClick={(e) => e.stopPropagation()}>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: `var(${getTagColorVar(row.tag)})` }}
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                      />
                      <select
                        value={row.tag || ''}
                        onChange={(e) => updateTaskTag(row.id, e.target.value)}
                        aria-label="Change tag"
                        className="px-2 py-1 text-xs rounded-md border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] cursor-pointer"
                      >
                        <option value="">No tag</option>
                        {availableTags.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </span>
                  </td>
                  <td className="py-2 px-3 text-xs sm:text-[13px] min-w-[220px]">
                    <span className={`font-medium ${row.done ? 'line-through text-[var(--mut)]' : 'text-[var(--fg)]'}`}>{title}</span>
                    {detail && <span className="text-[var(--mut)]"> · {detail.replace(/\n/g, ' · ')}</span>}
                    {row.note && <span className="block text-[11px] text-[var(--fg)]/80">📝 {row.note}</span>}
                  </td>
                </tr>
              );
            };
            return (
              <section className="flex-1 min-h-0 flex flex-col rounded-2xl border border-[var(--line)] bg-[var(--panel)] overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[var(--line)] shrink-0">
                  <div className="flex items-center gap-3">
                    <h2 className="text-sm sm:text-base font-semibold">Task Sheet</h2>
                    <span className="text-xs text-[var(--mut)] tabular-nums">
                      {sheetRowsAll.length} tasks{sheetRepeatRows.length > 0 ? ` · ${sheetRepeatRows.length} repeating` : ''} · tap a row to open it
                    </span>
                  </div>
                  <select
                    value={sheetSort}
                    onChange={(e) => setSheetSort(e.target.value as typeof sheetSort)}
                    aria-label="Sort the sheet"
                    className="px-3 py-1.5 text-xs rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] cursor-pointer"
                  >
                    <option value="date">Sort: Date</option>
                    <option value="name">Sort: Name (A–Z)</option>
                    <option value="created">Sort: Newest added</option>
                    <option value="tag">Sort: Tag</option>
                  </select>
                </div>
                <div className="flex-1 min-h-0 overflow-auto">
                  <table className="w-full text-[13px] border-collapse tabular-nums table-fixed">
                    <colgroup>
                      <col className="w-40" />
                      <col className="w-24" />
                      <col className="w-40" />
                      <col />
                    </colgroup>
                    <thead className="sticky top-0 z-10 bg-[var(--panel)] border-b border-[var(--line)]">
                      <tr className="text-[var(--mut)]">
                        <th className="py-2.5 px-3.5 text-left font-medium w-40">Date</th>
                        <th className="py-2.5 px-3 text-left font-medium w-24">Status</th>
                        <th className="py-2.5 px-3 text-left font-medium w-40">Tag</th>
                        <th className="py-2.5 px-3 text-left font-medium">Task</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sheetRows.map((row) => renderRow(row, false))}
                      {sheetRowsAll.length === 0 && sheetRepeatRows.length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-10 text-center text-xs text-[var(--mut)]">
                            No tasks match your current filters.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  {sheetRowsAll.length > sheetRows.length && (
                    <div className="flex items-center justify-center gap-3 py-3 text-xs">
                      <span className="text-[var(--mut)]">
                        Showing {sheetRows.length} of {sheetRowsAll.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSheetLimit((n) => n + SHEET_PAGE)}
                        className="px-4 py-1.5 font-medium rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] hover:border-[var(--fg)]/40 cursor-pointer"
                      >
                        Show more
                      </button>
                    </div>
                  )}
                  {sheetRepeatRows.length > 0 && (
                    <>
                      <div className="flex items-center gap-2 px-4 pt-4 pb-1 text-[11px] font-medium text-[var(--mut)]">
                        <Repeat className="w-3 h-3" />
                        Repeating ({sheetRepeatRows.length}) · one row each
                        <span className="flex-1 h-px bg-[var(--line)]" />
                      </div>
                      <table className="w-full text-[13px] border-collapse tabular-nums table-fixed">
                        <colgroup>
                          <col className="w-40" />
                          <col className="w-24" />
                          <col className="w-40" />
                          <col />
                        </colgroup>
                        <tbody>{sheetRepeatRows.map((row) => renderRow(row, true))}</tbody>
                      </table>
                    </>
                  )}
                </div>
              </section>
            );
          })()}

          {showRepeating && !showSheetView && (
            <RepeatingPanel
              tasks={tasks}
              today={TODAY}
              renderTagBadge={renderTagBadge}
              onOpen={openTaskEditor}
              onClose={() => setShowRepeating(false)}
            />
          )}

          {/* Sample notice: shows until the sample tasks are cleared */}
          {sampleCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-2.5 text-sm">
              <span className="text-[var(--mut)]">
                Tasks starting with <b className="text-[var(--fg)]">Sample ·</b> are examples to show how it works.
              </span>
              <button
                type="button"
                onClick={clearSampleTasks}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] hover:border-[var(--fg)]/40 cursor-pointer"
              >
                Clear sample tasks
              </button>
            </div>
          )}

          {sampleCount === 0 && sampleJustCleared && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-2.5 text-sm">
              <span className="text-[var(--mut)]">Sample tasks removed. Your own tasks are untouched.</span>
              <span className="flex gap-2">
                <button type="button" onClick={showSampleTasks} className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] cursor-pointer">
                  Undo
                </button>
                <button type="button" onClick={() => setSampleJustCleared(false)} aria-label="Close" className="px-2 py-1.5 text-xs text-[var(--mut)] cursor-pointer">
                  ✕
                </button>
              </span>
            </div>
          )}

          {/* Overdue strip: only shows when something was left unticked */}
          {!showSheetView && viewMode !== 'report' && overdueTasks.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--bad)]/30 bg-[var(--bad)]/10 px-4 py-2.5 text-sm">
              <span className="text-[var(--fg)]">
                <span className="font-semibold text-[var(--bad)]">Overdue ({overdueTasks.length})</span>{' '}
                <span className="text-[var(--mut)]">
                  · {overdueTasks
                    .slice(0, 3)
                    .map((t) => splitTitleAndDetail(t.text).title)
                    .join(', ')}
                  {overdueTasks.length > 3 ? ` +${overdueTasks.length - 3} more` : ''}
                </span>
              </span>
              <button
                type="button"
                onClick={moveOverdueToToday}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] hover:border-[var(--fg)]/40 cursor-pointer"
              >
                Move to today
              </button>
            </div>
          )}

          {!showSheetView && viewMode === 'report' && (
            <TaskReport tasks={tasks} month={monthCursor} today={TODAY} colorFor={getTagColorVar} onShowTask={showTaskOnBoard} />
          )}

          {/* ======================== VIEW 1: SPLIT WORKSPACE (KEEP PANEL + GOOGLE-CLEAN CALENDAR) ======================== */}
          {!showSheetView && viewMode === 'split' && (
            <div
              className={`flex flex-col xl:grid xl:grid-cols-[minmax(320px,390px)_1fr] gap-3.5 items-stretch flex-1 min-h-0 transition-all duration-200 ${
                isDraggingAny ? 'relative z-40' : ''
              }`}
            >
              {/* Google Keep-Style Neutral Task List Panel */}
              <section
                ref={(el) => {
                  keepPanelRef.current = el;
                }}
                className={`order-2 xl:order-1 w-full xl:h-full rounded-2xl border p-3.5 sm:p-4 flex flex-col gap-3 transition-all duration-200 ${
                  isKeepPanelHovered
                    ? 'border-2 border-[var(--c1)] ring-4 ring-[var(--c1)]/25 bg-[var(--panel)] shadow-2xl'
                    : isDraggingAny
                    ? 'border-[var(--line)]/60 bg-[var(--panel)]/85'
                    : 'border-[var(--line)] bg-[var(--panel)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[var(--line)]">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base sm:text-lg font-semibold leading-tight">
                        {keepShowAllDates ? 'All Visible Tasks' : selectedDayMeta.fullPretty}
                      </h2>
                      {!keepShowAllDates && selectedDayMeta.isBaseToday && (
                        <span className="text-xs font-medium text-[var(--c1)]">· Today</span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--mut)] mt-0.5 tabular-nums">
                      {keepActiveTasks.length} open · {keepDoneTasks.length} done
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setKeepShowAllDates((v) => !v)}
                      className={`px-3.5 py-1.5 text-xs rounded-full border transition-colors cursor-pointer whitespace-nowrap ${
                        keepShowAllDates
                          ? 'border-[var(--pri-bg)] bg-[var(--pri-bg)] text-[var(--pri-fg)] font-semibold shadow-sm'
                          : 'border-[var(--line)] bg-[var(--bg)] text-[var(--mut)] hover:text-[var(--fg)]'
                      }`}
                    >
                      {keepShowAllDates ? 'Selected day' : 'All dates'}
                    </button>
                  </div>
                </div>

                {/* One way to add: always opens the full-screen editor */}
                <button
                  type="button"
                  onClick={() => openCreateScreen(selectedDate)}
                  className="inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-xl border border-dashed border-[var(--line)] text-[var(--mut)] hover:text-[var(--fg)] hover:border-[var(--fg)]/40 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add task
                </button>

                {/* Open Neutral Task Cards */}
                <div className="flex flex-col gap-2 flex-1 max-h-[480px] xl:max-h-[calc(100vh-290px)] overflow-y-auto pr-0.5">
                  {keepVisibleActive.map((task, idx) => {
                    const { title, detail } = splitTitleAndDetail(task.text);
                    const justDropped = justDroppedId === task.id;
                    const showSlotBefore =
                      isKeepPanelHovered && !keepShowAllDates && dropTarget?.index === idx;
                    const meta = formatDayHeader(task.date);

                    return (
                      <Fragment key={task.id}>
                        {showSlotBefore && (
                          <div className="animate-drop-slot h-11 rounded-xl border-2 border-dashed border-[var(--c1)] bg-[var(--c1)]/15 flex items-center justify-center text-xs font-semibold text-[var(--c1)]">
                            Drop here
                          </div>
                        )}
                        <div
                          ref={(el) => {
                            cardRefs.current[task.id] = el;
                          }}
                          onPointerDown={(e) => startPointerTracking(e, task)}
                          title="Click to open full editor, or drag onto any calendar date"
                          className={`group rounded-xl border p-2.5 transition-all duration-150 cursor-pointer sm:cursor-grab sm:active:cursor-grabbing ${
                            isDraggingAny
                              ? 'border-[var(--line)]/50 bg-neutral-400/25 dark:bg-black/45 opacity-45 grayscale'
                              : justDropped
                              ? 'animate-task-land border-[var(--c1)] bg-[var(--bg)]'
                              : 'border-[var(--line)] bg-[var(--bg)]/60 hover:border-[var(--fg)]/35'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <input
                              type="checkbox"
                              checked={task.done}
                              onChange={() => toggleDone(task.id)}
                              onPointerDown={(e) => e.stopPropagation()}
                              aria-label={`Mark "${title}" as done`}
                              className="mt-1 w-4 h-4 accent-[var(--ok)] cursor-pointer shrink-0"
                            />

                            <div className="min-w-0 flex-1">
                              {(task.tag || task.repeatId || keepShowAllDates) && (
                                <div className="flex flex-wrap items-center gap-2 mb-1">
                                  {renderTagBadge(task.tag)}
                                  {renderRepeatBadge(task)}
                                  {keepShowAllDates && (
                                    <span className="text-[11px] text-[var(--mut)] tabular-nums">
                                      {meta.dayNum} {meta.monthShort}
                                    </span>
                                  )}
                                </div>
                              )}
                              <div className="text-sm font-medium leading-snug text-[var(--fg)] break-words">
                                {title}
                              </div>
                              {renderDetailWithLinks(detail)}

                              {!isDraggingAny && (
                                <div className="mt-2 flex sm:hidden sm:group-hover:flex sm:group-focus-within:flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        moveTask(task.id, addDays(task.date, 1));
                                      }}
                                      className="px-2 py-0.5 text-[11px] rounded-md border border-[var(--line)] bg-[var(--panel)] hover:border-[var(--c1)] hover:text-[var(--c1)] cursor-pointer"
                                    >
                                      +1 day
                                    </button>
                                    <input
                                      type="date"
                                      value={task.date}
                                      onClick={(e) => e.stopPropagation()}
                                      onChange={(e) => moveTask(task.id, e.target.value)}
                                      className="px-1.5 py-0.5 text-[11px] rounded-md border border-[var(--line)] bg-[var(--panel)] font-mono-num"
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      deleteTask(task.id);
                                    }}
                                    aria-label="Delete task"
                                    className="p-1 rounded text-[var(--mut)] hover:text-[var(--bad)] cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>

                            <div
                              data-drag-handle="1"
                              style={{ touchAction: 'none' }}
                              onPointerDown={(e) => startPointerTracking(e, task, true)}
                              className="p-1 -mr-1 text-[var(--mut)]/70 hover:text-[var(--fg)] cursor-grab active:cursor-grabbing shrink-0"
                            >
                              <GripVertical className="w-4 h-4" />
                            </div>
                          </div>
                        </div>
                      </Fragment>
                    );
                  })}

                  {isKeepPanelHovered &&
                    !keepShowAllDates &&
                    (dropTarget?.index ?? 0) >= keepVisibleActive.length && (
                      <div className="animate-drop-slot h-11 rounded-xl border-2 border-dashed border-[var(--c1)] bg-[var(--c1)]/15 flex items-center justify-center text-xs font-semibold text-[var(--c1)]">
                        Drop in {selectedDayMeta.dayNum} {selectedDayMeta.monthShort}
                      </div>
                    )}
                </div>

                {/* Collapsible Completed Section */}
                {keepDoneTasks.length > 0 && (
                  <div className="pt-2.5 border-t border-[var(--line)]">
                    <button
                      type="button"
                      onClick={() => {
                        const key = keepShowAllDates ? '__ALL__' : selectedDate;
                        setShowCompletedByDay((p) => ({ ...p, [key]: p[key] === false }));
                      }}
                      className="w-full flex items-center justify-between text-xs text-[var(--mut)] hover:text-[var(--fg)] py-1 cursor-pointer"
                    >
                      <span className="tabular-nums">
                        {keepDoneTasks.length} completed {keepDoneTasks.length === 1 ? 'task' : 'tasks'}
                      </span>
                      {keepCompletedExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {keepCompletedExpanded && (
                      <div className="mt-2 flex flex-col gap-1.5">
                        {keepDoneTasks.map((task) => {
                          const { title } = splitTitleAndDetail(task.text);
                          return (
                            <div
                              key={task.id}
                              onClick={() => openTaskEditor(task)}
                              className="flex items-start gap-2 rounded-lg border border-[var(--line)]/70 bg-[var(--bg)]/35 p-2 opacity-75 hover:opacity-100 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={task.done}
                                onClick={(e) => e.stopPropagation()}
                                onChange={() => toggleDone(task.id)}
                                className="mt-0.5 w-4 h-4 accent-[var(--ok)] cursor-pointer shrink-0"
                              />
                              <div className="min-w-0 flex-1 text-xs font-medium line-through text-[var(--mut)] break-words">
                                {title}
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteTask(task.id);
                                }}
                                aria-label="Delete completed task"
                                className="p-0.5 text-[var(--mut)] hover:text-[var(--bad)] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Google Calendar-Style Clean Borderless Dot Month Grid */}
              <section {...monthNavProps} className="order-1 xl:order-2 w-full xl:h-full rounded-2xl border border-[var(--line)] bg-[var(--panel)] overflow-hidden flex flex-col">
                {renderMonthBar()}
                <div className="grid grid-cols-7 border-b border-[var(--line)] shrink-0">
                  {['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((wd) => (
                    <div
                      key={wd}
                      className="px-1.5 sm:px-2.5 py-2 text-center text-[10px] sm:text-[11px] font-medium tracking-wider text-[var(--mut)] border-r border-[var(--line)] last:border-r-0"
                    >
                      <span className="sm:hidden">{wd.slice(0, 1)}</span>
                      <span className="hidden sm:inline">{wd}</span>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 auto-rows-fr flex-1">
                  {monthGridCells.map((cell) => {
                    const rawDayTasks = tasks.filter((t) => t.date === cell.date && isTagVisible(t));
                    const dayTasks = sortTasksList(rawDayTasks, sortMode);
                    const visibleTasks = isDraggingAny
                      ? dayTasks.filter((t) => t.id !== activeDrag.task.id)
                      : dayTasks;
                    const cappedTasks = visibleTasks.slice(0, MAX_CALENDAR_TASKS);
                    const hiddenCount = Math.max(0, visibleTasks.length - MAX_CALENDAR_TASKS);

                    const isSelected = selectedDate === cell.date;
                    const isHoveredCell = isDraggingAny && dropTarget?.date === cell.date;
                    const cellHead = formatDayHeader(cell.date);

                    return (
                      <div
                        key={cell.date}
                        ref={(el) => {
                          colRefs.current[cell.date] = el;
                        }}
                        onClick={() => {
                          setSelectedDate(cell.date);
                          setKeepShowAllDates(false);
                        }}
                        onDoubleClick={() => openCreateScreen(cell.date)}
                        className={`group/cell min-h-[64px] sm:min-h-[118px] p-1 sm:p-2 flex flex-col border-r [&:nth-child(7n)]:border-r-0 border-b [&:nth-last-child(-n+7)]:border-b-0 border-[var(--line)] cursor-pointer transition-all duration-150 overflow-hidden ${
                          isHoveredCell
                            ? 'bg-[var(--c1)]/15 ring-2 ring-inset ring-[var(--c1)] z-10'
                            : isDraggingAny
                            ? 'opacity-50'
                            : isSelected
                            ? 'bg-[var(--c1)]/8 ring-1 ring-inset ring-[var(--c1)]/60'
                            : cell.inCurrentMonth
                            ? 'hover:bg-[var(--bg)]/45'
                            : 'bg-[var(--bg)]/35 opacity-80 hover:opacity-100'
                        }`}
                      >
                        <div className="flex items-center justify-center sm:justify-between gap-1 shrink-0">
                          <span
                            className={`text-[11px] sm:text-xs tabular-nums leading-none ${
                              cell.isBaseToday
                                ? 'w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pri-bg)] text-[var(--pri-fg)] font-semibold inline-flex items-center justify-center'
                                : isSelected
                                ? 'font-semibold text-[var(--c1)] px-1'
                                : cell.inCurrentMonth
                                ? 'font-medium text-[var(--fg)] px-1'
                                : 'text-[var(--mut)]/80 px-1'
                            }`}
                          >
                            {cell.dayNum === 1 && !cell.isBaseToday
                              ? `${cellHead.monthShort} 1`
                              : cell.dayNum}
                          </span>

                          {!isDraggingAny && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedDate(cell.date);
                                openCreateScreen(cell.date);
                              }}
                              aria-label={`Create task on ${cell.date}`}
                              title={`Create task on ${cellHead.dayNum} ${cellHead.monthShort}`}
                              className={`hidden sm:inline-flex p-0.5 rounded-full text-[var(--mut)] hover:text-[var(--fg)] hover:bg-[var(--bg)] cursor-pointer transition-opacity ${
                                isSelected ? 'opacity-80' : 'opacity-25 group-hover/cell:opacity-100'
                              }`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Mobile (<sm): Compact colored dots */}
                        <div className="flex sm:hidden flex-wrap justify-center items-center gap-0.5 mt-1">
                          {visibleTasks.slice(0, 4).map((t) => (
                            <span
                              key={t.id}
                              style={{ backgroundColor: `var(${getTagColorVar(t.tag)})` }}
                              className={`w-1.5 h-1.5 rounded-full ${t.done ? 'opacity-35' : ''}`}
                            />
                          ))}
                          {visibleTasks.length > 4 && (
                            <span className="text-[9px] text-[var(--mut)] leading-none tabular-nums">
                              +{visibleTasks.length - 4}
                            </span>
                          )}
                        </div>

                        {/* Desktop/Tablet (sm+): Borderless dot + text items matching Google Calendar */}
                        <div className="hidden sm:flex flex-col gap-0.5 mt-1 min-h-0 flex-1">
                          {cappedTasks.map((task) => {
                            const { title } = splitTitleAndDetail(task.text);
                            const cVar = getTagColorVar(task.tag);
                            const justDropped = justDroppedId === task.id;
                            return (
                              <div
                                key={task.id}
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  startPointerTracking(e, task);
                                }}
                                onClick={(e) => e.stopPropagation()}
                                onDoubleClick={(e) => e.stopPropagation()}
                                style={{ touchAction: 'none' }}
                                title={`${title}${task.tag ? ` · ${task.tag}` : ''}`}
                                className={`flex items-center gap-1.5 rounded px-1 py-0.5 text-[11px] leading-tight cursor-grab active:cursor-grabbing ${
                                  isDraggingAny
                                    ? 'opacity-45 grayscale'
                                    : justDropped
                                    ? 'animate-task-land bg-[var(--c1)]/15'
                                    : task.done
                                    ? 'opacity-65 line-through'
                                    : 'hover:bg-[var(--bg)]/80'
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  style={{ backgroundColor: `var(${cVar})` }}
                                  className="w-2 h-2 rounded-full shrink-0"
                                />
                                <span className="truncate text-[var(--fg)]">{title}</span>
                              </div>
                            );
                          })}
                          {hiddenCount > 0 && (
                            <div className="text-[11px] font-medium text-[var(--mut)] px-1 tabular-nums mt-auto">
                              {hiddenCount} more
                            </div>
                          )}
                          {isHoveredCell && visibleTasks.length < MAX_CALENDAR_TASKS && (
                            <div className="animate-drop-slot mt-auto rounded border border-dashed border-[var(--c1)] bg-[var(--c1)]/15 text-[10px] text-center font-semibold text-[var(--c1)] py-0.5">
                              Drop · {cellHead.dayNum}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* ======================== VIEW 2: 3-DAY COLUMN BOARD (SCROLL / SWIPE / PAN DATES) ======================== */}
          {!showSheetView && viewMode === '3day' && (
            <div className="flex-1 flex flex-col gap-2.5 min-h-0 overflow-x-hidden">
              <div className="flex-1 flex items-stretch gap-2 min-h-0">
                <button
                  type="button"
                  onClick={() => stepThreeDays(-1)}
                  aria-label="Previous day"
                  title={`Previous day · ${formatDayHeader(addDays(windowStart, -1)).dayNum} ${formatDayHeader(addDays(windowStart, -1)).monthShort} (←)`}
                  className="hidden md:flex w-8 shrink-0 items-center justify-center rounded-2xl border border-[var(--line)] bg-[var(--panel)]/65 text-[var(--mut)] hover:text-[var(--pri-bg)] hover:border-[var(--pri-bg)] hover:bg-[var(--panel)] transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                <div
                  onWheel={(e) => {
                    if (isDraggingAny) return;
                    const now = Date.now();
                    const useHorizontal = Math.abs(e.deltaX) >= Math.abs(e.deltaY);
                    const rawDelta = useHorizontal ? e.deltaX : e.deltaY;
                    if (Math.abs(rawDelta) < 4) return;

                    if (!useHorizontal) {
                      let el = e.target as HTMLElement | null;
                      while (el && el !== e.currentTarget) {
                        const canScrollVertically = el.scrollHeight > el.clientHeight + 2;
                        if (canScrollVertically) {
                          const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
                          const atTop = el.scrollTop <= 2;
                          if ((rawDelta > 0 && !atBottom) || (rawDelta < 0 && !atTop)) {
                            return;
                          }
                        }
                        el = el.parentElement;
                      }
                    }

                    if (now < wheelLockUntilRef.current) {
                      wheelAccumRef.current = 0;
                      return;
                    }
                    wheelAccumRef.current += rawDelta;
                    if (Math.abs(wheelAccumRef.current) >= 64) {
                      const step = wheelAccumRef.current > 0 ? 1 : -1;
                      wheelAccumRef.current = 0;
                      wheelLockUntilRef.current = now + 620;
                      stepThreeDays(step);
                    }
                  }}
                  onTouchStart={(e) => {
                    if (isDraggingAny) return;
                    const target = e.target as HTMLElement | null;
                    if (target?.closest('[data-drag-handle], input, textarea, select, button')) return;
                    const t = e.touches[0];
                    if (t) touchSwipeStartRef.current = { x: t.clientX, y: t.clientY };
                  }}
                  onTouchEnd={(e) => {
                    const start = touchSwipeStartRef.current;
                    touchSwipeStartRef.current = null;
                    if (!start || isDraggingAny) return;
                    const t = e.changedTouches[0];
                    if (!t) return;
                    const dx = t.clientX - start.x;
                    const dy = t.clientY - start.y;
                    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.25) {
                      stepThreeDays(dx < 0 ? 1 : -1);
                    }
                  }}
                  className={`flex-1 min-w-0 grid grid-cols-1 md:grid-cols-3 gap-3.5 items-stretch ${
                    isDraggingAny
                      ? 'relative z-40'
                      : threeDaySlideDir === 'next'
                      ? 'animate-slide-next'
                      : threeDaySlideDir === 'prev'
                      ? 'animate-slide-prev'
                      : ''
                  }`}
                >
              {threeDays.map((dateStr) => {
                const head = formatDayHeader(dateStr);
                const dayTasks = sortTasksList(
                  tasks.filter((t) => t.date === dateStr && isTagVisible(t)),
                  sortMode
                );
                // One-time tasks first, then repeating ones (shown under a "Repeating" line)
                const activeTasks = [
                  ...dayTasks.filter((t) => !t.done && !t.repeatId),
                  ...dayTasks.filter((t) => !t.done && t.repeatId),
                ];
                const doneTasks = dayTasks.filter((t) => t.done);

                const isHoveredCol = isDraggingAny && dropTarget?.date === dateStr;
                const visibleActiveTasks = isDraggingAny
                  ? activeTasks.filter((t) => t.id !== activeDrag.task.id)
                  : activeTasks;

                const otherDays = threeDays.filter((d) => d !== dateStr);

                return (
                  <section
                    key={dateStr}
                    ref={(el) => {
                      colRefs.current[dateStr] = el;
                    }}
                    className={`rounded-2xl border p-4 flex flex-col gap-3 min-h-[380px] sm:min-h-[440px] md:h-full transition-all duration-200 ${
                      isHoveredCol
                        ? 'border-2 border-[var(--c1)] ring-4 ring-[var(--c1)]/30 bg-[var(--panel)] shadow-2xl scale-[1.015] opacity-100'
                        : isDraggingAny
                        ? 'border-[var(--line)]/60 bg-neutral-300/65 dark:bg-neutral-900/75 opacity-55 scale-[0.985]'
                        : 'border-[var(--line)] bg-[var(--panel)]'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2 pb-2.5 border-b border-[var(--line)]">
                      <div className="flex items-baseline gap-2">
                        <span
                          className={`font-display text-2xl tabular-nums leading-none ${
                            head.isBaseToday ? 'text-[var(--c1)]' : ''
                          }`}
                        >
                          {head.dayNum}
                        </span>
                        <span className="text-xs text-[var(--mut)]">{head.monthWeekday}</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-[var(--mut)] tabular-nums">
                        {head.isBaseToday && <span className="font-medium text-[var(--c1)]">Today</span>}
                        {head.isBaseToday && <span aria-hidden="true">·</span>}
                        <span>{activeTasks.length} open</span>
                      </div>
                    </div>

                    {/* Task list scrolls inside the column, so busy days keep the same screen size */}
                    <div className="flex flex-col gap-2 overflow-y-auto pr-1 -mr-1 max-h-[calc(100vh-330px)] min-h-[120px]">
                      {visibleActiveTasks.map((task, idx) => {
                        const { title, detail } = splitTitleAndDetail(task.text);
                        const justDropped = justDroppedId === task.id;
                        const showSlotBefore = isHoveredCol && dropTarget?.index === idx;
                        const firstRepeating = !!task.repeatId && (idx === 0 || !visibleActiveTasks[idx - 1].repeatId);

                        return (
                          <Fragment key={task.id}>
                            {firstRepeating && (
                              <div className="flex items-center gap-2 pt-1 text-[11px] font-medium text-[var(--mut)]">
                                <Repeat className="w-3 h-3" />
                                Repeating
                                <span className="flex-1 h-px bg-[var(--line)]" />
                              </div>
                            )}
                            {showSlotBefore && (
                              <div className="animate-drop-slot h-12 rounded-xl border-2 border-dashed border-[var(--c1)] bg-[var(--c1)]/15 flex items-center justify-center text-xs font-semibold text-[var(--c1)]">
                                Drop in {head.dayNum} {head.monthShort}
                              </div>
                            )}
                            <div
                              ref={(el) => {
                                cardRefs.current[task.id] = el;
                              }}
                              data-task-id={task.id}
                              onPointerDown={(e) => startPointerTracking(e, task)}
                              className={`group rounded-xl border p-2.5 transition-all duration-150 cursor-pointer sm:cursor-grab sm:active:cursor-grabbing ${
                                isDraggingAny
                                  ? 'border-[var(--line)]/50 bg-neutral-400/25 dark:bg-black/45 opacity-45 grayscale'
                                  : justDropped
                                  ? 'animate-task-land border-[var(--c1)] bg-[var(--bg)]'
                                  : 'border-[var(--line)] bg-[var(--bg)]/60 hover:border-[var(--fg)]/35 hover:-translate-y-px'
                              }`}
                            >
                              <div className="flex items-start gap-2">
                                <input
                                  type="checkbox"
                                  checked={task.done}
                                  onChange={() => toggleDone(task.id)}
                                  onPointerDown={(e) => e.stopPropagation()}
                                  className="mt-1 w-4 h-4 accent-[var(--ok)] cursor-pointer shrink-0"
                                />

                                <div className="min-w-0 flex-1">
                                  {(task.tag || task.repeatId) && (
                                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                                      {renderTagBadge(task.tag)}
                                      {renderRepeatBadge(task)}
                                    </div>
                                  )}
                                  <div className="text-sm font-medium leading-snug text-[var(--fg)] break-words">
                                    {title}
                                  </div>
                                  {renderDetailWithLinks(detail)}
                                  {task.note && (
                                    <div className="mt-1 text-xs leading-snug text-[var(--fg)]/80 break-words">📝 {task.note}</div>
                                  )}

                                  {!isDraggingAny && (
                                    <div className="mt-2 flex sm:hidden sm:group-hover:flex sm:group-focus-within:flex flex-wrap items-center justify-between gap-1.5">
                                      <div className="flex items-center gap-1">
                                        <span className="text-[11px] text-[var(--mut)] mr-0.5">Move:</span>
                                        {otherDays.map((targetDate) => (
                                          <button
                                            key={targetDate}
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              moveTask(task.id, targetDate);
                                            }}
                                            className="px-2 py-0.5 text-[11px] rounded-md border border-[var(--line)] bg-[var(--panel)] hover:border-[var(--c1)] hover:text-[var(--c1)] cursor-pointer tabular-nums"
                                          >
                                            {formatDayHeader(targetDate).dayNum} {formatDayHeader(targetDate).monthShort}
                                          </button>
                                        ))}
                                      </div>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          deleteTask(task.id);
                                        }}
                                        aria-label="Delete task"
                                        className="p-1 rounded text-[var(--mut)] hover:text-[var(--bad)] cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  )}
                                </div>

                                <div
                                  data-drag-handle="1"
                                  style={{ touchAction: 'none' }}
                                  onPointerDown={(e) => startPointerTracking(e, task, true)}
                                  className="p-1 -mr-1 text-[var(--mut)]/70 hover:text-[var(--fg)] cursor-grab active:cursor-grabbing shrink-0"
                                >
                                  <GripVertical className="w-4 h-4" />
                                </div>
                              </div>
                            </div>
                          </Fragment>
                        );
                      })}

                      {isHoveredCol && (dropTarget?.index ?? 0) >= visibleActiveTasks.length && (
                        <div className="animate-drop-slot h-12 rounded-xl border-2 border-dashed border-[var(--c1)] bg-[var(--c1)]/15 flex items-center justify-center text-xs font-semibold text-[var(--c1)]">
                          Drop in {head.dayNum} {head.monthShort}
                        </div>
                      )}

                      {/* Completed: always visible, struck through; one tap on the box un-ticks */}
                      {doneTasks.length > 0 && (
                        <div className="flex items-center gap-2 pt-1 text-[11px] font-medium text-[var(--mut)]">
                          Done ({doneTasks.length})
                          <span className="flex-1 h-px bg-[var(--line)]" />
                        </div>
                      )}
                      {doneTasks
                        .filter((t) => !(isDraggingAny && activeDrag?.task.id === t.id))
                        .map((task) => {
                          const { title, detail } = splitTitleAndDetail(task.text);
                          return (
                            <div
                              key={task.id}
                              data-task-id={task.id}
                              onClick={() => openTaskEditor(task)}
                              className={`group flex items-start gap-2 rounded-lg border p-2 cursor-pointer hover:border-[var(--fg)]/30 ${
                                justDroppedId === task.id
                                  ? 'animate-task-land border-[var(--c1)] bg-[var(--c1)]/10'
                                  : 'border-[var(--line)]/70 bg-[var(--bg)]/35'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={task.done}
                                onClick={(e) => e.stopPropagation()}
                                onChange={() => toggleDone(task.id)}
                                title="Tap to mark as not done"
                                className="mt-0.5 w-4 h-4 accent-[var(--ok)] cursor-pointer shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-medium line-through text-[var(--mut)] break-words">{title}</div>
                                {detail && (
                                  <div className="mt-0.5 text-[11px] leading-snug text-[var(--mut)]/80 line-clamp-2 break-words">
                                    {detail.replace(/\n/g, ' · ')}
                                  </div>
                                )}
                                {task.note && (
                                  <div className="mt-1 text-[11px] leading-snug text-[var(--fg)]/80 line-clamp-2 break-words">
                                    📝 {task.note}
                                  </div>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteTask(task.id);
                                }}
                                aria-label="Delete completed task"
                                className="p-0.5 text-[var(--mut)] hover:text-[var(--bad)] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                    </div>

                    <button
                      type="button"
                      onClick={() => openCreateScreen(dateStr)}
                      className="mt-auto inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-xl border border-dashed border-[var(--line)] text-[var(--mut)] hover:text-[var(--fg)] hover:border-[var(--fg)]/40 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add task
                    </button>
                  </section>
                );
              })}
                </div>

                <button
                  type="button"
                  onClick={() => stepThreeDays(1)}
                  aria-label="Next day"
                  title={`Next day · ${formatDayHeader(addDays(windowStart, 3)).dayNum} ${formatDayHeader(addDays(windowStart, 3)).monthShort} (→)`}
                  className="hidden md:flex w-8 shrink-0 items-center justify-center rounded-2xl border border-[var(--line)] bg-[var(--panel)]/65 text-[var(--mut)] hover:text-[var(--pri-bg)] hover:border-[var(--pri-bg)] hover:bg-[var(--panel)] transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>

              {/* Subtle 3-Day Date Pan / Quick-Step Strip */}
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--mut)] pt-0.5">
                <button
                  type="button"
                  onClick={() => stepThreeDays(-1)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] hover:border-[var(--pri-bg)] hover:text-[var(--pri-bg)] transition-colors cursor-pointer tabular-nums"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>
                    {formatDayHeader(addDays(windowStart, -1)).dayNum}{' '}
                    {formatDayHeader(addDays(windowStart, -1)).monthShort}
                  </span>
                </button>

                <span className="hidden sm:inline text-[11px] text-[var(--mut)] text-center">
                  Scroll wheel, swipe left/right, or use arrow keys to slide dates
                </span>

                <button
                  type="button"
                  onClick={() => stepThreeDays(1)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] hover:border-[var(--pri-bg)] hover:text-[var(--pri-bg)] transition-colors cursor-pointer tabular-nums"
                >
                  <span>
                    {formatDayHeader(addDays(windowStart, 3)).dayNum}{' '}
                    {formatDayHeader(addDays(windowStart, 3)).monthShort}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* ======================== VIEW 3: FULL GOOGLE-CLEAN MONTH CALENDAR ======================== */}
          {!showSheetView && viewMode === 'month' && (
            <div
              {...monthNavProps}
              className={`w-full flex-1 flex flex-col rounded-2xl border border-[var(--line)] bg-[var(--panel)] overflow-hidden transition-all duration-200 ${
                isDraggingAny ? 'relative z-40' : ''
              }`}
            >
              {renderMonthBar()}
              <div className="grid grid-cols-7 border-b border-[var(--line)] shrink-0">
                {['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((wd) => (
                  <div
                    key={wd}
                    className="px-1.5 sm:px-3 py-2 text-center text-[10px] sm:text-[11px] font-medium tracking-wider text-[var(--mut)] border-r border-[var(--line)] last:border-r-0"
                  >
                    <span className="sm:hidden">{wd.slice(0, 1)}</span>
                    <span className="hidden sm:inline">{wd}</span>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 auto-rows-fr flex-1">
                {monthGridCells.map((cell) => {
                  const rawDayTasks = tasks.filter((t) => t.date === cell.date && isTagVisible(t));
                  const dayTasks = sortTasksList(rawDayTasks, sortMode);
                  const visibleTasks = isDraggingAny
                    ? dayTasks.filter((t) => t.id !== activeDrag.task.id)
                    : dayTasks;
                  const cappedTasks = visibleTasks.slice(0, MAX_CALENDAR_TASKS);
                  const hiddenCount = Math.max(0, visibleTasks.length - MAX_CALENDAR_TASKS);
                  const isHoveredCell = isDraggingAny && dropTarget?.date === cell.date;
                  const cellHead = formatDayHeader(cell.date);

                  return (
                    <div
                      key={cell.date}
                      ref={(el) => {
                        colRefs.current[cell.date] = el;
                      }}
                      onClick={() => openCreateScreen(cell.date)}
                      className={`group/cell min-h-[78px] sm:min-h-[124px] p-1 sm:p-2 flex flex-col gap-0.5 border-r [&:nth-child(7n)]:border-r-0 border-b [&:nth-last-child(-n+7)]:border-b-0 border-[var(--line)] cursor-pointer overflow-hidden transition-all duration-150 ${
                        isHoveredCell
                          ? 'bg-[var(--c1)]/12 ring-2 ring-inset ring-[var(--c1)] z-10'
                          : isDraggingAny
                          ? 'opacity-50'
                          : cell.inCurrentMonth
                          ? 'hover:bg-[var(--bg)]/40'
                          : 'bg-[var(--bg)]/35 opacity-80 hover:opacity-100'
                      }`}
                    >
                      <div className="flex items-center justify-center sm:justify-between gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            jumpToDate(cell.date, 'split');
                          }}
                          title={`Open ${cellHead.dayNum} ${cellHead.monthShort} in Split Keep Panel`}
                          className={`text-[11px] sm:text-xs tabular-nums cursor-pointer ${
                            cell.isBaseToday
                              ? 'w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pri-bg)] text-[var(--pri-fg)] font-semibold inline-flex items-center justify-center'
                              : cell.inCurrentMonth
                              ? 'font-medium text-[var(--fg)] hover:underline px-1'
                              : 'text-[var(--mut)]/80 hover:underline px-1'
                          }`}
                        >
                          {cell.dayNum === 1 && !cell.isBaseToday
                            ? `${cellHead.monthShort} 1`
                            : cell.dayNum}
                        </button>

                        {!isDraggingAny && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openCreateScreen(cell.date);
                            }}
                            aria-label={`Create task on ${cell.date}`}
                            className="hidden sm:inline-flex p-0.5 rounded-full text-[var(--mut)] opacity-25 group-hover/cell:opacity-100 focus:opacity-100 hover:text-[var(--fg)] hover:bg-[var(--bg)] cursor-pointer transition-opacity"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Mobile (<sm): Compact colored dots */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          jumpToDate(cell.date, 'split');
                        }}
                        className="flex sm:hidden flex-wrap justify-center items-center gap-0.5 mt-1 cursor-pointer"
                      >
                        {visibleTasks.slice(0, 4).map((t) => (
                          <span
                            key={t.id}
                            style={{ backgroundColor: `var(${getTagColorVar(t.tag)})` }}
                            className={`w-1.5 h-1.5 rounded-full ${t.done ? 'opacity-35' : ''}`}
                          />
                        ))}
                        {visibleTasks.length > 4 && (
                          <span className="text-[9px] text-[var(--mut)] tabular-nums">
                            +{visibleTasks.length - 4}
                          </span>
                        )}
                      </button>

                      {/* Desktop/Tablet (sm+): Google Calendar borderless dot + title items */}
                      <div className="hidden sm:flex flex-col gap-0.5 flex-1 min-h-0 mt-0.5">
                        {cappedTasks.map((task) => {
                          const { title } = splitTitleAndDetail(task.text);
                          const justDropped = justDroppedId === task.id;
                          const cVar = getTagColorVar(task.tag);

                          return (
                            <div
                              key={task.id}
                              ref={(el) => {
                                cardRefs.current[task.id] = el;
                              }}
                              onPointerDown={(e) => startPointerTracking(e, task)}
                              onClick={(e) => e.stopPropagation()}
                              style={{ touchAction: 'none' }}
                              title={`${title}${task.tag ? ` · ${task.tag}` : ''}`}
                              className={`rounded px-1.5 py-0.5 text-[11px] leading-snug flex items-center gap-1.5 cursor-grab active:cursor-grabbing transition-all duration-150 ${
                                isDraggingAny
                                  ? 'opacity-45 grayscale'
                                  : justDropped
                                  ? 'animate-task-land bg-[var(--c1)]/15'
                                  : task.done
                                  ? 'opacity-65 line-through'
                                  : 'hover:bg-[var(--bg)]/80'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                style={{ backgroundColor: `var(${cVar})` }}
                                className="w-2 h-2 rounded-full shrink-0"
                              />
                              <span className="min-w-0 flex-1 truncate font-medium text-[var(--fg)]">
                                {title}
                              </span>
                            </div>
                          );
                        })}

                        {hiddenCount > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              jumpToDate(cell.date, 'split');
                            }}
                            className="text-left text-[11px] font-medium text-[var(--mut)] hover:text-[var(--c1)] cursor-pointer tabular-nums px-1 mt-auto"
                          >
                            {hiddenCount} more
                          </button>
                        )}

                        {isHoveredCell && visibleTasks.length < MAX_CALENDAR_TASKS && (
                          <div className="animate-drop-slot mt-auto h-6 rounded border border-dashed border-[var(--c1)] bg-[var(--c1)]/15 flex items-center justify-center text-[10px] font-semibold text-[var(--c1)]">
                            Drop · {cellHead.dayNum} {cellHead.monthShort}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </main>
      </div>

      <datalist id="studio-tag-options">
        {availableTags.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>

      {/* ======================== GOOGLE-STYLE FULL-SCREEN DISTRACTION-FREE TASK EDITOR ======================== */}
      {/* Footer: what this free app is and where data lives */}
      <footer className="px-4 pt-2 pb-24 sm:pb-6 text-center text-xs text-[var(--mut)]">
        SheetToTask · free &amp; open source ·{' '}
        {sync.status === 'synced' || sync.status === 'saving'
          ? 'Synced to your account'
          : 'Your tasks stay on this device'}{' '}
        ·{' '}
        <a
          href="https://github.com/PankajKukreti/SheetToTask"
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 hover:text-[var(--fg)]"
        >
          Make it yours
        </a>
        {sampleCount === 0 && (
          <>
            {' '}·{' '}
            <button type="button" onClick={showSampleTasks} className="underline underline-offset-2 hover:text-[var(--fg)] cursor-pointer">
              Show sample tasks
            </button>
          </>
        )}
      </footer>

      {importOpen && (
        <ImportDialog
          existing={tasks}
          onImport={(rows) => setTasks((prev) => [...prev, ...rows])}
          onClose={() => setImportOpen(false)}
        />
      )}

      {/* Phone: round Create button where the thumb is */}
      {!editorMode && (
        <button
          type="button"
          onClick={() => openCreateScreen()}
          aria-label="Create task"
          style={{ backgroundColor: 'color-mix(in srgb, var(--c1) 14%, var(--panel))' }}
          className="sm:hidden fixed right-5 bottom-6 z-40 w-15 h-15 rounded-2xl border border-[var(--c1)]/40 text-[var(--fg)] shadow-lg shadow-black/25 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
        >
          <Plus className="w-7 h-7 text-[var(--c1)]" strokeWidth={2.5} />
        </button>
      )}

      {editorMode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editorMode === 'create' ? 'Create task' : 'Edit task'}
          className="fixed inset-0 z-50 bg-[var(--bg)] text-[var(--fg)] overflow-y-auto"
        >
          <form
            onSubmit={handleEditorSave}
            className="max-w-4xl mx-auto px-4 sm:px-6 py-5 sm:py-8 grid gap-6"
          >
            {/* Top Google-style Action Header: [X]  [ Add title ________ ]  [ Save ] */}
            <div className="flex items-start sm:items-center gap-3 sm:gap-4">
              <button
                type="button"
                onClick={() => setEditorMode(null)}
                aria-label="Close editor"
                className="p-2 rounded-full hover:bg-[var(--panel)] text-[var(--mut)] hover:text-[var(--fg)] cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>

              <input
                type="text"
                value={editorTitle}
                onChange={(e) => {
                  setEditorTitle(e.target.value);
                  markEdited();
                }}
                placeholder="Add title"
                autoFocus
                required
                className={`flex-1 min-w-0 bg-transparent text-xl sm:text-2xl font-normal pb-1.5 border-b-2 border-[var(--line)] focus:border-[var(--c1)] outline-none placeholder:text-[var(--mut)]/70 ${
                  editorDone ? 'line-through opacity-75' : ''
                }`}
              />

              <button
                type="submit"
                disabled={!!repeatWarn}
                title={repeatWarn ? 'Choose OK or Cancel on the repeat warning first' : undefined}
                className="px-5 sm:px-7 py-2 text-sm font-semibold rounded-full bg-[var(--pri-bg)] text-[var(--pri-fg)] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
              >
                {editorMode === 'edit' ? 'Update' : 'Save'}
              </button>
            </div>

            {/* Done task: first thing you see is its status, with one tap to change it */}
            {editorMode === 'edit' && editorOriginalRef.current?.done && (
              <div className="sm:pl-12">
                {editorDone ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--ok)]/40 bg-[var(--ok)]/10 px-4 py-2.5 text-sm">
                    <span className="font-medium text-[var(--fg)]">✓ This task is done</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditorDone(false);
                        setAutoUnticked(false);
                        doneDecidedRef.current = true;
                      }}
                      className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] cursor-pointer"
                    >
                      Mark as not done
                    </button>
                  </div>
                ) : (
                  <div
                    key={autoUnticked ? 'auto' : 'manual'}
                    className="animate-task-land flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--warn)]/50 bg-[var(--warn)]/10 px-4 py-2.5 text-sm"
                  >
                    <span className="font-medium text-[var(--fg)]">
                      ↩ {autoUnticked ? 'Un-ticked because you edited it' : 'Will be saved as not done'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditorDone(true);
                        setAutoUnticked(false);
                        doneDecidedRef.current = true;
                      }}
                      className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] cursor-pointer"
                    >
                      Keep it done
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Date row: quick day chips first, calendar second, repeat chip last */}
            <div className="grid gap-2.5 sm:pl-12">
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                {[0, 1, 2].map((offset) => {
                  const d = addDays(TODAY, offset);
                  const meta = formatDayHeader(d);
                  const weekday = meta.fullPretty.split(',')[0].slice(0, 3);
                  const label = offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : `${weekday} ${meta.dayNum}`;
                  const selected = editorDate === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setEditorDate(d)}
                      className={`px-3.5 py-2 rounded-lg border cursor-pointer ${
                        selected
                          ? 'border-[var(--c1)] bg-[var(--c1)]/15 font-semibold text-[var(--fg)]'
                          : 'border-[var(--line)] bg-[var(--panel)] text-[var(--mut)] hover:text-[var(--fg)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}

                {(() => {
                  const isCustom = ![0, 1, 2].some((o) => addDays(TODAY, o) === editorDate);
                  const meta = editorDate ? formatDayHeader(editorDate) : null;
                  return (
                    <label
                      className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border cursor-pointer ${
                        isCustom
                          ? 'border-[var(--c1)] bg-[var(--c1)]/15 font-semibold text-[var(--fg)]'
                          : 'border-[var(--line)] bg-[var(--panel)] text-[var(--mut)] hover:text-[var(--fg)]'
                      }`}
                      onClick={() => {
                        try {
                          editorDateInputRef.current?.showPicker?.();
                        } catch {
                          /* older browsers: the input itself still opens */
                        }
                      }}
                    >
                      <Calendar className="w-4 h-4" />
                      <span>{isCustom && meta ? `${meta.dayNum} ${meta.monthShort}` : 'Pick date'}</span>
                      <input
                        ref={editorDateInputRef}
                        type="date"
                        value={editorDate}
                        onChange={(e) => e.target.value && setEditorDate(e.target.value)}
                        aria-label="Pick a date"
                        className="absolute inset-0 opacity-0 cursor-pointer"
                      />
                    </label>
                  );
                })()}

                {editorMode === 'edit' && !editorOriginalRef.current?.done && (
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[var(--line)] bg-[var(--panel)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editorDone}
                      onChange={(e) => setEditorDone(e.target.checked)}
                      className="w-4 h-4 accent-[var(--ok)] cursor-pointer"
                    />
                    <span>{editorDone ? 'Completed' : 'Mark as completed'}</span>
                  </label>
                )}
              </div>

              {/* Repeat: its own row under the date, left-aligned grey box so it's easy to spot */}
              {editorMode && (() => {
                const plan = editorRepeatEvery !== null ? repeatPlan(editorRepeatEvery) : null;
                const start = editorDate || TODAY;
                const startMeta = formatDayHeader(start);
                const last = plan ? repeatDate(start, plan.every, plan.count - 1) : start;
                const lastMeta = formatDayHeader(last);
                const wasEvery = editingTask?.repeatId ? editingTask.repeatEvery ?? 1 : null;
                const changed = editorMode === 'edit' && wasEvery !== editorRepeatEvery;
                // Editing a task that already repeats: changing it affects the later entries, so ask first
                const chooseRepeat = (next: number | null) => {
                  if (next === editorRepeatEvery) return;
                  const needsWarning = editorMode === 'edit' && wasEvery !== null && next !== wasEvery;
                  if (needsWarning && !repeatWarn) setRepeatWarn({ previous: editorRepeatEvery });
                  if (next === wasEvery) setRepeatWarn(null);
                  setEditorRepeatEvery(next);
                };
                return (
                  <div className="grid gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                      <button
                        type="button"
                        onClick={() => setEditorRepeatOpen((v) => !v)}
                        aria-expanded={editorRepeatOpen}
                        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border cursor-pointer ${
                          plan
                            ? 'border-[var(--c5)] bg-[var(--c5)]/15 font-semibold text-[var(--fg)]'
                            : 'border-[var(--line)] bg-[var(--panel)] text-[var(--mut)] hover:text-[var(--fg)]'
                        }`}
                      >
                        <Repeat className="w-4 h-4" />
                        {plan ? `${plan.label} · from ${startMeta.dayNum} ${startMeta.monthShort}` : "Doesn't repeat"}
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${editorRepeatOpen ? 'rotate-180' : ''}`} />
                      </button>
                      {plan && (
                        <button
                          type="button"
                          onClick={() => {
                            chooseRepeat(null);
                            setEditorRepeatOpen(false);
                          }}
                          aria-label="Stop repeating"
                          title="Make it a one-time task"
                          className="p-2 rounded-lg text-[var(--mut)] hover:text-[var(--fg)] hover:bg-[var(--panel)] cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {editorRepeatOpen && (
                      <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3">
                        {REPEAT_PLANS.map((p) => {
                          const selected = editorRepeatEvery === p.every;
                          return (
                            <button
                              key={p.every}
                              type="button"
                              onClick={() => chooseRepeat(p.every)}
                              className={`px-3 py-1.5 rounded-lg border cursor-pointer ${
                                selected
                                  ? 'border-[var(--c5)] bg-[var(--c5)]/15 font-semibold text-[var(--fg)]'
                                  : 'border-[var(--line)] bg-[var(--bg)] text-[var(--mut)] hover:text-[var(--fg)]'
                              }`}
                            >
                              {p.label}
                            </button>
                          );
                        })}
                        <span aria-hidden="true" className="w-px h-5 bg-[var(--line)] mx-1" />
                        <label className="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] cursor-pointer">
                          <Calendar className="w-4 h-4 text-[var(--mut)]" />
                          <span>
                            Starts {startMeta.dayNum} {startMeta.monthShort}
                          </span>
                          <input
                            type="date"
                            value={start}
                            onChange={(e) => e.target.value && setEditorDate(e.target.value)}
                            aria-label="Repeat starts on"
                            className="absolute inset-0 opacity-0 cursor-pointer"
                          />
                        </label>
                        {plan && (
                          <button
                            type="button"
                            onClick={() => setEditorRepeatOpen(false)}
                            className="ml-auto px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] font-semibold cursor-pointer"
                          >
                            Done
                          </button>
                        )}
                      </div>
                    )}

                    {/* Warning with OK / Cancel when changing an existing repeat */}
                    {repeatWarn && (
                      <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--warn)]/50 bg-[var(--warn)]/10 px-4 py-3 text-sm">
                        <span className="flex-1 min-w-0 text-[var(--fg)]">
                          ⚠ Changing this also changes the scheduled entries after this one. Earlier entries stay.
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditorRepeatEvery(repeatWarn.previous);
                            setRepeatWarn(null);
                          }}
                          className="px-4 py-1.5 text-xs font-medium rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRepeatWarn(null);
                            setEditorRepeatOpen(false);
                          }}
                          className="px-5 py-1.5 text-xs font-semibold rounded-lg bg-[var(--pri-bg)] text-[var(--pri-fg)] cursor-pointer"
                        >
                          OK
                        </button>
                      </div>
                    )}

                    {/* New task only: one short line saying what will be created */}
                    {editorMode === 'create' && plan && (
                      <p className="text-xs text-[var(--mut)]">
                        {plan.every === 0
                          ? 'Every day, until you stop it.'
                          : `${plan.count} tasks: ${startMeta.dayNum} ${startMeta.monthShort} → ${lastMeta.dayNum} ${lastMeta.monthShort}`}
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Spacious Task-First Editor Body (1. Tag -> 2. Description -> 3. Meeting Link) */}
            <div className="sm:pl-12 grid gap-4">
              <div className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-4 sm:p-6 grid gap-5">
                {/* 1. Tag Selector Row (Single-select checkboxes, no redundant text input) */}
                <div className="flex items-start gap-3">
                  <Tag className="w-4 h-4 mt-1.5 text-[var(--c1)] shrink-0" />
                  <div className="flex-1 min-w-0 grid gap-2.5">
                    <label className="text-xs font-medium text-[var(--mut)]">
                      Tag
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      {availableTags.map((tName) => {
                        const selected = editorTag.trim().toLowerCase() === tName.toLowerCase();
                        const cVar = getTagColorVar(tName);
                        return (
                          <button
                            key={tName}
                            type="button"
                            onClick={() => {
                              setEditorTag(selected ? '' : tName);
                              markEdited();
                            }}
                            aria-pressed={selected}
                            style={
                              selected
                                ? {
                                    borderColor: `var(${cVar})`,
                                    backgroundColor: `color-mix(in srgb, var(${cVar}) 16%, var(--panel))`,
                                  }
                                : undefined
                            }
                            className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs sm:text-sm rounded-lg border transition-all cursor-pointer ${
                              selected
                                ? 'font-semibold text-[var(--fg)] shadow-xs'
                                : 'border-[var(--line)] bg-[var(--bg)] text-[var(--mut)] hover:text-[var(--fg)] hover:border-[var(--fg)]/30'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              style={{ backgroundColor: `var(${cVar})` }}
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                            />
                            <span>{tName}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* 2. Description / Notes Row */}
                <div className="flex items-start gap-3">
                  <AlignLeft className="w-4 h-4 mt-2.5 text-[var(--mut)] shrink-0" />
                  <div className="flex-1 min-w-0 grid gap-1.5">
                    <label className="text-xs font-medium text-[var(--mut)]">
                      Description / notes
                    </label>
                    <textarea
                      rows={6}
                      value={editorNotes}
                      onChange={(e) => {
                        setEditorNotes(e.target.value);
                        markEdited();
                      }}
                      placeholder="Checklist items, task details, or notes…"
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] resize-y leading-relaxed"
                    />
                  </div>
                </div>

                {/* 3. Note: what happened (shows on the card and in the Report) */}
                <div className="flex items-start gap-3">
                  <StickyNote className="w-4 h-4 mt-2.5 text-[var(--warn)] shrink-0" />
                  <div className="flex-1 min-w-0 grid gap-1.5">
                    <label className="text-xs font-medium text-[var(--mut)]">
                      Note <span className="font-normal">· what happened (shows in Report)</span>
                    </label>
                    <textarea
                      rows={2}
                      value={editorNote}
                      onChange={(e) => {
                        setEditorNote(e.target.value);
                        markEdited();
                      }}
                      placeholder="e.g. Client replied: no longer needs the service"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] resize-y"
                    />
                  </div>
                </div>

                {editorUrls.length > 0 && (
                  <div className="border-t border-[var(--line)] pt-4 flex flex-wrap items-center gap-2">
                    {editorUrls.map((url, idx) => (
                      <a
                        key={idx}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--c1)]/40 bg-[var(--c1)]/10 text-[var(--c1)] hover:opacity-85 max-w-xs"
                      >
                        <span className="truncate">{url.replace(/^https?:\/\//i, '')}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    ))}
                  </div>
                )}
              </div>

              {/* Questions asked on save / delete (one at a time, plain words) */}
              {editorPrompt && (
                <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--warn)]/50 bg-[var(--warn)]/10 px-4 py-3 text-sm">
                  <span className="flex-1 min-w-0 text-[var(--fg)]">
                    {editorPrompt === 'scope' && 'This task repeats. Change the name, description and tag for:'}
                    {editorPrompt === 'done' && 'This task was marked done. Save it as not done?'}
                    {editorPrompt === 'delete' &&
                      (editingTask?.repeatId
                        ? `This task repeats. Delete all ${tasks.filter((t) => t.repeatId === editingTask.repeatId).length} entries of it?`
                        : 'Delete this task completely?')}
                  </span>
                  {editorPrompt === 'scope' && (
                    <>
                      <button type="button" onClick={() => answerPrompt({ scope: 'one' })} className="px-4 py-1.5 text-xs font-medium rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] cursor-pointer">
                        This entry only
                      </button>
                      <button type="button" onClick={() => answerPrompt({ scope: 'all' })} className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-[var(--pri-bg)] text-[var(--pri-fg)] cursor-pointer">
                        All entries
                      </button>
                    </>
                  )}
                  {editorPrompt === 'done' && (
                    <>
                      <button type="button" onClick={() => answerPrompt({ keepDone: true })} className="px-4 py-1.5 text-xs font-medium rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] cursor-pointer">
                        Keep it done
                      </button>
                      <button type="button" onClick={() => answerPrompt({ keepDone: false })} className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-[var(--pri-bg)] text-[var(--pri-fg)] cursor-pointer">
                        Mark as not done
                      </button>
                    </>
                  )}
                  {editorPrompt === 'delete' && (
                    <>
                      <button type="button" onClick={() => setEditorPrompt(null)} className="px-4 py-1.5 text-xs font-medium rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] cursor-pointer">
                        Cancel
                      </button>
                      <button type="button" onClick={deleteFromEditor} className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-[var(--bad)] text-white cursor-pointer">
                        {editingTask?.repeatId ? 'Delete all' : 'Delete'}
                      </button>
                    </>
                  )}
                </div>
              )}

              {/* Bottom: small Delete on the left, main Update on the right */}
              <div className="flex flex-wrap items-center justify-end gap-3">
                {editorMode === 'edit' && (
                  <button
                    type="button"
                    onClick={() => setEditorPrompt('delete')}
                    className="mr-auto inline-flex items-center gap-1.5 px-2 py-1.5 text-xs text-[var(--mut)] hover:text-[var(--bad)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete task
                  </button>
                )}
                {repeatWarn && <span className="text-xs text-[var(--mut)]">Choose OK or Cancel on the warning above first</span>}
                <button
                  type="submit"
                  disabled={!!repeatWarn}
                  className="px-8 py-2.5 text-sm font-semibold rounded-full bg-[var(--pri-bg)] text-[var(--pri-fg)] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  {editorMode === 'edit' ? 'Update entry' : 'Save'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
