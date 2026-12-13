import { useEffect, useMemo, useRef, useState, Fragment } from 'react';
import { TaskReport } from './TaskReport';
import { ImportDialog } from './ImportDialog';
import { SyncButton } from './SyncButton';
import { RepeatingPanel } from './RepeatingPanel';
import { MobileDrawer, type MobileViewChoice } from './MobileDrawer';
import { MobileDayView } from './MobileDayView';
import { MobileMonthView } from './MobileMonthView';
import { MobileSheetList } from './MobileSheetList';
import { MobileSearchOverlay } from './MobileSearchOverlay';
import { RoundCheckButton } from './RoundCheckButton';
import { PhotoLightboxModal, TaskAttachmentView } from './TaskAttachmentView';
import { APP_VERSION, type ChecklistItem, type SimpleTaskRow, type SortMode } from '../types';
import { getTagCardStyle, getTagColorVar, PRESET_TAGS } from '../lib/tags';
import {
  TODAY,
  addDays,
  REPEAT_PLANS,
  repeatPlan,
  repeatDate,
  isDailyRepeat,
  DAILY_AHEAD,
  shiftMonth,
  formatMonthTitle,
  formatMonthNameOnly,
  formatMonthShort,
  formatMobileTopMonth,
  getMonthGridCells,
  formatDayHeader,
  formatThreeDayRange,
} from '../lib/dates';
import { splitTitleAndDetail, extractUrls, renderDetailWithLinks, renderTextWithLinks, highlightMatch } from '../lib/taskText';
import { buildFourColumnCsv, sortTasksList } from '../lib/csv';
import { makeChecklistId, resetChecklistForRepeat, formatTaskAsPlainText } from '../lib/checklist';
import { ChecklistCardBlock } from './ChecklistCardBlock';
import { compressImageFile } from '../lib/media';
import { fetchLinkPreview, normalizeHttpUrl, type LinkPreviewData } from '../lib/linkPreview';
import { SAMPLE_TASKS } from '../data/sampleTasks';
import { useCloudSync } from '../data/cloudSync';
import {
  Calendar,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  GripVertical,
  ImagePlus,
  LayoutGrid,
  Link2,
  ListChecks,
  Loader2,
  Menu,
  Mic,
  Moon,
  Pin,
  Plus,
  RotateCcw,
  Upload,
  Search,
  Share2,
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
const NAV_STORAGE_KEY = 'sheettotask.nav.v1';
const DRAFT_STORAGE_KEY = 'sheettotask.draft.v1';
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

  const savedNav = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem(NAV_STORAGE_KEY) || 'null');
    } catch {
      return null;
    }
  }, []);
  const [viewMode, setViewMode] = useState<BoardViewMode>(() =>
    savedNav?.viewMode && ['split', '3day', 'month', 'report'].includes(savedNav.viewMode) ? savedNav.viewMode : '3day'
  );
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    typeof savedNav?.selectedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(savedNav.selectedDate) ? savedNav.selectedDate : TODAY
  );
  const [windowStart, setWindowStart] = useState<string>(() =>
    typeof savedNav?.windowStart === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(savedNav.windowStart)
      ? savedNav.windowStart
      : addDays(TODAY, -1)
  );
  const [monthCursor, setMonthCursor] = useState<string>(() =>
    typeof savedNav?.monthCursor === 'string' && /^\d{4}-\d{2}$/.test(savedNav.monthCursor)
      ? savedNav.monthCursor
      : TODAY.slice(0, 7)
  );

  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState<boolean>(false);
  const [mobileMonthCollapsed, setMobileMonthCollapsed] = useState<boolean>(false);
  const [mobileOverdueOpen, setMobileOverdueOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [hiddenTags, setHiddenTags] = useState<Record<string, boolean>>({});
  const [sortMode, setSortMode] = useState<SortMode>('manual');
  const [keepShowAllDates, setKeepShowAllDates] = useState<boolean>(false);

  const [activeDrag, setActiveDrag] = useState<ActiveDragState | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTargetState | null>(null);
  const [justDroppedId, setJustDroppedId] = useState<string | null>(null);
  const [showCompletedByDay, setShowCompletedByDay] = useState<Record<string, boolean>>({});
  const [showSheetView, setShowSheetView] = useState<boolean>(() => Boolean(savedNav?.showSheetView));

  // Quick 1-line inline title composer (Keep Panel & 3-Day column)

  // Full-Screen Google-Style Distraction-Free Task Editor (Create or Edit)
  const [editorMode, setEditorMode] = useState<'create' | 'edit' | null>(null);
  const [editorTaskId, setEditorTaskId] = useState<string | null>(null);
  const [editorDate, setEditorDate] = useState<string>(TODAY);
  const [editorDone, setEditorDone] = useState<boolean>(false);
  const [editorTag, setEditorTag] = useState<string>('Work');
  const [editorTitle, setEditorTitle] = useState<string>('');
  const [editorChecklist, setEditorChecklist] = useState<ChecklistItem[]>([]);
  const [newCheckItemText, setNewCheckItemText] = useState<string>('');
  const [showCompletedChecklist, setShowCompletedChecklist] = useState<boolean>(false);
  const [showNoteField, setShowNoteField] = useState<boolean>(false);
  const [showLinkField, setShowLinkField] = useState<boolean>(false);
  const [copiedTaskToast, setCopiedTaskToast] = useState<boolean>(false);
  const [confirmBackPrompt, setConfirmBackPrompt] = useState<boolean>(false);
  const [editorNote, setEditorNote] = useState<string>(''); // what happened (shown in Report)
  const [editorPinned, setEditorPinned] = useState<boolean>(false);
  const [editorPhoto, setEditorPhoto] = useState<string | undefined>(undefined);
  const [editorPhotoError, setEditorPhotoError] = useState<string | null>(null);
  const [editorLink, setEditorLink] = useState<string>('');
  const [editorLinkPreview, setEditorLinkPreview] = useState<LinkPreviewData | undefined>(undefined);
  const [editorLinkLoading, setEditorLinkLoading] = useState<boolean>(false);
  const lastFetchedUrlRef = useRef<string>('');
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const [desktopSelectedIds, setDesktopSelectedIds] = useState<string[]>([]);
  const [undoDelete, setUndoDelete] = useState<{
    items: SimpleTaskRow[];
    label: string;
    restoreAll?: SimpleTaskRow[];
  } | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  // Snapshot of the task when the edit screen opened, to spot what changed
  const editorOriginalRef = useRef<{
    title: string;
    note: string;
    checklistJson: string;
    tag: string;
    date: string;
    pinned: boolean;
    done: boolean;
    photo?: string;
    link?: string;
  } | null>(null);
  const [saveToast, setSaveToast] = useState<{
    kind: 'saving' | 'syncing' | 'saved' | 'error';
    text: string;
  } | null>(null);
  const saveToastTimerRef = useRef<number | null>(null);
  const slowSaveTimerRef = useRef<number | null>(null);
  const [autoUnticked, setAutoUnticked] = useState(false); // a done task was edited, so it was un-ticked
  const doneDecidedRef = useRef(false); // user already chose done / not done in the banner
  type EditorPrompt = 'scope' | 'done' | 'delete';
  const [editorPrompt, setEditorPrompt] = useState<EditorPrompt | null>(null);
  const saveChoicesRef = useRef<{ scope?: 'one' | 'all'; keepDone?: boolean }>({});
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
  const desktopTitleRef = useRef<HTMLInputElement | null>(null);
  const mobileTitleRef = useRef<HTMLTextAreaElement | null>(null);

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
  const desktopSelectedIdsRef = useRef<string[]>(desktopSelectedIds);
  desktopSelectedIdsRef.current = desktopSelectedIds;
  const toggleDesktopSelect = (id: string) => {
    setDesktopSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };
  const toggleDesktopSelectRef = useRef(toggleDesktopSelect);
  toggleDesktopSelectRef.current = toggleDesktopSelect;

  useEffect(() => {
    if (desktopSelectedIds.length === 0) return;
    const valid = new Set(tasks.map((t) => t.id));
    const filtered = desktopSelectedIds.filter((id) => valid.has(id));
    if (filtered.length !== desktopSelectedIds.length) {
      setDesktopSelectedIds(filtered);
    }
  }, [tasks, desktopSelectedIds]);

  useEffect(() => {
    if (desktopSelectedIds.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !editorMode) {
        setDesktopSelectedIds([]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [desktopSelectedIds.length, editorMode]);

  const triggerLocalSavedToast = () => {
    if (saveToastTimerRef.current) window.clearTimeout(saveToastTimerRef.current);
    if (slowSaveTimerRef.current) window.clearTimeout(slowSaveTimerRef.current);
    if (sync.mode === 'sheet' || sync.mode === 'firebase') {
      setSaveToast({ kind: 'saving', text: 'Saving…' });
      slowSaveTimerRef.current = window.setTimeout(() => {
        setSaveToast((cur) => (cur && cur.kind === 'saving' ? { kind: 'syncing', text: 'Syncing with Sheet…' } : cur));
      }, 1100);
      return;
    }
    setSaveToast({ kind: 'saving', text: 'Saving…' });
    saveToastTimerRef.current = window.setTimeout(() => {
      setSaveToast({ kind: 'saved', text: 'Saved' });
      saveToastTimerRef.current = window.setTimeout(() => setSaveToast(null), 1800);
    }, 260);
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
      setStorageWarning(null);
    } catch {
      setStorageWarning('Browser storage is full — remove older photos or export CSV to avoid losing changes.');
    }
  }, [tasks]);

  useEffect(() => {
    try {
      localStorage.setItem(
        NAV_STORAGE_KEY,
        JSON.stringify({ viewMode, showSheetView, selectedDate, monthCursor, windowStart })
      );
    } catch {
      /* ignore */
    }
  }, [viewMode, showSheetView, selectedDate, monthCursor, windowStart]);

  useEffect(() => {
    if (!editorMode) {
      setEditorLinkLoading(false);
      return;
    }
    const normalized = normalizeHttpUrl(editorLink);
    if (!normalized) {
      lastFetchedUrlRef.current = '';
      setEditorLinkPreview(undefined);
      setEditorLinkLoading(false);
      return;
    }
    if (normalized === lastFetchedUrlRef.current) return;

    let cancelled = false;
    setEditorLinkLoading(true);
    const timer = window.setTimeout(async () => {
      const preview = await fetchLinkPreview(normalized);
      if (cancelled) return;
      lastFetchedUrlRef.current = normalized;
      setEditorLinkPreview(preview);
      setEditorLinkLoading(false);
    }, 450);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [editorLink, editorMode]);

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
    if (!lightboxPhoto) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPhoto(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxPhoto]);

  useEffect(() => {
    if (!editorMode) return;
    if (editorMode === 'create') {
      const target = window.innerWidth >= 640 ? desktopTitleRef.current : mobileTitleRef.current;
      target?.focus();
    } else if (desktopTitleRef.current) {
      desktopTitleRef.current.scrollLeft = 0;
    }
    if (mobileTitleRef.current) {
      mobileTitleRef.current.style.height = 'auto';
      mobileTitleRef.current.style.height = `${mobileTitleRef.current.scrollHeight}px`;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !lightboxPhoto) setEditorMode(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editorMode, editorTaskId, lightboxPhoto]);

  useEffect(() => {
    if (!editorMode || !mobileTitleRef.current) return;
    mobileTitleRef.current.style.height = 'auto';
    mobileTitleRef.current.style.height = `${mobileTitleRef.current.scrollHeight}px`;
  }, [editorTitle, editorMode]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen]);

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
    setEditorChecklist([]);
    setNewCheckItemText('');
    setShowCompletedChecklist(false);
    setEditorNote('');
    setShowNoteField(false);
    setEditorPinned(false);
    setEditorPhoto(undefined);
    setEditorPhotoError(null);
    setEditorLink('');
    setShowLinkField(false);
    setEditorLinkPreview(undefined);
    setEditorLinkLoading(false);
    setConfirmBackPrompt(false);
    lastFetchedUrlRef.current = '';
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
    const combinedNote = [detail, task.note?.trim()].filter(Boolean).join('\n\n');
    const checklist = task.checklist ? task.checklist.map((i) => ({ ...i })) : [];
    setEditorMode('edit');
    setEditorTaskId(task.id);
    setEditorDate(task.date);
    setEditorDone(task.done);
    setEditorTag(task.tag || '');
    setEditorTitle(title);
    setEditorChecklist(checklist);
    setNewCheckItemText('');
    setShowCompletedChecklist(false);
    setEditorNote(combinedNote);
    setShowNoteField(Boolean(combinedNote));
    setEditorPinned(!!task.pinned);
    setEditorPhoto(task.photo);
    setEditorPhotoError(null);
    setEditorLink(task.link || '');
    setShowLinkField(Boolean(task.link));
    setEditorLinkPreview(task.linkPreview);
    setEditorLinkLoading(false);
    setConfirmBackPrompt(false);
    lastFetchedUrlRef.current = task.link && task.linkPreview ? task.link : '';
    editorOriginalRef.current = {
      title,
      note: combinedNote,
      checklistJson: JSON.stringify(checklist),
      tag: task.tag || '',
      date: task.date,
      pinned: !!task.pinned,
      done: task.done,
      photo: task.photo,
      link: task.link,
    };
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
    const snapshot = tasksRef.current;
    const count = snapshot.filter((t) => !t.done && t.date < TODAY && !isDailyRepeat(t)).length;
    if (count === 0) return;
    setTasks((prev) => {
      let order = prev.filter((t) => t.date === TODAY).length;
      return prev.map((t) => (!t.done && t.date < TODAY && !isDailyRepeat(t) ? { ...t, date: TODAY, order: ++order } : t));
    });
    triggerLocalSavedToast();
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoDelete({
      items: [],
      restoreAll: snapshot,
      label: `Moved ${count} overdue ${count === 1 ? 'task' : 'tasks'} to today`,
    });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoDelete(null);
      undoTimerRef.current = null;
    }, 5500);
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

    const finishDrag = (e: PointerEvent) => {
      const pending = pendingDragRef.current;
      const current = activeDragRef.current;
      const target = dropTargetRef.current;

      if (current) {
        if (target) {
          moveTask(current.task.id, target.date, target.index);
        }
      } else if (pending) {
        if (desktopSelectedIdsRef.current.length > 0 || e.ctrlKey || e.metaKey || e.shiftKey) {
          toggleDesktopSelectRef.current(pending.task.id);
        } else {
          openTaskEditorRef.current(pending.task);
        }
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
    triggerLocalSavedToast();
  };

  const toggleChecklistItem = (taskId: string, itemId: string) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId || !t.checklist) return t;
        return {
          ...t,
          checklist: t.checklist.map((item) =>
            item.id === itemId ? { ...item, done: !item.done } : item
          ),
        };
      })
    );
    triggerLocalSavedToast();
  };

  const deleteTasksWithUndo = (taskIds: string[]) => {
    if (taskIds.length === 0) return;
    const idSet = new Set(taskIds);
    const removed = tasksRef.current.filter((t) => idSet.has(t.id));
    if (removed.length === 0) return;
    setTasks((prev) => prev.filter((t) => !idSet.has(t.id)));
    if (editorTaskId && idSet.has(editorTaskId)) setEditorMode(null);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoDelete({
      items: removed,
      label: removed.length === 1 ? 'Task deleted' : `${removed.length} tasks deleted`,
    });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoDelete(null);
      undoTimerRef.current = null;
    }, 5500);
  };

  const handleUndoDelete = () => {
    if (!undoDelete) return;
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    if (undoDelete.restoreAll) {
      setTasks(undoDelete.restoreAll);
      setUndoDelete(null);
      return;
    }
    const restore = undoDelete.items;
    setTasks((prev) => {
      const existingIds = new Set(prev.map((t) => t.id));
      return [...prev, ...restore.filter((t) => !existingIds.has(t.id))];
    });
    setUndoDelete(null);
  };

  const toggleDoneMany = (taskIds: string[]) => {
    const idSet = new Set(taskIds);
    const anyOpen = tasksRef.current.some((t) => idSet.has(t.id) && !t.done);
    setTasks((prev) => prev.map((t) => (idSet.has(t.id) ? { ...t, done: anyOpen } : t)));
  };

  const togglePinMany = (taskIds: string[]) => {
    const idSet = new Set(taskIds);
    const allPinned = tasksRef.current.filter((t) => idSet.has(t.id)).every((t) => !!t.pinned);
    setTasks((prev) =>
      prev.map((t) => (idSet.has(t.id) ? { ...t, pinned: allPinned ? undefined : true } : t))
    );
  };

  const deleteTask = (taskId: string) => {
    deleteTasksWithUndo([taskId]);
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
    const cleanTag = editorTag.trim();
    const cleanNote = editorNote.trim();
    const cleanLink = normalizeHttpUrl(editorLink) || undefined;
    const cleanPreview = cleanLink ? editorLinkPreview : undefined;
    const choices = saveChoicesRef.current;

    // Questions before saving (each asked once)
    const orig = editorOriginalRef.current;
    const editingRepeat = editorMode === 'edit' && !!tasks.find((t) => t.id === editorTaskId)?.repeatId;
    const sharedChanged = !!orig && (orig.title !== title || orig.tag !== cleanTag);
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
          text: title,
          ...(editorChecklist.length > 0 ? { checklist: i === 0 ? editorChecklist : resetChecklistForRepeat(editorChecklist) } : {}),
          ...(cleanNote ? { note: cleanNote } : {}),
          ...(i === 0 && editorPinned ? { pinned: true } : {}),
          ...(i === 0 && editorPhoto ? { photo: editorPhoto } : {}),
          ...(i === 0 && cleanLink ? { link: cleanLink } : {}),
          ...(i === 0 && cleanPreview ? { linkPreview: cleanPreview } : {}),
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
              text: title,
              checklist: editorChecklist.length > 0 ? editorChecklist : undefined,
              note: cleanNote || undefined,
              pinned: editorPinned || undefined,
              photo: editorPhoto || undefined,
              link: cleanLink,
              linkPreview: cleanPreview,
              order: nextOrder,
            };
          }
          // "All entries": same title and tag on every entry of this repeat (preserve any existing detail)
          if (choices.scope === 'all' && existing.repeatId && t.repeatId === existing.repeatId) {
            const otherDetail = splitTitleAndDetail(t.text).detail;
            return {
              ...t,
              tag: cleanTag || undefined,
              text: otherDetail ? `${title}\n${otherDetail}` : title,
            };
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
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    triggerLocalSavedToast();
    setConfirmBackPrompt(false);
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
    if (t.repeatId) {
      const ids = tasks.filter((x) => x.repeatId === t.repeatId).map((x) => x.id);
      deleteTasksWithUndo(ids);
    } else {
      deleteTasksWithUndo([t.id]);
    }
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      /* ignore */
    }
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

  useEffect(() => {
    if (sync.mode === 'off') return;
    if (sync.status === 'saving') {
      if (saveToastTimerRef.current) window.clearTimeout(saveToastTimerRef.current);
      if (slowSaveTimerRef.current) window.clearTimeout(slowSaveTimerRef.current);
      setSaveToast({ kind: 'saving', text: 'Saving…' });
      slowSaveTimerRef.current = window.setTimeout(() => {
        setSaveToast((cur) => (cur && cur.kind === 'saving' ? { kind: 'syncing', text: 'Syncing with Sheet…' } : cur));
      }, 1100);
    } else if (sync.status === 'synced') {
      if (slowSaveTimerRef.current) window.clearTimeout(slowSaveTimerRef.current);
      setSaveToast((cur) => {
        if (!cur) return cur;
        return { kind: 'saved', text: sync.mode === 'sheet' ? 'Saved to Sheet' : 'Saved' };
      });
      if (saveToastTimerRef.current) window.clearTimeout(saveToastTimerRef.current);
      saveToastTimerRef.current = window.setTimeout(() => setSaveToast(null), 1900);
    } else if (sync.status === 'error') {
      if (slowSaveTimerRef.current) window.clearTimeout(slowSaveTimerRef.current);
      setSaveToast({ kind: 'error', text: 'Saved on device · Retry Sheet' });
    }
  }, [sync.status, sync.mode]);

  const isEditorDirty = useMemo(() => {
    if (!editorMode) return false;
    if (editorMode === 'create') {
      return Boolean(
        editorTitle.trim() ||
          editorChecklist.length > 0 ||
          editorNote.trim() ||
          editorLink.trim() ||
          editorPhoto
      );
    }
    const orig = editorOriginalRef.current;
    if (!orig) return false;
    return (
      editorTitle.trim() !== orig.title ||
      editorNote.trim() !== orig.note ||
      JSON.stringify(editorChecklist) !== orig.checklistJson ||
      editorTag.trim() !== orig.tag ||
      editorDate !== orig.date ||
      editorPinned !== orig.pinned ||
      editorDone !== orig.done ||
      editorPhoto !== orig.photo ||
      (normalizeHttpUrl(editorLink) || undefined) !== orig.link
    );
  }, [
    editorMode,
    editorTitle,
    editorNote,
    editorChecklist,
    editorTag,
    editorDate,
    editorPinned,
    editorDone,
    editorPhoto,
    editorLink,
  ]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (!d || (!d.title && !(d.checklist && d.checklist.length) && !d.note)) return;
      if (d.mode === 'edit' && d.taskId) {
        const match = tasksRef.current.find((t) => t.id === d.taskId);
        if (match) {
          openTaskEditor(match);
          if (typeof d.title === 'string') setEditorTitle(d.title);
          if (typeof d.note === 'string') {
            setEditorNote(d.note);
            if (d.note) setShowNoteField(true);
          }
          if (Array.isArray(d.checklist)) setEditorChecklist(d.checklist);
          if (typeof d.link === 'string') {
            setEditorLink(d.link);
            if (d.link) setShowLinkField(true);
          }
        }
      } else if (d.mode === 'create') {
        openCreateScreen(d.date || TODAY);
        if (typeof d.title === 'string') setEditorTitle(d.title);
        if (typeof d.note === 'string') {
          setEditorNote(d.note);
          if (d.note) setShowNoteField(true);
        }
        if (Array.isArray(d.checklist)) setEditorChecklist(d.checklist);
        if (typeof d.tag === 'string') setEditorTag(d.tag);
      }
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!editorMode) return;
    if (isEditorDirty) {
      try {
        localStorage.setItem(
          DRAFT_STORAGE_KEY,
          JSON.stringify({
            mode: editorMode,
            taskId: editorTaskId,
            date: editorDate,
            title: editorTitle,
            note: editorNote,
            checklist: editorChecklist,
            tag: editorTag,
            link: editorLink,
          })
        );
      } catch {
        /* ignore */
      }
    }

    if (editorMode !== 'edit' || !editorTaskId || !isEditorDirty || repeatWarn || editorPrompt) return;
    const existing = tasksRef.current.find((t) => t.id === editorTaskId);
    if (!existing) return;
    const orig = editorOriginalRef.current;
    const cleanTitle = editorTitle.trim();
    if (!cleanTitle) return;
    if (existing.repeatId && orig && (cleanTitle !== orig.title || editorTag.trim() !== orig.tag)) {
      return;
    }
    if (autoUnticked && saveChoicesRef.current.keepDone === undefined) return;

    const timer = window.setTimeout(() => {
      const cleanNote = editorNote.trim();
      const cleanLink = normalizeHttpUrl(editorLink) || undefined;
      const cleanPreview = cleanLink ? editorLinkPreview : undefined;
      setTasks((prev) =>
        prev.map((t) =>
          t.id === editorTaskId
            ? {
                ...t,
                date: editorDate || TODAY,
                done: editorDone,
                tag: editorTag.trim() || undefined,
                text: cleanTitle,
                checklist: editorChecklist.length > 0 ? editorChecklist : undefined,
                note: cleanNote || undefined,
                pinned: editorPinned || undefined,
                photo: editorPhoto || undefined,
                link: cleanLink,
                linkPreview: cleanPreview,
              }
            : t
        )
      );
      if (editorOriginalRef.current) {
        editorOriginalRef.current = {
          title: cleanTitle,
          note: cleanNote,
          checklistJson: JSON.stringify(editorChecklist),
          tag: editorTag.trim(),
          date: editorDate || TODAY,
          pinned: editorPinned,
          done: editorDone,
          photo: editorPhoto,
          link: cleanLink,
        };
      }
      try {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        /* ignore */
      }
      triggerLocalSavedToast();
    }, 750);
    return () => window.clearTimeout(timer);
  }, [
    editorMode,
    editorTaskId,
    editorDate,
    editorTitle,
    editorNote,
    editorChecklist,
    editorTag,
    editorPinned,
    editorDone,
    editorPhoto,
    editorLink,
    editorLinkPreview,
    isEditorDirty,
    repeatWarn,
    editorPrompt,
    autoUnticked,
  ]);

  const handleShareApp = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}`;
    const shareData = {
      title: 'SheetToTask',
      text: 'Free, simple task planner with 3-day, month & sheet views.',
      url: shareUrl,
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
        return;
      }
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareNotice('Link copied to clipboard');
      window.setTimeout(() => setShareNotice(null), 2600);
    } catch {
      /* ignore */
    }
  };

  // Android Back button closes the active screen/drawer instead of leaving the site
  const pushedHistoryRef = useRef(false);
  const discardAndCloseEditor = () => {
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    setConfirmBackPrompt(false);
    setEditorMode(null);
  };

  const requestCloseEditor = () => {
    if (isEditorDirty) {
      setConfirmBackPrompt(true);
      return;
    }
    discardAndCloseEditor();
  };

  const overlayRef = useRef({ lightboxPhoto, editorMode, mobileSearchOpen, mobileMenuOpen, importOpen, showRepeating, isEditorDirty });
  overlayRef.current = { lightboxPhoto, editorMode, mobileSearchOpen, mobileMenuOpen, importOpen, showRepeating, isEditorDirty };
  const hasAnyOverlay = !!(lightboxPhoto || editorMode || mobileSearchOpen || mobileMenuOpen || importOpen || showRepeating);

  useEffect(() => {
    if (hasAnyOverlay && !pushedHistoryRef.current) {
      try {
        window.history.pushState({ sheetToTaskOverlay: true }, '');
        pushedHistoryRef.current = true;
      } catch {
        /* ignore */
      }
    } else if (!hasAnyOverlay && pushedHistoryRef.current) {
      pushedHistoryRef.current = false;
      try {
        if (window.history.state?.sheetToTaskOverlay) {
          window.history.back();
        }
      } catch {
        /* ignore */
      }
    }
  }, [hasAnyOverlay]);

  useEffect(() => {
    const onPopState = () => {
      if (!pushedHistoryRef.current) return;
      pushedHistoryRef.current = false;
      const cur = overlayRef.current;
      if (cur.lightboxPhoto) setLightboxPhoto(null);
      else if (cur.editorMode) {
        if (cur.isEditorDirty) {
          setConfirmBackPrompt(true);
          try {
            window.history.pushState({ sheetToTaskOverlay: true }, '');
            pushedHistoryRef.current = true;
          } catch {
            /* ignore */
          }
        } else {
          setEditorMode(null);
        }
      }
      else if (cur.mobileSearchOpen) setMobileSearchOpen(false);
      else if (cur.mobileMenuOpen) setMobileMenuOpen(false);
      else if (cur.importOpen) setImportOpen(false);
      else if (cur.showRepeating) setShowRepeating(false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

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
        (r.link || '').toLowerCase().includes(q) ||
        (r.linkPreview?.title || '').toLowerCase().includes(q) ||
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
  const editorUrls = useMemo(() => extractUrls(editorNote), [editorNote]);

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

  const renderTagBadge = (tag?: string, query?: string) => {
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
        {query ? highlightMatch(clean, query) : clean}
      </span>
    );
  };

  const activeMobileView: MobileViewChoice = showSheetView
    ? 'sheet'
    : viewMode === 'report'
    ? 'report'
    : viewMode === 'month' || viewMode === 'split'
    ? 'month'
    : 'day';

  const handleMobileSelectView = (choice: MobileViewChoice) => {
    if (choice === 'sheet') {
      setShowSheetView(true);
      return;
    }
    setShowSheetView(false);
    if (choice === 'day') {
      setViewMode('3day');
    } else if (choice === 'month') {
      setMonthCursor(selectedDate.slice(0, 7));
      setMobileMonthCollapsed(false);
      setViewMode('month');
    } else if (choice === 'report') {
      setMonthCursor(selectedDate.slice(0, 7));
      setViewMode('report');
    }
  };

  return (
    <div
      className={`min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-[var(--bg)] text-[var(--fg)] ${
        boardTheme === 'darker' ? 'taskboard-darker' : ''
      } ${isDraggingAny ? 'select-none' : ''}`}
    >
      {/* Heavy Accessible Dim + Frosted Blur Backdrop while dragging */}
      <div
        aria-hidden="true"
        className={`fixed inset-0 z-30 pointer-events-none transition-all duration-500 ease-in-out ${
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
            ...(getTagCardStyle(activeDrag.task.tag, activeDrag.task.done, activeDrag.task.pinned) || {}),
            borderColor: `var(${draggedColorVar})`,
            boxShadow: `0 24px 48px -12px rgba(0,0,0,0.55), 0 0 0 4px color-mix(in srgb, var(${draggedColorVar}) 28%, transparent)`,
          }}
          className="fixed left-0 top-0 z-50 pointer-events-none rounded-xl border-2 bg-[var(--panel)] text-[var(--fg)] p-3"
        >
          <div className="flex items-start gap-2.5">
            <RoundCheckButton
              checked={activeDrag.task.done}
              onToggle={() => {}}
              label={activeDrag.task.done ? 'Completed' : 'Open'}
              colorVar={draggedColorVar}
              compact
            />
            <div className="min-w-0 flex-1">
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
              {(activeDrag.task.tag || activeDrag.task.pinned || activeDrag.task.repeatId) && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {activeDrag.task.pinned && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--c1)]/15 text-[var(--c1)] leading-none">
                      <Pin className="w-2.5 h-2.5" />
                      Pinned
                    </span>
                  )}
                  {renderTagBadge(activeDrag.task.tag)}
                  {renderRepeatBadge(activeDrag.task)}
                </div>
              )}
            </div>
            <GripVertical className="w-4 h-4 mt-0.5 shrink-0" style={{ color: `var(${draggedColorVar})` }} />
          </div>
        </div>
      )}

      {/* ======================== TOP BAR: MOBILE GOOGLE-STYLE (<768px) + DESKTOP/TABLET (md+) ======================== */}
      <header className="sticky top-0 z-20 border-b border-[var(--line)] bg-[var(--bg)]">
        {/* Phone Top Bar (<768px, portrait & landscape): ☰ · Dec 2026 ▾ · 🔍 · [12] */}
        <div className="flex md:hidden w-full max-w-full px-2 h-12 items-center justify-between gap-1 overflow-hidden">
          <div className="flex items-center gap-0.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[var(--fg)] hover:bg-[var(--panel)] cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            {activeMobileView === 'month' ? (
              <button
                type="button"
                onClick={() => setMobileMonthCollapsed((c) => !c)}
                aria-expanded={!mobileMonthCollapsed}
                className="min-h-[44px] inline-flex items-center gap-1 px-1.5 text-lg font-medium text-[var(--fg)] truncate cursor-pointer"
              >
                <span className="truncate">{formatMobileTopMonth(monthCursor)}</span>
                {mobileMonthCollapsed ? (
                  <ChevronDown className="w-4 h-4 text-[var(--mut)] shrink-0" />
                ) : (
                  <ChevronUp className="w-4 h-4 text-[var(--mut)] shrink-0" />
                )}
              </button>
            ) : activeMobileView === 'report' ? (
              <div className="flex items-center gap-0.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMonthCursor((m) => shiftMonth(m, -1))}
                  aria-label="Previous month"
                  className="min-w-[36px] min-h-[44px] flex items-center justify-center rounded-full text-[var(--mut)] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-base font-medium text-[var(--fg)] truncate tabular-nums">
                  {formatMobileTopMonth(monthCursor)}
                </span>
                <button
                  type="button"
                  onClick={() => setMonthCursor((m) => shiftMonth(m, 1))}
                  aria-label="Next month"
                  className="min-w-[36px] min-h-[44px] flex items-center justify-center rounded-full text-[var(--mut)] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            ) : activeMobileView === 'sheet' ? (
              <span className="px-1.5 text-lg font-medium text-[var(--fg)] truncate">Sheet</span>
            ) : (
              <button
                type="button"
                onClick={() => handleMobileSelectView('month')}
                className="min-h-[44px] inline-flex items-center gap-1 px-1.5 text-lg font-medium text-[var(--fg)] truncate cursor-pointer"
              >
                <span className="truncate">
                  {formatMobileTopMonth(selectedDate.slice(0, 7))}
                </span>
                <ChevronDown className="w-4 h-4 text-[var(--mut)] shrink-0" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setMobileSearchOpen(true)}
              aria-label="Search tasks"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[var(--fg)] hover:bg-[var(--panel)] cursor-pointer transition-colors duration-500 ease-in-out"
            >
              <Search className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={cycleTheme}
              aria-label={boardTheme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              title={boardTheme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-full border border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] cursor-pointer whitespace-nowrap shrink-0 transition-colors duration-500 ease-in-out"
            >
              {boardTheme === 'light' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{boardTheme === 'light' ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </div>

        {/* Desktop & Tablet Top Bar (md+) */}
        <div className="hidden md:flex w-full px-3 lg:px-5 h-14 items-center justify-between gap-2 lg:gap-4">
          {/* Left cluster: Back + Today + < > + Date Title */}
          <div className="flex items-center gap-1.5 lg:gap-2.5 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => {
                jumpToDate(TODAY, '3day');
                setSearchQuery('');
                setShowRepeating(false);
              }}
              title="Home: today in the 3-day view"
              className="hidden xl:inline text-base font-semibold tracking-tight text-[var(--fg)] pr-1 shrink-0 cursor-pointer hover:opacity-80"
            >
              SheetToTask
            </button>

            <button
              type="button"
              onClick={() => jumpToDate(TODAY, '3day')}
              className="inline-flex px-2.5 lg:px-3.5 py-1.5 text-xs font-medium rounded-full border border-[var(--line)] bg-[var(--panel)] hover:border-[var(--fg)]/40 cursor-pointer shrink-0"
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

            <h1 className="text-sm lg:text-lg font-medium text-[var(--fg)] truncate tabular-nums">
              {viewMode === '3day' ? formatThreeDayRange(threeDays) : formatMonthTitle(monthCursor)}
            </h1>
          </div>

          {/* Center Zone (Desktop lg+): Spacious, Always-Visible Highlighted Search Bar */}
          <div className="hidden lg:flex flex-1 max-w-xl mx-2">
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

          {/* Right cluster: Tablet Search + 3-Day/Split/Month/Report + Sheet + Theme */}
          <div className="flex items-center gap-1.5 lg:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setMobileSearchOpen((v) => !v)}
              aria-label="Toggle search"
              title="Search tasks, links & tags"
              className={`lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-xs cursor-pointer ${
                mobileSearchOpen || searchQuery.trim()
                  ? 'border-[var(--pri-bg)] bg-[var(--pri-bg)] text-[var(--pri-fg)] font-semibold'
                  : 'border-[var(--c1)]/50 bg-[var(--panel)] text-[var(--fg)]'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Search</span>
            </button>

            {/* 3-Way Layout Switcher (3-Day default · Split · Month · | · Report) */}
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
                className={`inline-flex items-center gap-1.5 px-2.5 lg:px-3.5 py-1.5 text-xs rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  !showSheetView && viewMode === '3day'
                    ? 'bg-[var(--pri-bg)] text-[var(--pri-fg)] font-semibold shadow-sm'
                    : 'text-[var(--mut)] hover:text-[var(--fg)]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                <span>3-Day</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={!showSheetView && viewMode === 'split'}
                onClick={() => {
                  setShowSheetView(false);
                  setViewMode('split');
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 lg:px-3.5 py-1.5 text-xs rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  !showSheetView && viewMode === 'split'
                    ? 'bg-[var(--pri-bg)] text-[var(--pri-fg)] font-semibold shadow-sm'
                    : 'text-[var(--mut)] hover:text-[var(--fg)]'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5 shrink-0" />
                <span>Split</span>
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
                className={`inline-flex items-center gap-1.5 px-2.5 lg:px-3.5 py-1.5 text-xs rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  !showSheetView && viewMode === 'month'
                    ? 'bg-[var(--pri-bg)] text-[var(--pri-fg)] font-semibold shadow-sm'
                    : 'text-[var(--mut)] hover:text-[var(--fg)]'
                }`}
              >
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span>Month</span>
              </button>
              <span aria-hidden="true" className="w-px h-5 bg-[var(--line)] mx-0.5 self-center" />
              <button
                type="button"
                role="tab"
                aria-selected={!showSheetView && viewMode === 'report'}
                onClick={() => {
                  setShowSheetView(false);
                  setMonthCursor(selectedDate.slice(0, 7));
                  setViewMode('report');
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 lg:px-3.5 py-1.5 text-xs rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  !showSheetView && viewMode === 'report'
                    ? 'bg-[var(--pri-bg)] text-[var(--pri-fg)] font-semibold shadow-sm'
                    : 'text-[var(--mut)] hover:text-[var(--fg)]'
                }`}
              >
                <PieChart className="w-3.5 h-3.5 shrink-0" />
                <span>Report</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowSheetView((v) => !v)}
              title="Toggle 4-Column Sheet"
              className={`inline-flex items-center gap-1.5 px-2.5 lg:px-3.5 py-1.5 text-xs rounded-full border transition-colors cursor-pointer whitespace-nowrap ${
                showSheetView
                  ? 'border-[var(--pri-bg)] bg-[var(--pri-bg)] text-[var(--pri-fg)] font-semibold shadow-sm'
                  : 'border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] hover:border-[var(--fg)]/40'
              }`}
            >
              <Table className="w-3.5 h-3.5 shrink-0" />
              <span>Sheet</span>
            </button>

            <SyncButton sync={sync} />

            <button
              type="button"
              onClick={cycleTheme}
              title={boardTheme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="inline-flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 text-xs rounded-full border border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] hover:border-[var(--fg)]/40 cursor-pointer whitespace-nowrap"
            >
              {boardTheme === 'light' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{boardTheme === 'light' ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </div>

        {/* Tablet (md to lg) Expandable Highlighted Search Row */}
        {mobileSearchOpen && (
          <div className="hidden md:block lg:hidden px-4 pb-2.5">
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
      <div className="w-full max-w-full px-3 md:px-5 pt-4 md:pt-3.5 pb-4 flex-1 flex flex-col min-h-0 min-w-0">
        <main className="flex-1 w-full max-w-full min-w-0 min-h-0 flex flex-col gap-3">
          {/* Action Strip Below Date (desktop/tablet; phone puts Tags & Repeating inside ☰ drawer so nothing collides) */}
          <div className="hidden md:flex flex-wrap items-center justify-between gap-2.5 lg:gap-3">
            <div className="flex flex-wrap items-center gap-3 lg:gap-4 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => openCreateScreen()}
                style={{ backgroundColor: 'color-mix(in srgb, var(--c1) 10%, var(--panel))' }}
                title="Create task (N)"
                className="hidden md:inline-flex items-center gap-2.5 pl-4 pr-6 lg:pl-5 lg:pr-7 py-3 lg:py-3.5 rounded-2xl border border-[var(--c1)]/30 text-[var(--fg)] shadow-md shadow-black/15 hover:shadow-lg hover:border-[var(--c1)]/60 hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer font-semibold text-sm lg:text-base shrink-0"
              >
                <Plus className="w-5 h-5 lg:w-6 lg:h-6 text-[var(--c1)]" strokeWidth={2.5} />
                <span>Create</span>
              </button>

              {/* Horizontal Tag Checkboxes */}
              <div className="flex items-center gap-2 sm:gap-3 overflow-x-auto no-scrollbar max-w-full py-1">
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
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:px-2 sm:py-1 text-xs rounded-full cursor-pointer whitespace-nowrap shrink-0 hover:bg-[var(--panel)]"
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
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 text-xs rounded-full border cursor-pointer whitespace-nowrap shrink-0 ${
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

            {/* Right: Sort Menu + CSV + Import (desktop/tablet; inside ☰ menu on phone) */}
            <div className="hidden md:flex items-center gap-2 shrink-0 ml-auto">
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
                <span>Export</span>
              </button>

              <button
                type="button"
                onClick={() => setImportOpen(true)}
                title="Import tasks from .csv or calendar (.ics)"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] hover:border-[var(--fg)]/40 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import</span>
              </button>
            </div>
          </div>
          {/* Global Search Results Banner (desktop/tablet; phone uses MobileSearchOverlay) */}
          {!showSheetView && searchQuery.trim() && (
            <section className="hidden md:grid rounded-xl border border-[var(--c1)]/50 bg-[var(--panel)] p-3.5 gap-2">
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
                          <RoundCheckButton
                            checked={r.done}
                            onToggle={() => toggleDone(r.id)}
                            label={`Mark "${title}" as ${r.done ? 'not done' : 'done'}`}
                            colorVar={r.tag ? getTagColorVar(r.tag) : undefined}
                            compact
                          />
                          <button
                            type="button"
                            onClick={() => openTaskEditor(r)}
                            className="text-left min-w-0 flex-1 cursor-pointer"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              {renderTagBadge(r.tag, searchQuery.trim())}
                              <span
                                className={`text-sm font-medium break-words ${
                                  r.done ? 'line-through text-[var(--mut)]' : ''
                                }`}
                              >
                                {highlightMatch(title, searchQuery.trim())}
                              </span>
                            </div>
                            {detail && (
                              <div className="text-xs text-[var(--mut)] truncate mt-0.5">
                                {highlightMatch(detail.replace(/\n/g, ' · '), searchQuery.trim())}
                              </div>
                            )}
                            {r.note && (
                              <div className="text-xs text-[var(--fg)]/80 truncate mt-0.5">
                                📝 {highlightMatch(r.note, searchQuery.trim())}
                              </div>
                            )}
                            <TaskAttachmentView
                              photo={r.photo}
                              link={r.link}
                              linkPreview={r.linkPreview}
                              done={r.done}
                              compact
                              onZoomPhoto={setLightboxPhoto}
                            />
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
                    <div className="inline-flex items-center gap-1.5 text-xs">
                      <RoundCheckButton
                        checked={row.done}
                        onToggle={() => toggleDone(row.id)}
                        label={`Mark "${title}" as ${row.done ? 'not done' : 'done'}`}
                        colorVar={row.tag ? getTagColorVar(row.tag) : undefined}
                        compact
                      />
                      <button
                        type="button"
                        onClick={() => toggleDone(row.id)}
                        className={`cursor-pointer ${row.done ? 'text-[var(--ok)] font-medium' : 'text-[var(--fg)]'}`}
                      >
                        {row.done ? 'Done' : 'Open'}
                      </button>
                    </div>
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
              <>
                <MobileSheetList
                  rows={sheetRows}
                  totalCount={sheetRowsAll.length}
                  repeatRows={sheetRepeatRows}
                  availableTags={availableTags}
                  sheetSort={sheetSort}
                  onChangeSort={setSheetSort}
                  onShowMore={() => setSheetLimit((n) => n + SHEET_PAGE)}
                  onToggleDone={toggleDone}
                  onUpdateTag={updateTaskTag}
                  onOpenTask={openTaskEditor}
                  onZoomPhoto={setLightboxPhoto}
                />
                <section className="hidden md:flex flex-1 min-h-0 flex-col rounded-2xl border border-[var(--line)] bg-[var(--panel)] overflow-hidden">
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
              </>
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

          {/* Phone compact chips for Overdue, Active Tag Filter & Sample notices (<768px) */}
          {(anyTagHidden || sampleCount > 0 || sampleJustCleared || (!showSheetView && viewMode !== 'report' && overdueTasks.length > 0)) && (
            <div className="flex md:hidden flex-col gap-2 w-full min-w-0 max-w-full">
              <div className="flex flex-wrap items-center gap-2">
                {anyTagHidden && (
                  <button
                    type="button"
                    onClick={showAllTags}
                    className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-full border border-[var(--c1)]/45 bg-[var(--c1)]/12 text-[var(--fg)] cursor-pointer"
                  >
                    <span>
                      Tag: {usedTags.find((t) => !hiddenTags[t.toLowerCase()]) || 'Filtered'}
                    </span>
                    <X className="w-3.5 h-3.5 text-[var(--mut)]" />
                  </button>
                )}
                {!showSheetView && viewMode !== 'report' && overdueTasks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setMobileOverdueOpen((v) => !v)}
                    className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full border border-[var(--bad)]/35 bg-[var(--bad)]/10 text-[var(--bad)] cursor-pointer"
                  >
                    <span>Overdue {overdueTasks.length}</span>
                    <ChevronRight className={`w-3.5 h-3.5 transition-transform ${mobileOverdueOpen ? 'rotate-90' : ''}`} />
                  </button>
                )}
                {sampleCount > 0 && (
                  <button
                    type="button"
                    onClick={clearSampleTasks}
                    className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 text-xs rounded-full border border-[var(--line)] bg-[var(--panel)] text-[var(--mut)] cursor-pointer"
                  >
                    <span>Sample tasks · Clear</span>
                  </button>
                )}
                {sampleCount === 0 && sampleJustCleared && (
                  <span className="min-h-[34px] inline-flex items-center gap-2 px-3 py-1 text-xs rounded-full border border-[var(--line)] bg-[var(--panel)] text-[var(--mut)]">
                    <span>Sample cleared</span>
                    <button type="button" onClick={showSampleTasks} className="font-semibold text-[var(--c1)] cursor-pointer">
                      Undo
                    </button>
                    <button type="button" onClick={() => setSampleJustCleared(false)} aria-label="Close" className="text-[var(--mut)] cursor-pointer">
                      ✕
                    </button>
                  </span>
                )}
              </div>

              {mobileOverdueOpen && overdueTasks.length > 0 && !showSheetView && viewMode !== 'report' && (
                <div className="w-full min-w-0 max-w-full overflow-hidden rounded-xl border border-[var(--bad)]/30 bg-[var(--bad)]/10 p-3 grid gap-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--bad)]">
                      {overdueTasks.length} overdue {overdueTasks.length === 1 ? 'task' : 'tasks'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        moveOverdueToToday();
                        setMobileOverdueOpen(false);
                      }}
                      className="min-h-[36px] px-3 py-1 font-semibold rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] cursor-pointer"
                    >
                      Move to today
                    </button>
                  </div>
                  <div className="grid gap-1 min-w-0">
                    {overdueTasks.slice(0, 5).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => openTaskEditor(t)}
                        className="text-left text-[var(--fg)] truncate py-1 cursor-pointer min-w-0"
                      >
                        · {splitTitleAndDetail(t.text).title} ({formatDayHeader(t.date).dayNum} {formatDayHeader(t.date).monthShort})
                      </button>
                    ))}
                    {overdueTasks.length > 5 && (
                      <span className="text-[var(--mut)]">+{overdueTasks.length - 5} more</span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Sample notice: shows until the sample tasks are cleared (desktop/tablet) */}
          {sampleCount > 0 && (
            <div className="hidden md:flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-2.5 text-sm">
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
            <div className="hidden md:flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-2.5 text-sm">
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

          {/* Overdue strip: only shows when something was left unticked (desktop/tablet) */}
          {!showSheetView && viewMode !== 'report' && overdueTasks.length > 0 && (
            <div className="hidden md:flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--bad)]/30 bg-[var(--bad)]/10 px-4 py-2.5 text-sm">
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

          {/* Laptop/Tablet Gmail-Style Multi-Select Bar */}
          {desktopSelectedIds.length > 0 && (() => {
            const selSet = new Set(desktopSelectedIds);
            const selTasks = tasks.filter((t) => selSet.has(t.id));
            const anySelOpen = selTasks.some((t) => !t.done);
            const allSelPinned = selTasks.length > 0 && selTasks.every((t) => !!t.pinned);
            return (
              <div className="hidden md:flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--pri-bg)]/50 bg-[var(--panel)] px-4 py-2.5 shadow-sm">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDesktopSelectedIds([])}
                    aria-label="Cancel selection"
                    className="p-1.5 rounded-full text-[var(--mut)] hover:text-[var(--fg)] hover:bg-[var(--bg)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <span className="text-sm font-semibold tabular-nums">
                    {desktopSelectedIds.length} selected
                  </span>
                  <span className="text-xs text-[var(--mut)]">
                    · Click cards to toggle (Esc to cancel)
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      toggleDoneMany(desktopSelectedIds);
                      setDesktopSelectedIds([]);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full bg-[var(--ok)]/15 text-[var(--ok)] hover:bg-[var(--ok)]/25 cursor-pointer"
                  >
                    {anySelOpen ? <Check className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
                    <span>{anySelOpen ? 'Done' : 'Reopen'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      togglePinMany(desktopSelectedIds);
                      setDesktopSelectedIds([]);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full bg-[var(--c1)]/15 text-[var(--c1)] hover:bg-[var(--c1)]/25 cursor-pointer"
                  >
                    <Pin className="w-3.5 h-3.5" />
                    <span>{allSelPinned ? 'Unpin' : 'Pin'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      deleteTasksWithUndo(desktopSelectedIds);
                      setDesktopSelectedIds([]);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full bg-[var(--bad)]/15 text-[var(--bad)] hover:bg-[var(--bad)]/25 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            );
          })()}

          {!showSheetView && viewMode === 'report' && (
            <TaskReport tasks={tasks} month={monthCursor} today={TODAY} colorFor={getTagColorVar} onShowTask={showTaskOnBoard} />
          )}

          {/* ======================== VIEW 1: SPLIT WORKSPACE (DESKTOP/TABLET ONLY; PHONE USES MONTH) ======================== */}
          {!showSheetView && viewMode === 'split' && (
            <>
              <MobileMonthView
                monthCursor={monthCursor}
                onChangeMonth={setMonthCursor}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                collapsed={mobileMonthCollapsed}
                onSetCollapsed={setMobileMonthCollapsed}
                tasks={tasks}
                sortMode={sortMode}
                isTagVisible={isTagVisible}
                onToggleDone={toggleDone}
                onToggleChecklistItem={toggleChecklistItem}
                onOpenTask={openTaskEditor}
                onCreateTask={openCreateScreen}
                onOpenDayView={(d) => {
                  setSelectedDate(d);
                  setWindowStart(addDays(d, -1));
                  setViewMode('3day');
                }}
                onZoomPhoto={setLightboxPhoto}
                renderTagBadge={renderTagBadge}
              />
              <div
                className={`hidden md:flex flex-col xl:grid xl:grid-cols-[minmax(320px,390px)_1fr] gap-3.5 items-stretch flex-1 min-h-0 transition-all duration-500 ease-in-out ${
                  isDraggingAny ? 'relative z-40' : ''
                }`}
              >
              {/* Google Keep-Style Neutral Task List Panel */}
              <section
                ref={(el) => {
                  keepPanelRef.current = el;
                }}
                className={`order-2 xl:order-1 w-full xl:h-full rounded-2xl border p-3.5 sm:p-4 flex flex-col gap-3 transition-all duration-500 ease-in-out ${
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
                          title="Click to open full editor, drag onto any calendar date, or Ctrl/Shift+Click to multi-select"
                          style={
                            !isDraggingAny && !justDropped && !desktopSelectedIds.includes(task.id)
                              ? getTagCardStyle(task.tag, task.done, task.pinned)
                              : undefined
                          }
                          className={`group rounded-xl border p-2.5 transition-all duration-500 ease-in-out cursor-pointer sm:cursor-grab sm:active:cursor-grabbing ${
                            isDraggingAny
                              ? 'border-[var(--line)]/50 bg-neutral-400/25 dark:bg-black/45 opacity-45 grayscale'
                              : desktopSelectedIds.includes(task.id)
                              ? 'border-[var(--pri-bg)] bg-[var(--pri-bg)]/12 ring-1 ring-[var(--pri-bg)]/45'
                              : justDropped
                              ? 'animate-task-land border-[var(--c1)] bg-[var(--bg)]'
                              : 'border-[var(--line)] bg-[var(--bg)]/60 hover:border-[var(--fg)]/35'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <RoundCheckButton
                              checked={
                                desktopSelectedIds.length > 0
                                  ? desktopSelectedIds.includes(task.id)
                                  : task.done
                              }
                              onToggle={() =>
                                desktopSelectedIds.length > 0
                                  ? toggleDesktopSelect(task.id)
                                  : toggleDone(task.id)
                              }
                              label={
                                desktopSelectedIds.length > 0
                                  ? `Select "${title}"`
                                  : `Mark "${title}" as done`
                              }
                              variant={desktopSelectedIds.length > 0 ? 'select' : 'done'}
                              colorVar={task.tag ? getTagColorVar(task.tag) : undefined}
                              compact
                            />

                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-medium leading-snug text-[var(--fg)] break-words">
                                {title}
                              </div>
                              {renderDetailWithLinks(detail)}
                              <ChecklistCardBlock
                                items={task.checklist}
                                taskDone={task.done}
                                onToggleItem={(itemId) => toggleChecklistItem(task.id, itemId)}
                              />
                              <TaskAttachmentView
                                photo={task.photo}
                                link={task.link}
                                linkPreview={task.linkPreview}
                                done={task.done}
                                onZoomPhoto={setLightboxPhoto}
                              />
                              {(task.tag || task.repeatId || keepShowAllDates || task.pinned) && (
                                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                  {task.pinned && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--c1)]/15 text-[var(--c1)] leading-none">
                                      <Pin className="w-2.5 h-2.5" />
                                      Pinned
                                    </span>
                                  )}
                                  {renderTagBadge(task.tag)}
                                  {renderRepeatBadge(task)}
                                  {keepShowAllDates && (
                                    <span className="text-[11px] text-[var(--mut)] tabular-nums">
                                      {meta.dayNum} {meta.monthShort}
                                    </span>
                                  )}
                                </div>
                              )}

                              {!isDraggingAny && (
                                <div className="sm:grid sm:grid-rows-[0fr] sm:opacity-0 sm:group-hover:grid-rows-[1fr] sm:group-hover:opacity-100 sm:group-focus-within:grid-rows-[1fr] sm:group-focus-within:opacity-100 transition-[grid-template-rows,opacity] duration-500 ease-in-out sm:group-hover:delay-150">
                                  <div className="overflow-hidden min-h-0">
                                    <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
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
                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            togglePinMany([task.id]);
                                          }}
                                          title={task.pinned ? 'Unpin' : 'Pin to top'}
                                          aria-label={task.pinned ? 'Unpin task' : 'Pin task to top'}
                                          className={`p-1 rounded cursor-pointer ${
                                            task.pinned
                                              ? 'text-[var(--c1)] bg-[var(--c1)]/15'
                                              : 'text-[var(--mut)] hover:text-[var(--c1)]'
                                          }`}
                                        >
                                          <Pin className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            toggleDesktopSelect(task.id);
                                          }}
                                          title="Select multiple tasks"
                                          aria-label="Select task"
                                          className="p-1 rounded text-[var(--mut)] hover:text-[var(--pri-bg)] cursor-pointer"
                                        >
                                          <ListChecks className="w-3.5 h-3.5" />
                                        </button>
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
                                    </div>
                                  </div>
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
                          const isSel = desktopSelectedIds.includes(task.id);
                          return (
                            <div
                              key={task.id}
                              onClick={(e) =>
                                desktopSelectedIds.length > 0 || e.ctrlKey || e.metaKey || e.shiftKey
                                  ? toggleDesktopSelect(task.id)
                                  : openTaskEditor(task)
                              }
                              className={`flex items-start gap-2 rounded-lg border p-2 cursor-pointer transition-colors ${
                                isSel
                                  ? 'border-[var(--pri-bg)] bg-[var(--pri-bg)]/12 opacity-100'
                                  : 'border-[var(--line)]/70 bg-[var(--bg)]/35 opacity-75 hover:opacity-100'
                              }`}
                            >
                              <RoundCheckButton
                                checked={desktopSelectedIds.length > 0 ? isSel : task.done}
                                onToggle={() =>
                                  desktopSelectedIds.length > 0
                                    ? toggleDesktopSelect(task.id)
                                    : toggleDone(task.id)
                                }
                                label={
                                  desktopSelectedIds.length > 0
                                    ? `Select "${title}"`
                                    : `Mark "${title}" as not done`
                                }
                                variant={desktopSelectedIds.length > 0 ? 'select' : 'done'}
                                colorVar={task.tag ? getTagColorVar(task.tag) : undefined}
                                compact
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
                        className={`group/cell min-h-[64px] sm:min-h-[118px] p-1 sm:p-2 flex flex-col border-r [&:nth-child(7n)]:border-r-0 border-b [&:nth-last-child(-n+7)]:border-b-0 border-[var(--line)] cursor-pointer transition-all duration-500 ease-in-out overflow-hidden ${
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
            </>
          )}

          {/* ======================== VIEW 2: PHONE SINGLE DAY (<768px) + 3-DAY COLUMN BOARD (md+) ======================== */}
          {!showSheetView && viewMode === '3day' && (
            <>
              <MobileDayView
                date={selectedDate}
                onChangeDate={(nextDate) => {
                  setSelectedDate(nextDate);
                  setWindowStart(addDays(nextDate, -1));
                }}
                tasks={tasks}
                sortMode={sortMode}
                isTagVisible={isTagVisible}
                justDroppedId={justDroppedId}
                onToggleDone={toggleDone}
                onToggleChecklistItem={toggleChecklistItem}
                onToggleDoneMany={toggleDoneMany}
                onTogglePinMany={togglePinMany}
                onDeleteMany={deleteTasksWithUndo}
                onOpenTask={openTaskEditor}
                onCreateTask={openCreateScreen}
                onReorderTask={(taskId, targetDate, targetIdx) => moveTask(taskId, targetDate, targetIdx)}
                onZoomPhoto={setLightboxPhoto}
                renderTagBadge={renderTagBadge}
              />
              <div className="hidden md:flex flex-1 flex-col gap-2.5 min-h-0 overflow-x-hidden">
              <div className="flex-1 flex items-stretch gap-2 min-h-0">
                <button
                  type="button"
                  onClick={() => stepThreeDays(-1)}
                  aria-label="Previous day"
                  title={`Previous day · ${formatDayHeader(addDays(windowStart, -1)).dayNum} ${formatDayHeader(addDays(windowStart, -1)).monthShort} (←)`}
                  className="hidden lg:flex w-8 shrink-0 items-center justify-center rounded-2xl border border-[var(--line)] bg-[var(--panel)]/65 text-[var(--mut)] hover:text-[var(--pri-bg)] hover:border-[var(--pri-bg)] hover:bg-[var(--panel)] transition-colors cursor-pointer"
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
                // Pinned first, then one-time tasks, then repeating ones (shown under a "Repeating" line)
                const activeTasks = [
                  ...dayTasks.filter((t) => !t.done && t.pinned),
                  ...dayTasks.filter((t) => !t.done && !t.pinned && !t.repeatId),
                  ...dayTasks.filter((t) => !t.done && !t.pinned && t.repeatId),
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
                    className={`rounded-2xl border p-4 flex flex-col gap-3 min-h-[380px] sm:min-h-[440px] md:h-full transition-all duration-500 ease-in-out ${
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
                        const firstRepeating =
                          !!task.repeatId &&
                          !task.pinned &&
                          (idx === 0 || !visibleActiveTasks[idx - 1].repeatId || !!visibleActiveTasks[idx - 1].pinned);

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
                              style={
                                !isDraggingAny && !justDropped && !desktopSelectedIds.includes(task.id)
                                  ? getTagCardStyle(task.tag, task.done, task.pinned)
                                  : undefined
                              }
                              className={`group rounded-xl border p-2.5 transition-all duration-500 ease-in-out cursor-pointer sm:cursor-grab sm:active:cursor-grabbing ${
                                isDraggingAny
                                  ? 'border-[var(--line)]/50 bg-neutral-400/25 dark:bg-black/45 opacity-45 grayscale'
                                  : desktopSelectedIds.includes(task.id)
                                  ? 'border-[var(--pri-bg)] bg-[var(--pri-bg)]/12 ring-1 ring-[var(--pri-bg)]/45'
                                  : justDropped
                                  ? 'animate-task-land border-[var(--c1)] bg-[var(--bg)]'
                                  : 'border-[var(--line)] bg-[var(--bg)]/60 hover:border-[var(--fg)]/35'
                              }`}
                            >
                              <div className="flex items-start gap-2.5">
                                <RoundCheckButton
                                  checked={
                                    desktopSelectedIds.length > 0
                                      ? desktopSelectedIds.includes(task.id)
                                      : task.done
                                  }
                                  onToggle={() =>
                                    desktopSelectedIds.length > 0
                                      ? toggleDesktopSelect(task.id)
                                      : toggleDone(task.id)
                                  }
                                  label={
                                    desktopSelectedIds.length > 0
                                      ? `Select "${title}"`
                                      : `Mark "${title}" as done`
                                  }
                                  variant={desktopSelectedIds.length > 0 ? 'select' : 'done'}
                                  colorVar={task.tag ? getTagColorVar(task.tag) : undefined}
                                  compact
                                />

                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-medium leading-snug text-[var(--fg)] break-words">
                                    {title}
                                  </div>
                                  {renderDetailWithLinks(detail)}
                                  <ChecklistCardBlock
                                    items={task.checklist}
                                    taskDone={task.done}
                                    onToggleItem={(itemId) => toggleChecklistItem(task.id, itemId)}
                                  />
                                  {task.note && (
                                    <div className="mt-1 text-xs leading-snug text-[var(--fg)]/80 whitespace-pre-wrap break-words">
                                      📝 {renderTextWithLinks(task.note)}
                                    </div>
                                  )}
                                  <TaskAttachmentView
                                    photo={task.photo}
                                    link={task.link}
                                    linkPreview={task.linkPreview}
                                    done={task.done}
                                    onZoomPhoto={setLightboxPhoto}
                                  />
                                  {(task.tag || task.repeatId || task.pinned) && (
                                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                      {task.pinned && (
                                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--c1)]/15 text-[var(--c1)] leading-none">
                                          <Pin className="w-2.5 h-2.5" />
                                          Pinned
                                        </span>
                                      )}
                                      {renderTagBadge(task.tag)}
                                      {renderRepeatBadge(task)}
                                    </div>
                                  )}

                                  {!isDraggingAny && (
                                    <div className="sm:grid sm:grid-rows-[0fr] sm:opacity-0 sm:group-hover:grid-rows-[1fr] sm:group-hover:opacity-100 sm:group-focus-within:grid-rows-[1fr] sm:group-focus-within:opacity-100 transition-[grid-template-rows,opacity] duration-500 ease-in-out sm:group-hover:delay-150">
                                      <div className="overflow-hidden min-h-0">
                                        <div className="pt-2 flex flex-wrap items-center justify-between gap-1.5">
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
                                          <div className="flex items-center gap-1">
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                togglePinMany([task.id]);
                                              }}
                                              title={task.pinned ? 'Unpin' : 'Pin to top'}
                                              aria-label={task.pinned ? 'Unpin task' : 'Pin task to top'}
                                              className={`p-1 rounded cursor-pointer ${
                                                task.pinned
                                                  ? 'text-[var(--c1)] bg-[var(--c1)]/15'
                                                  : 'text-[var(--mut)] hover:text-[var(--c1)]'
                                              }`}
                                            >
                                              <Pin className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                toggleDesktopSelect(task.id);
                                              }}
                                              title="Select multiple tasks"
                                              aria-label="Select task"
                                              className="p-1 rounded text-[var(--mut)] hover:text-[var(--pri-bg)] cursor-pointer"
                                            >
                                              <ListChecks className="w-3.5 h-3.5" />
                                            </button>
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
                                        </div>
                                      </div>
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

                      {/* Completed: always visible, struck through; one tap on the circle un-ticks */}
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
                          const isSel = desktopSelectedIds.includes(task.id);
                          return (
                            <div
                              key={task.id}
                              data-task-id={task.id}
                              onClick={(e) =>
                                desktopSelectedIds.length > 0 || e.ctrlKey || e.metaKey || e.shiftKey
                                  ? toggleDesktopSelect(task.id)
                                  : openTaskEditor(task)
                              }
                              className={`group flex items-start gap-2 rounded-lg border p-2 cursor-pointer transition-colors ${
                                isSel
                                  ? 'border-[var(--pri-bg)] bg-[var(--pri-bg)]/12'
                                  : justDroppedId === task.id
                                  ? 'animate-task-land border-[var(--c1)] bg-[var(--c1)]/10'
                                  : 'border-[var(--line)]/70 bg-[var(--bg)]/35 hover:border-[var(--fg)]/30'
                              }`}
                            >
                              <RoundCheckButton
                                checked={desktopSelectedIds.length > 0 ? isSel : task.done}
                                onToggle={() =>
                                  desktopSelectedIds.length > 0
                                    ? toggleDesktopSelect(task.id)
                                    : toggleDone(task.id)
                                }
                                label={
                                  desktopSelectedIds.length > 0
                                    ? `Select "${title}"`
                                    : 'Tap to mark as not done'
                                }
                                variant={desktopSelectedIds.length > 0 ? 'select' : 'done'}
                                colorVar={task.tag ? getTagColorVar(task.tag) : undefined}
                                title={desktopSelectedIds.length > 0 ? 'Select' : 'Tap to mark as not done'}
                                compact
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-medium line-through text-[var(--mut)] break-words">{title}</div>
                                {detail && (
                                  <div className="mt-0.5 text-[11px] leading-snug text-[var(--mut)]/80 line-clamp-2 break-words">
                                    {detail.replace(/\n/g, ' · ')}
                                  </div>
                                )}
                                {task.note && (
                                  <div className="mt-1 text-[11px] leading-snug text-[var(--fg)]/80 whitespace-pre-wrap line-clamp-2 break-words">
                                    📝 {renderTextWithLinks(task.note)}
                                  </div>
                                )}
                                <TaskAttachmentView
                                  photo={task.photo}
                                  link={task.link}
                                  linkPreview={task.linkPreview}
                                  done
                                  compact
                                  onZoomPhoto={setLightboxPhoto}
                                />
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
                  className="hidden lg:flex w-8 shrink-0 items-center justify-center rounded-2xl border border-[var(--line)] bg-[var(--panel)]/65 text-[var(--mut)] hover:text-[var(--pri-bg)] hover:border-[var(--pri-bg)] hover:bg-[var(--panel)] transition-colors cursor-pointer"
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
            </>
          )}

          {/* ======================== VIEW 3: PHONE HALF-AND-HALF MONTH (<768px) + FULL MONTH GRID (md+) ======================== */}
          {!showSheetView && viewMode === 'month' && (
            <>
              <MobileMonthView
                monthCursor={monthCursor}
                onChangeMonth={setMonthCursor}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                collapsed={mobileMonthCollapsed}
                onSetCollapsed={setMobileMonthCollapsed}
                tasks={tasks}
                sortMode={sortMode}
                isTagVisible={isTagVisible}
                onToggleDone={toggleDone}
                onToggleChecklistItem={toggleChecklistItem}
                onOpenTask={openTaskEditor}
                onCreateTask={openCreateScreen}
                onOpenDayView={(d) => {
                  setSelectedDate(d);
                  setWindowStart(addDays(d, -1));
                  setViewMode('3day');
                }}
                onZoomPhoto={setLightboxPhoto}
                renderTagBadge={renderTagBadge}
              />
              <div
                {...monthNavProps}
                className={`hidden md:flex w-full flex-1 flex-col rounded-2xl border border-[var(--line)] bg-[var(--panel)] overflow-hidden transition-all duration-500 ease-in-out ${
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
                      className={`group/cell min-h-[78px] sm:min-h-[124px] p-1 sm:p-2 flex flex-col gap-0.5 border-r [&:nth-child(7n)]:border-r-0 border-b [&:nth-last-child(-n+7)]:border-b-0 border-[var(--line)] cursor-pointer overflow-hidden transition-all duration-500 ease-in-out ${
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
                              className={`rounded px-1.5 py-0.5 text-[11px] leading-snug flex items-center gap-1.5 cursor-grab active:cursor-grabbing transition-all duration-500 ease-in-out ${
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
            </>
          )}
        </main>
      </div>

      <datalist id="studio-tag-options">
        {availableTags.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>

      {/* ======================== GOOGLE-STYLE FULL-SCREEN DISTRACTION-FREE TASK EDITOR ======================== */}
      {/* Footer: what this free app is and where data lives (desktop/tablet; phone shows About in ☰ drawer) */}
      <footer className="hidden md:block px-4 pt-2 pb-6 text-center text-xs text-[var(--mut)]">
        SheetToTask {APP_VERSION} · free &amp; open source ·{' '}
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
        {' · '}
        <button
          type="button"
          onClick={handleShareApp}
          className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-[var(--fg)] cursor-pointer"
        >
          <Share2 className="w-3 h-3" />
          <span>{shareNotice ? 'Link copied' : 'Share'}</span>
        </button>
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
          onImport={(rows, mode) => {
            if (mode === 'replace') {
              const previous = tasksRef.current;
              setTasks(rows);
              if (previous.length > 0) {
                if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
                setUndoDelete({
                  items: previous,
                  restoreAll: previous,
                  label: `Replaced ${previous.length} tasks`,
                });
                undoTimerRef.current = window.setTimeout(() => {
                  setUndoDelete(null);
                  undoTimerRef.current = null;
                }, 7000);
              }
            } else {
              setTasks((prev) => [...prev, ...rows]);
            }
          }}
          onClose={() => setImportOpen(false)}
        />
      )}

      <MobileDrawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        activeView={activeMobileView}
        onSelectView={handleMobileSelectView}
        sortMode={sortMode}
        onChangeSort={setSortMode}
        usedTags={usedTags}
        hiddenTags={hiddenTags}
        openTagCounts={openTagCounts}
        anyTagHidden={anyTagHidden}
        onToggleTag={toggleTagCheckbox}
        onShowAllTags={showAllTags}
        repeatingCount={repeatingCount}
        onOpenRepeating={() => {
          setShowSheetView(false);
          setShowRepeating(true);
        }}
        onImport={() => setImportOpen(true)}
        onExport={handleDownloadCsv}
        sync={sync}
        sampleCount={sampleCount}
        onShowSampleTasks={showSampleTasks}
      />

      <MobileSearchOverlay
        open={mobileSearchOpen}
        query={searchQuery}
        onChangeQuery={setSearchQuery}
        results={searchResults}
        onClose={() => setMobileSearchOpen(false)}
        onToggleDone={toggleDone}
        onOpenTask={openTaskEditor}
        onJumpToDate={(d) => jumpToDate(d, '3day')}
        onZoomPhoto={setLightboxPhoto}
      />

      {storageWarning && (
        <div
          role="status"
          className="fixed left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md bottom-24 md:bottom-16 z-50 rounded-xl border border-[var(--warn)]/60 bg-[var(--panel)] text-[var(--fg)] px-4 py-2.5 shadow-xl flex items-center justify-between gap-3 text-xs"
        >
          <span>{storageWarning}</span>
          <button
            type="button"
            onClick={() => setStorageWarning(null)}
            aria-label="Dismiss"
            className="p-1 text-[var(--mut)] hover:text-[var(--fg)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Undo Delete Bar */}
      {undoDelete && (
        <div
          role="status"
          className="fixed left-4 right-4 sm:left-auto sm:right-6 sm:w-auto sm:min-w-[280px] bottom-24 md:bottom-6 z-50 rounded-xl border border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] px-4 py-2.5 shadow-xl flex items-center justify-between gap-3 text-sm"
        >
          <span>{undoDelete.label}</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleUndoDelete}
              className="px-2.5 py-1 text-xs font-semibold text-[var(--c1)] hover:underline cursor-pointer"
            >
              Undo
            </button>
            <button
              type="button"
              onClick={() => setUndoDelete(null)}
              aria-label="Dismiss"
              className="p-1 text-[var(--mut)] hover:text-[var(--fg)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Phone: round Create button where the thumb is */}
      {!editorMode && !mobileMenuOpen && !mobileSearchOpen && !importOpen && (
        <button
          type="button"
          onClick={() => openCreateScreen()}
          aria-label="Create task"
          style={{ backgroundColor: 'color-mix(in srgb, var(--c1) 14%, var(--panel))' }}
          className="md:hidden fixed right-5 bottom-6 z-40 w-15 h-15 rounded-2xl border border-[var(--c1)]/40 text-[var(--fg)] shadow-lg shadow-black/25 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
        >
          <Plus className="w-7 h-7 text-[var(--c1)]" strokeWidth={2.5} />
        </button>
      )}

      {editorMode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editorMode === 'create' ? 'Create task' : 'Edit task'}
          className="fixed inset-0 z-50 bg-[var(--bg)] text-[var(--fg)] overflow-y-auto overflow-x-hidden"
        >
          <form
            onSubmit={handleEditorSave}
            className="w-full max-w-4xl mx-auto px-4 sm:px-6 pb-8 sm:py-8 flex flex-col gap-4 sm:gap-6 min-w-0"
          >
            {/* Top Google-style Sticky Action Header:
                Phone (<640px): [✕] on left + [Pin] [Save] pill top-right, then big clean Title right below
                Desktop (sm+): [✕] · [Title] · [Pin] [Save / Update] on one row */}
            <div className="sticky top-0 z-10 -mx-4 px-4 pt-3 pb-2 sm:static sm:mx-0 sm:p-0 bg-[var(--bg)] sm:bg-transparent flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={requestCloseEditor}
                  aria-label="Close editor"
                  className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-full hover:bg-[var(--panel)] text-[var(--mut)] hover:text-[var(--fg)] cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>

                <input
                  ref={desktopTitleRef}
                  type="text"
                  value={editorTitle}
                  onChange={(e) => {
                    setEditorTitle(e.target.value);
                    markEdited();
                  }}
                  placeholder="Add title"
                  required
                  className={`hidden sm:block flex-1 min-w-0 bg-transparent text-2xl font-normal text-left pb-1.5 border-b-2 border-[var(--line)] focus:border-[var(--c1)] outline-none placeholder:text-[var(--mut)]/70 ${
                    editorDone ? 'line-through opacity-75' : ''
                  }`}
                />

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditorPinned((v) => !v)}
                    aria-pressed={editorPinned}
                    aria-label={editorPinned ? 'Unpin task' : 'Pin task to top'}
                    title={editorPinned ? 'Pinned to top of day' : 'Pin to top of day'}
                    className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full border transition-colors cursor-pointer ${
                      editorPinned
                        ? 'border-[var(--c1)] bg-[var(--c1)]/15 text-[var(--c1)]'
                        : 'border-transparent text-[var(--mut)] hover:bg-[var(--panel)] hover:text-[var(--fg)]'
                    }`}
                  >
                    <Pin className="w-4 h-4" />
                  </button>

                  <button
                    type="submit"
                    disabled={!!repeatWarn}
                    title={repeatWarn ? 'Choose OK or Cancel on the repeat warning first' : undefined}
                    className="min-h-[40px] px-5 sm:px-7 py-2 text-sm font-semibold rounded-full bg-[var(--pri-bg)] text-[var(--pri-fg)] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
                  >
                    {editorMode === 'edit' ? 'Update' : 'Save'}
                  </button>
                </div>
              </div>

              <textarea
                ref={mobileTitleRef}
                rows={1}
                value={editorTitle}
                onChange={(e) => {
                  setEditorTitle(e.target.value.replace(/\r?\n/g, ' '));
                  markEdited();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
                placeholder="Add title"
                required
                className={`sm:hidden w-full min-w-0 bg-transparent text-2xl font-normal leading-snug text-left py-1 resize-none overflow-hidden break-words outline-none placeholder:text-[var(--mut)]/70 ${
                  editorDone ? 'line-through opacity-75' : ''
                }`}
              />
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

            {/* Clean Divider Rows (no box-in-box clutter on phone; desktop keeps comfortable spacing) */}
            <div className="flex flex-col sm:gap-3 sm:pl-12 min-w-0 divide-y divide-[var(--line)] sm:divide-y-0 border-t border-[var(--line)] sm:border-t-0">
              {/* Date & Repeat Row */}
              <div className="py-3 sm:py-0 flex flex-col gap-2.5 min-w-0">
                <div className="flex items-start gap-3">
                  <Calendar className="w-4 h-4 mt-2.5 text-[var(--mut)] shrink-0 sm:hidden" />
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs sm:text-sm min-w-0 flex-1">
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
                          className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg cursor-pointer transition-colors ${
                            selected
                              ? 'bg-[var(--c1)]/16 text-[var(--fg)] font-semibold sm:border sm:border-[var(--c1)]'
                              : 'text-[var(--mut)] hover:text-[var(--fg)] hover:bg-[var(--panel)] sm:border sm:border-[var(--line)] sm:bg-[var(--panel)]'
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
                          className={`min-h-[38px] sm:min-h-0 relative inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg cursor-pointer transition-colors ${
                            isCustom
                              ? 'bg-[var(--c1)]/16 text-[var(--fg)] font-semibold sm:border sm:border-[var(--c1)]'
                              : 'text-[var(--mut)] hover:text-[var(--fg)] hover:bg-[var(--panel)] sm:border sm:border-[var(--line)] sm:bg-[var(--panel)]'
                          }`}
                          onClick={() => {
                            try {
                              editorDateInputRef.current?.showPicker?.();
                            } catch {
                              /* older browsers: the input itself still opens */
                            }
                          }}
                        >
                          <Calendar className="w-4 h-4 hidden sm:inline" />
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
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={editorDone}
                        onClick={() => setEditorDone((v) => !v)}
                        className="min-h-[38px] sm:min-h-0 inline-flex items-center gap-2 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg sm:border sm:border-[var(--line)] sm:bg-[var(--panel)] cursor-pointer"
                      >
                        <span
                          className={`w-[18px] h-[18px] rounded-full border-[1.75px] flex items-center justify-center transition-all ${
                            editorDone
                              ? 'bg-[var(--ok)] border-[var(--ok)] text-white scale-105'
                              : 'border-[var(--mut)]/65 bg-transparent'
                          }`}
                        >
                          {editorDone && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                        </span>
                        <span>{editorDone ? 'Completed' : 'Mark as completed'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Repeat: its own row under the date, left-aligned */}
                {editorMode && (() => {
                  const plan = editorRepeatEvery !== null ? repeatPlan(editorRepeatEvery) : null;
                  const start = editorDate || TODAY;
                  const startMeta = formatDayHeader(start);
                  const last = plan ? repeatDate(start, plan.every, plan.count - 1) : start;
                  const lastMeta = formatDayHeader(last);
                  const wasEvery = editingTask?.repeatId ? editingTask.repeatEvery ?? 1 : null;
                  const chooseRepeat = (next: number | null) => {
                    if (next === editorRepeatEvery) return;
                    const needsWarning = editorMode === 'edit' && wasEvery !== null && next !== wasEvery;
                    if (needsWarning && !repeatWarn) setRepeatWarn({ previous: editorRepeatEvery });
                    if (next === wasEvery) setRepeatWarn(null);
                    setEditorRepeatEvery(next);
                  };
                  return (
                    <div className="flex flex-col gap-2 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                        <button
                          type="button"
                          onClick={() => setEditorRepeatOpen((v) => !v)}
                          aria-expanded={editorRepeatOpen}
                          className={`min-h-[38px] sm:min-h-0 inline-flex items-center gap-2.5 sm:gap-2 px-0 sm:px-3.5 py-1.5 sm:py-2 rounded-lg sm:border cursor-pointer ${
                            plan
                              ? 'sm:border-[var(--c5)] sm:bg-[var(--c5)]/15 font-semibold text-[var(--fg)]'
                              : 'sm:border-[var(--line)] sm:bg-[var(--panel)] text-[var(--mut)] hover:text-[var(--fg)]'
                          }`}
                        >
                          <Repeat className="w-4 h-4 shrink-0" />
                          <span>{plan ? `${plan.label} · from ${startMeta.dayNum} ${startMeta.monthShort}` : "Doesn't repeat"}</span>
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

              {/* Clean Editor Body: flat divider rows on phone (Screenshot 2), panel card on desktop */}
              <div className="sm:rounded-2xl sm:border sm:border-[var(--line)] sm:bg-[var(--panel)] sm:p-6 flex flex-col divide-y divide-[var(--line)] sm:divide-y-0 sm:gap-5 min-w-0">
                {/* 1. Tag Selector Row (Single-select dots, clean highlight only on selected) */}
                <div className="py-3 sm:py-0 flex items-start gap-3 min-w-0">
                  <Tag className="w-4 h-4 mt-2 sm:mt-1.5 text-[var(--mut)] sm:text-[var(--c1)] shrink-0" />
                  <div className="flex-1 min-w-0 flex flex-col gap-2">
                    <label className="hidden sm:block text-xs font-medium text-[var(--mut)]">
                      Tag
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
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
                                    backgroundColor: `color-mix(in srgb, var(${cVar}) 16%, transparent)`,
                                  }
                                : undefined
                            }
                            className={`min-h-[36px] sm:min-h-0 inline-flex items-center gap-2 px-3 py-1.5 text-xs sm:text-sm rounded-full sm:rounded-lg transition-all cursor-pointer ${
                              selected
                                ? 'border font-semibold text-[var(--fg)]'
                                : 'sm:border sm:border-[var(--line)] sm:bg-[var(--bg)] text-[var(--mut)] hover:text-[var(--fg)] hover:bg-[var(--panel)]'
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

                {/* 2. Checklist Box (Google Keep style — unlimited sub-items) */}
                <div className="py-3 sm:py-0 flex items-start gap-3 min-w-0">
                  <CheckSquare className="w-4 h-4 mt-1.5 sm:mt-2.5 text-[var(--c1)] shrink-0" />
                  <div className="flex-1 min-w-0 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-medium text-[var(--mut)]">
                        Checklist <span className="font-normal">· add as many steps or points as you like</span>
                      </label>
                      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--mut)]">
                        <Mic className="w-3 h-3 text-[var(--c1)] shrink-0" />
                        <span>Voice typing: <b>Win + H</b> (PC) or keyboard mic (mobile)</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-2 min-w-0">
                      <Plus className="w-4 h-4 text-[var(--mut)] shrink-0" />
                      <input
                        type="text"
                        value={newCheckItemText}
                        onChange={(e) => setNewCheckItemText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const clean = newCheckItemText.trim();
                            if (!clean) return;
                            setEditorChecklist((prev) => [
                              ...prev,
                              { id: makeChecklistId(), text: clean, done: false },
                            ]);
                            setNewCheckItemText('');
                            markEdited();
                          }
                        }}
                        placeholder="List item… (press Enter to add)"
                        className="flex-1 min-w-0 px-0 sm:px-3 py-1 sm:py-2 text-sm rounded-none sm:rounded-lg border-0 sm:border sm:border-[var(--line)] bg-transparent sm:bg-[var(--bg)] text-[var(--fg)] outline-none placeholder:text-[var(--mut)]/75"
                      />
                      {newCheckItemText.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            const clean = newCheckItemText.trim();
                            if (!clean) return;
                            setEditorChecklist((prev) => [
                              ...prev,
                              { id: makeChecklistId(), text: clean, done: false },
                            ]);
                            setNewCheckItemText('');
                            markEdited();
                          }}
                          className="px-3 py-1 text-xs font-semibold rounded-full bg-[var(--c1)]/15 text-[var(--c1)] cursor-pointer shrink-0"
                        >
                          Add
                        </button>
                      )}
                    </div>

                    {editorChecklist.filter((i) => !i.done).length > 0 && (
                      <div className="flex flex-col gap-1.5">
                        {editorChecklist
                          .filter((i) => !i.done)
                          .map((item) => (
                            <div key={item.id} className="flex items-center gap-2 min-w-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditorChecklist((prev) =>
                                    prev.map((x) => (x.id === item.id ? { ...x, done: !x.done } : x))
                                  );
                                  markEdited();
                                }}
                                aria-label="Tick checklist item"
                                className="w-4 h-4 rounded-[4px] border border-[var(--mut)]/65 hover:border-[var(--c1)] shrink-0 cursor-pointer"
                              />
                              <input
                                type="text"
                                value={item.text}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setEditorChecklist((prev) =>
                                    prev.map((x) => (x.id === item.id ? { ...x, text: val } : x))
                                  );
                                  markEdited();
                                }}
                                className="flex-1 min-w-0 bg-transparent text-sm text-[var(--fg)] outline-none border-b border-transparent focus:border-[var(--c1)] py-0.5"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setEditorChecklist((prev) => prev.filter((x) => x.id !== item.id));
                                  markEdited();
                                }}
                                aria-label="Remove item"
                                className="p-1 text-[var(--mut)] hover:text-[var(--bad)] cursor-pointer shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                      </div>
                    )}

                    {editorChecklist.filter((i) => i.done).length > 0 && (
                      <div className="pt-1 border-t border-[var(--line)]/60">
                        <button
                          type="button"
                          onClick={() => setShowCompletedChecklist((v) => !v)}
                          className="text-xs font-medium text-[var(--mut)] hover:text-[var(--fg)] cursor-pointer inline-flex items-center gap-1"
                        >
                          <span>
                            {showCompletedChecklist ? '▾' : '▸'}{' '}
                            {editorChecklist.filter((i) => i.done).length} checked
                          </span>
                        </button>
                        {showCompletedChecklist && (
                          <div className="mt-1.5 flex flex-col gap-1.5">
                            {editorChecklist
                              .filter((i) => i.done)
                              .map((item) => (
                                <div key={item.id} className="flex items-center gap-2 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditorChecklist((prev) =>
                                        prev.map((x) => (x.id === item.id ? { ...x, done: false } : x))
                                      );
                                      markEdited();
                                    }}
                                    aria-label="Uncheck item"
                                    className="w-4 h-4 rounded-[4px] border border-[var(--ok)] bg-[var(--ok)] text-white flex items-center justify-center shrink-0 cursor-pointer"
                                  >
                                    <Check className="w-2.5 h-2.5" strokeWidth={3} />
                                  </button>
                                  <span className="flex-1 min-w-0 text-sm line-through text-[var(--mut)] break-words">
                                    {item.text}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditorChecklist((prev) => prev.filter((x) => x.id !== item.id));
                                      markEdited();
                                    }}
                                    aria-label="Remove item"
                                    className="p-1 text-[var(--mut)] hover:text-[var(--bad)] cursor-pointer shrink-0"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowNoteField((v) => !v)}
                        className={`min-h-[32px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-full border cursor-pointer transition-colors ${
                          showNoteField || editorNote.trim()
                            ? 'border-[var(--warn)]/60 bg-[var(--warn)]/12 text-[var(--fg)] font-medium'
                            : 'border-[var(--line)] text-[var(--mut)] hover:text-[var(--fg)]'
                        }`}
                      >
                        <StickyNote className="w-3.5 h-3.5 text-[var(--warn)]" />
                        <span>{showNoteField ? 'Hide note' : 'Add note'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowLinkField((v) => !v)}
                        className={`min-h-[32px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-full border cursor-pointer transition-colors ${
                          showLinkField || editorLink.trim()
                            ? 'border-[var(--c1)]/60 bg-[var(--c1)]/12 text-[var(--fg)] font-medium'
                            : 'border-[var(--line)] text-[var(--mut)] hover:text-[var(--fg)]'
                        }`}
                      >
                        <Link2 className="w-3.5 h-3.5 text-[var(--c1)]" />
                        <span>{showLinkField ? 'Hide link' : 'Add link'}</span>
                      </button>

                      {(editorTitle.trim() || editorChecklist.length > 0 || editorNote.trim()) && (
                        <button
                          type="button"
                          onClick={() => {
                            const txt = formatTaskAsPlainText(editorTitle, editorChecklist, editorNote);
                            navigator.clipboard?.writeText(txt).then(() => {
                              setCopiedTaskToast(true);
                              window.setTimeout(() => setCopiedTaskToast(false), 1800);
                            });
                          }}
                          className="min-h-[32px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-full border border-[var(--line)] text-[var(--mut)] hover:text-[var(--fg)] cursor-pointer transition-colors"
                        >
                          {copiedTaskToast ? (
                            <Check className="w-3.5 h-3.5 text-[var(--ok)]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedTaskToast ? 'Copied' : 'Copy text'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {(showNoteField || editorNote.trim().length > 0) && (
                  <div className="py-3 sm:py-0 flex items-start gap-3 min-w-0">
                    <StickyNote className="w-4 h-4 mt-1 sm:mt-2.5 text-[var(--warn)] shrink-0" />
                    <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                      <label className="hidden sm:block text-xs font-medium text-[var(--mut)]">
                        Note <span className="font-normal">· details, links, or outcome (shows in Report)</span>
                      </label>
                      <textarea
                        rows={3}
                        value={editorNote}
                        onChange={(e) => {
                          setEditorNote(e.target.value);
                          markEdited();
                        }}
                        placeholder="Add note, links, or outcome…"
                        className="w-full min-w-0 px-0 sm:px-3.5 py-0.5 sm:py-2.5 text-sm rounded-none sm:rounded-xl border-0 sm:border sm:border-[var(--line)] bg-transparent sm:bg-[var(--bg)] text-[var(--fg)] resize-y leading-relaxed outline-none placeholder:text-[var(--mut)]/75"
                      />
                    </div>
                  </div>
                )}

                {(showLinkField || editorLink.trim().length > 0) && (
                  <div className="py-3 sm:py-0 flex items-start gap-3 min-w-0">
                    <Link2 className="w-4 h-4 mt-1.5 sm:mt-2.5 text-[var(--c1)] shrink-0" />
                    <div className="flex-1 min-w-0 flex flex-col gap-2">
                      <label className="hidden sm:block text-xs font-medium text-[var(--mut)]">
                        Link <span className="font-normal">· fetches preview image when available</span>
                      </label>
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="url"
                          value={editorLink}
                          onChange={(e) => {
                            setEditorLink(e.target.value);
                            markEdited();
                          }}
                          placeholder="Paste a link (article, YouTube, doc…)"
                          className="flex-1 min-w-0 px-0 sm:px-3 py-1 sm:py-2 text-sm rounded-none sm:rounded-lg border-0 sm:border sm:border-[var(--line)] bg-transparent sm:bg-[var(--bg)] text-[var(--fg)] outline-none placeholder:text-[var(--mut)]/75"
                        />
                        {editorLinkLoading && (
                          <Loader2 className="w-4 h-4 text-[var(--c1)] animate-spin shrink-0" />
                        )}
                        {editorLink && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditorLink('');
                              setEditorLinkPreview(undefined);
                              lastFetchedUrlRef.current = '';
                              markEdited();
                            }}
                            aria-label="Clear link"
                            className="p-1.5 rounded-full text-[var(--mut)] hover:text-[var(--fg)] hover:bg-[var(--bg)] cursor-pointer shrink-0 transition-colors duration-500 ease-in-out"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      {normalizeHttpUrl(editorLink) && (
                        <TaskAttachmentView
                          link={normalizeHttpUrl(editorLink) || undefined}
                          linkPreview={editorLinkPreview}
                        />
                      )}
                    </div>
                  </div>
                )}

                {/* 5. Attach Photo Row (Google Keep style, compressed locally) */}
                <div className="py-3 sm:py-0 flex items-start gap-3 min-w-0">
                  <ImagePlus className="w-4 h-4 mt-1.5 sm:mt-2.5 text-[var(--mut)] shrink-0" />
                  <div className="flex-1 min-w-0 flex flex-col gap-2">
                    <label className="hidden sm:block text-xs font-medium text-[var(--mut)]">
                      Photo <span className="font-normal">· compressed and saved on this device</span>
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] hover:border-[var(--c1)] cursor-pointer transition-colors duration-500 ease-in-out">
                        <ImagePlus className="w-3.5 h-3.5 text-[var(--c1)]" />
                        <span>{editorPhoto ? 'Replace photo' : 'Attach photo'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            setEditorPhotoError(null);
                            try {
                              const compressed = await compressImageFile(file);
                              setEditorPhoto(compressed);
                              markEdited();
                            } catch (err) {
                              setEditorPhotoError(
                                err instanceof Error ? err.message : 'Could not attach that photo.'
                              );
                            }
                          }}
                          className="hidden"
                        />
                      </label>
                      {editorPhoto && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditorPhoto(undefined);
                            setEditorPhotoError(null);
                            markEdited();
                          }}
                          className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[var(--bad)] rounded-lg border border-[var(--line)] bg-[var(--bg)] hover:border-[var(--bad)]/50 cursor-pointer transition-colors duration-500 ease-in-out"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                    {editorPhotoError && (
                      <p className="text-xs text-[var(--bad)]">{editorPhotoError}</p>
                    )}
                    {editorPhoto && (
                      <TaskAttachmentView
                        photo={editorPhoto}
                        onZoomPhoto={setLightboxPhoto}
                      />
                    )}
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
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--c1)]/40 bg-[var(--c1)]/10 text-[var(--c1)] hover:opacity-85 max-w-full min-w-0"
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
                    {editorPrompt === 'scope' && 'This task repeats. Change the title and tag for:'}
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

              {/* Bottom edit row: Delete task left + Update entry right (when editing) */}
              {editorMode === 'edit' && (
                <div className="pt-3 flex flex-wrap items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setEditorPrompt('delete')}
                    className="mr-auto min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-2 py-1.5 text-xs text-[var(--mut)] hover:text-[var(--bad)] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    Delete task
                  </button>
                  {repeatWarn && <span className="hidden sm:inline text-xs text-[var(--mut)]">Choose OK or Cancel on the warning above first</span>}
                  <button
                    type="submit"
                    disabled={!!repeatWarn}
                    className="min-h-[42px] px-7 sm:px-8 py-2 text-sm font-semibold rounded-full bg-[var(--pri-bg)] text-[var(--pri-fg)] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Update entry
                  </button>
                </div>
              )}
            </div>
          </form>
        </div>
      )}

      {confirmBackPrompt && editorMode && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Unsaved changes"
          className="fixed inset-0 z-[60] bg-black/45 flex items-end sm:items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] p-5 shadow-2xl grid gap-3">
            <h3 className="text-base font-semibold">Go back without saving?</h3>
            <p className="text-xs text-[var(--mut)] leading-relaxed">
              You have unsaved changes here. You can keep editing or go back to the board.
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={discardAndCloseEditor}
                className="px-4 py-2 text-xs font-medium rounded-full border border-[var(--line)] text-[var(--fg)] cursor-pointer"
              >
                Go back
              </button>
              <button
                type="button"
                onClick={() => setConfirmBackPrompt(false)}
                className="px-4 py-2 text-xs font-semibold rounded-full bg-[var(--pri-bg)] text-[var(--pri-fg)] cursor-pointer"
              >
                Stay
              </button>
            </div>
          </div>
        </div>
      )}

      {saveToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 -translate-x-1/2 bottom-5 z-[65] pointer-events-auto"
        >
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] text-xs font-medium shadow-xl transition-all duration-500 ease-in-out">
            {saveToast.kind === 'saving' || saveToast.kind === 'syncing' ? (
              <Loader2 className="w-3.5 h-3.5 text-[var(--c1)] animate-spin shrink-0" />
            ) : saveToast.kind === 'saved' ? (
              <span className="w-4 h-4 rounded-full bg-[var(--ok)] text-white inline-flex items-center justify-center shrink-0">
                <Check className="w-2.5 h-2.5" strokeWidth={3} />
              </span>
            ) : (
              <span className="w-2 h-2 rounded-full bg-[var(--warn)] shrink-0" />
            )}
            <span>{saveToast.text}</span>
            {saveToast.kind === 'error' && sync.mode === 'sheet' && (
              <button
                type="button"
                onClick={() => sync.syncNow()}
                className="ml-1 font-semibold text-[var(--c1)] underline cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        </div>
      )}

      <PhotoLightboxModal src={lightboxPhoto} onClose={() => setLightboxPhoto(null)} />
    </div>
  );
}
