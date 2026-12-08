/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  BookOpen,
  Volume2,
  VolumeX,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Layers,
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  Headphones,
  Camera,
  CheckSquare,
  Square,
  AlertCircle,
} from 'lucide-react';
import {
  learningObjectives,
  flashcardsData,
  lessonStages,
  prosConsTabs,
  rawQuizQuestions,
  referenceSummarySections,
  shuffleArray,
  type QuizQuestion,
  type QuestionStage,
  type MultiQuestionStage,
} from './data/lessonData';
import {
  unlockAudio,
  setAudioMuted,
  playCorrectSound,
  playWrongSound,
  playClickSound,
  speakText,
  stopSpeech,
} from './utils/audio';
import { DriveImage } from './components/DriveImage';

type ScreenType = 'home' | 'welcome' | 'lesson' | 'flashcard' | 'quiz' | 'summary';

interface StudentInfo {
  name: string;
  classRoom: string;
  number: string;
}

interface CheckpointAnswerState {
  selectedSingle?: string;
  selectedMulti?: string[];
  answered: boolean;
  isCorrect: boolean;
}

function buildShuffledStageOptions(): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const stage of lessonStages) {
    if (stage.type === 'question') {
      map[stage.id] = shuffleArray(stage.options);
    }
  }
  return map;
}

export default function App() {
  const [screen, setScreen] = useState<ScreenType>('home');
  const [studentInfo, setStudentInfo] = useState<StudentInfo>({
    name: '',
    classRoom: '',
    number: '',
  });
  const [validationError, setValidationError] = useState('');
  const [audioMuted, setAudioMutedState] = useState(false);
  const [autoRead, setAutoRead] = useState(true);
  const [showRefDrawer, setShowRefDrawer] = useState(false);

  // Lesson cumulative reveal state (0..lessonStages.length - 1)
  const [revealedIndex, setRevealedIndex] = useState(0);
  const [stageOptionsMap, setStageOptionsMap] = useState<Record<string, string[]>>(() =>
    buildShuffledStageOptions()
  );
  const [checkpointAnswers, setCheckpointAnswers] = useState<
    Record<string, CheckpointAnswerState>
  >({});
  const [prosConsTabIndex, setProsConsTabIndex] = useState(0);

  // Refs for smooth auto-scrolling to newly appended lesson stage
  const stageRefs = useRef<Record<string, HTMLElement | null>>({});
  const lastSpokenKeyRef = useRef<string>('');

  // FlashCard state
  const [fcIndex, setFcIndex] = useState(0);
  const [fcFlipped, setFcFlipped] = useState(false);
  const [fcMasteredIds, setFcMasteredIds] = useState<number[]>([]);

  // Quiz state
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizSelected, setQuizSelected] = useState<string | null>(null);
  const [quizAnswered, setQuizAnswered] = useState(false);
  const [quizScore, setQuizScore] = useState(0);

  const toggleMute = () => {
    const next = !audioMuted;
    setAudioMutedState(next);
    setAudioMuted(next);
  };

  const toggleAutoRead = () => {
    const next = !autoRead;
    setAutoRead(next);
    if (!next) stopSpeech();
  };

  // Auto-read Welcome greeting (hidden text on screen per requirement)
  useEffect(() => {
    if (screen === 'welcome' && autoRead && !audioMuted) {
      const key = `welcome-${studentInfo.name}`;
      if (lastSpokenKeyRef.current !== key) {
        lastSpokenKeyRef.current = key;
        const msg =
          'ยินดีต้อนรับนักเรียนเข้าสู่บทเรียน เรื่อง ระบบเศรษฐกิจ หากพร้อมเรียนแล้ว กดปุ่มถัดไป';
        const timer = window.setTimeout(() => speakText(msg), 180);
        return () => window.clearTimeout(timer);
      }
    }
  }, [screen, autoRead, audioMuted, studentInfo.name]);

  // Auto-read & smooth scroll when a new stage is appended in lesson mode
  useEffect(() => {
    if (screen !== 'lesson') return;
    const currentStage = lessonStages[revealedIndex];
    if (!currentStage) return;

    // Auto-read the newly revealed stage
    if (autoRead && !audioMuted) {
      const key = `lesson-${revealedIndex}-${currentStage.id}`;
      if (lastSpokenKeyRef.current !== key) {
        lastSpokenKeyRef.current = key;
        const timer = window.setTimeout(() => {
          speakText(currentStage.audioText);
        }, 220);
        return () => window.clearTimeout(timer);
      }
    }
  }, [screen, revealedIndex, autoRead, audioMuted]);

  // Smooth scroll newly revealed block into view (pushes prior content upward)
  useEffect(() => {
    if (screen !== 'lesson' || revealedIndex === 0) return;
    const currentStage = lessonStages[revealedIndex];
    if (!currentStage) return;

    const timer = window.setTimeout(() => {
      const el = stageRefs.current[currentStage.id];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [screen, revealedIndex]);

  // Auto-read Quiz question when question changes
  useEffect(() => {
    if (screen !== 'quiz' || !quizQuestions[quizIndex]) return;
    if (autoRead && !audioMuted) {
      const q = quizQuestions[quizIndex];
      const key = `quiz-${quizIndex}-${q.id}`;
      if (lastSpokenKeyRef.current !== key) {
        lastSpokenKeyRef.current = key;
        const timer = window.setTimeout(() => speakText(q.question), 200);
        return () => window.clearTimeout(timer);
      }
    }
  }, [screen, quizIndex, quizQuestions, autoRead, audioMuted]);

  const handleStartRegistration = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !studentInfo.name.trim() ||
      !studentInfo.classRoom.trim() ||
      !studentInfo.number.trim()
    ) {
      setValidationError('กรุณากรอก ชื่อ - นามสกุล, ชั้น และเลขที่ ให้ครบถ้วนก่อนเริ่มเรียน');
      unlockAudio();
      playWrongSound();
      return;
    }

    setValidationError('');
    unlockAudio();
    playClickSound();
    lastSpokenKeyRef.current = '';
    setScreen('welcome');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const startLesson = () => {
    stopSpeech();
    playClickSound();
    setRevealedIndex(0);
    setStageOptionsMap(buildShuffledStageOptions());
    setCheckpointAnswers({});
    setProsConsTabIndex(0);
    setShowRefDrawer(false);
    lastSpokenKeyRef.current = '';
    setScreen('lesson');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const revealNextStage = useCallback(() => {
    stopSpeech();
    playClickSound();
    setRevealedIndex((prev) => Math.min(prev + 1, lessonStages.length - 1));
  }, []);

  const startQuiz = () => {
    stopSpeech();
    playClickSound();
    const shuffledQuestions = shuffleArray(rawQuizQuestions).map((q) => ({
      ...q,
      options: shuffleArray(q.options),
    }));
    setQuizQuestions(shuffledQuestions);
    setQuizIndex(0);
    setQuizSelected(null);
    setQuizAnswered(false);
    setQuizScore(0);
    setShowRefDrawer(false);
    lastSpokenKeyRef.current = '';
    setScreen('quiz');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleSingleCheckpointAnswer = (stage: QuestionStage, option: string) => {
    const existing = checkpointAnswers[stage.id];
    if (existing?.answered) return;

    const isCorrect = option === stage.correctAnswer;
    if (isCorrect) {
      playCorrectSound();
    } else {
      playWrongSound();
    }

    setCheckpointAnswers((prev) => ({
      ...prev,
      [stage.id]: {
        selectedSingle: option,
        answered: true,
        isCorrect,
      },
    }));
  };

  const handleToggleMultiOption = (stageId: string, option: string) => {
    const existing = checkpointAnswers[stageId];
    if (existing?.answered) return;

    playClickSound();
    const current = existing?.selectedMulti ?? [];
    const next = current.includes(option)
      ? current.filter((item) => item !== option)
      : [...current, option];

    setCheckpointAnswers((prev) => ({
      ...prev,
      [stageId]: {
        selectedMulti: next,
        answered: false,
        isCorrect: false,
      },
    }));
  };

  const handleSubmitMultiCheckpoint = (stage: MultiQuestionStage) => {
    const current = checkpointAnswers[stage.id]?.selectedMulti ?? [];
    if (current.length === 0) return;

    const isCorrect =
      current.length === stage.correctAnswers.length &&
      stage.correctAnswers.every((ans) => current.includes(ans));

    if (isCorrect) {
      playCorrectSound();
    } else {
      playWrongSound();
    }

    setCheckpointAnswers((prev) => ({
      ...prev,
      [stage.id]: {
        selectedMulti: current,
        answered: true,
        isCorrect,
      },
    }));
  };

  const handleRetryCheckpoint = (stageId: string) => {
    playClickSound();
    setCheckpointAnswers((prev) => {
      const copy = { ...prev };
      delete copy[stageId];
      return copy;
    });
  };

  const handleQuizSelect = (option: string) => {
    if (quizAnswered) return;
    const currentQ = quizQuestions[quizIndex];
    const isCorrect = option === currentQ.correctAnswer;
    setQuizSelected(option);
    setQuizAnswered(true);

    if (isCorrect) {
      playCorrectSound();
      setQuizScore((prev) => prev + 1);
    } else {
      playWrongSound();
    }
  };

  const handleQuizNext = () => {
    stopSpeech();
    playClickSound();
    if (quizIndex + 1 < quizQuestions.length) {
      setQuizIndex((prev) => prev + 1);
      setQuizSelected(null);
      setQuizAnswered(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setScreen('summary');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const getScoreRemark = (score: number, total: number) => {
    const ratio = total > 0 ? score / total : 0;
    if (ratio >= 0.9) return { label: 'ดีเยี่ยม', tone: 'text-emerald-300' };
    if (ratio >= 0.7) return { label: 'ดีมาก', tone: 'text-sky-300' };
    if (ratio >= 0.5) return { label: 'ผ่านเกณฑ์', tone: 'text-amber-300' };
    return { label: 'ควรทบทวนเพิ่มเติม', tone: 'text-rose-300' };
  };

  const lessonProgressPercent = Math.round(
    ((revealedIndex + 1) / lessonStages.length) * 100
  );

  const visibleStages = lessonStages.slice(0, revealedIndex + 1);

  return (
    <div className="min-h-screen bg-[#f5f5f7] text-[#1d1d1f] selection:bg-[#0071e3]/20 selection:text-[#1d1d1f]">
      {/* Sticky Minimal Frosted Header */}
      <header className="sticky top-0 z-50 safe-top-bar pb-3 bg-white/80 backdrop-blur-xl border-b border-black/[0.06]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#1d1d1f] text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-[#1d1d1f] truncate leading-tight">
                สังคมศึกษา ส22103
              </p>
              <p className="text-[11px] text-[#6e6e73] truncate leading-tight">
                ม.2 • เรื่อง ระบบเศรษฐกิจ
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(screen === 'lesson' || screen === 'quiz') && (
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setShowRefDrawer((prev) => !prev);
                }}
                className="inline-flex items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-[#1d1d1f] hover:bg-slate-50 transition"
                aria-expanded={showRefDrawer}
              >
                <span>เนื้อหา</span>
                {showRefDrawer ? (
                  <ChevronUp className="w-3.5 h-3.5 text-[#6e6e73]" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-[#6e6e73]" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={toggleAutoRead}
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium border transition ${
                autoRead && !audioMuted
                  ? 'bg-[#0071e3]/10 text-[#0071e3] border-[#0071e3]/20'
                  : 'bg-white text-[#6e6e73] border-black/[0.08]'
              }`}
              title="เปิด/ปิด การอ่านอัตโนมัติ"
            >
              <Headphones className="w-3.5 h-3.5" />
              <span>{autoRead && !audioMuted ? 'อ่านอัตโนมัติ' : 'ปิดอ่านอัตโนมัติ'}</span>
            </button>

            <button
              type="button"
              onClick={toggleMute}
              className={`w-9 h-9 rounded-full flex items-center justify-center border transition ${
                audioMuted
                  ? 'bg-rose-50 border-rose-200 text-rose-600'
                  : 'bg-white border-black/[0.08] text-[#1d1d1f] hover:bg-slate-50'
              }`}
              aria-label={audioMuted ? 'เปิดเสียง' : 'ปิดเสียง'}
              title={audioMuted ? 'เปิดเสียง' : 'ปิดเสียง'}
            >
              {audioMuted ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Thin Lesson / Quiz Progress Indicator */}
        {screen === 'lesson' && (
          <div className="max-w-3xl mx-auto px-4 sm:px-6 mt-2.5 flex items-center gap-3">
            <div className="flex-1 h-1.5 bg-black/[0.06] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#0071e3] rounded-full transition-all duration-500 ease-out"
                style={{ width: `${lessonProgressPercent}%` }}
              />
            </div>
            <span className="text-[11px] font-medium text-[#6e6e73] tabular-nums shrink-0">
              {revealedIndex + 1} / {lessonStages.length}
            </span>
          </div>
        )}

        {screen === 'quiz' && quizQuestions.length > 0 && (
          <div className="max-w-3xl mx-auto px-4 sm:px-6 mt-2.5 flex items-center gap-3">
            <div className="flex-1 h-1.5 bg-black/[0.06] rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-500 ease-out"
                style={{
                  width: `${Math.round(((quizIndex + 1) / quizQuestions.length) * 100)}%`,
                }}
              />
            </div>
            <span className="text-[11px] font-medium text-[#6e6e73] tabular-nums shrink-0">
              ข้อ {quizIndex + 1} / {quizQuestions.length}
            </span>
          </div>
        )}

        {/* Collapsible Reference Notes Drawer */}
        <AnimatePresence>
          {showRefDrawer && (screen === 'lesson' || screen === 'quiz') && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.24, ease: 'easeOut' }}
              className="overflow-hidden border-t border-black/[0.06] mt-3 bg-[#fbfbfd]"
            >
              <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 space-y-3 max-h-[55vh] overflow-y-auto">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#1d1d1f]">
                    สรุปเนื้อหาทบทวน: เรื่อง ระบบเศรษฐกิจ
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowRefDrawer(false)}
                    className="text-xs font-medium text-[#0071e3] hover:underline"
                  >
                    พับเก็บ
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {referenceSummarySections.map((sec) => (
                    <div
                      key={sec.title}
                      className="rounded-xl bg-white border border-black/[0.06] p-3 space-y-1"
                    >
                      <p className="text-xs font-semibold text-[#1d1d1f]">{sec.title}</p>
                      <p className="text-xs text-[#424245] leading-relaxed">{sec.body}</p>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Main Content Area with Safe Bottom Padding */}
      <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 safe-page-bottom">
        {/* ================= 1. HOME / REGISTRATION ================= */}
        {screen === 'home' && (
          <motion.div
            key="home"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-8"
          >
            {/* Clean Editorial Hero */}
            <div className="text-center space-y-4 pt-2 sm:pt-4">
              <p className="text-xs sm:text-sm font-semibold tracking-wide text-[#0071e3]">
                วิชาสังคมศึกษา รหัส ส22103 ชั้น ม.2
              </p>
              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#1d1d1f] leading-[1.18]">
                ระบบเศรษฐกิจ
              </h1>
              <p className="text-sm sm:text-base text-[#6e6e73] max-w-xl mx-auto leading-relaxed">
                หน่วยการเรียนรู้ - ระบบเศรษฐกิจ การพึ่งพา การแข่งขันทางเศรษฐกิจในทวีปเอเชีย
              </p>
            </div>

            {/* Registration Card */}
            <div className="bg-white rounded-3xl border border-black/[0.06] shadow-[0_8px_30px_rgba(0,0,0,0.04)] p-6 sm:p-10 space-y-6">
              <div className="space-y-1">
                <h2 className="text-lg sm:text-xl font-bold text-[#1d1d1f]">
                  ลงทะเบียนเข้าเรียน
                </h2>
                <p className="text-xs sm:text-sm text-[#6e6e73]">
                  กรอกข้อมูลให้ครบถ้วนเพื่อแสดงบนการ์ดสรุปคะแนนเมื่อเรียนจบ
                </p>
              </div>

              {validationError && (
                <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm text-rose-700 flex items-center gap-2.5 animate-soft-shake">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{validationError}</span>
                </div>
              )}

              <form onSubmit={handleStartRegistration} className="space-y-4">
                <div>
                  <label
                    htmlFor="student-name"
                    className="block text-xs font-semibold text-[#424245] mb-1.5"
                  >
                    ชื่อ - นามสกุล
                  </label>
                  <input
                    id="student-name"
                    type="text"
                    value={studentInfo.name}
                    onChange={(e) =>
                      setStudentInfo((prev) => ({ ...prev, name: e.target.value }))
                    }
                    placeholder="เช่น ด.ช. รักเรียน เพียรศึกษา"
                    className="w-full rounded-2xl border border-black/[0.1] bg-[#f5f5f7]/60 px-4 py-3.5 text-sm sm:text-base text-[#1d1d1f] placeholder:text-[#86868b] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0071e3] focus:border-transparent transition"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="student-class"
                      className="block text-xs font-semibold text-[#424245] mb-1.5"
                    >
                      ชั้น (เช่น ม.2/1)
                    </label>
                    <input
                      id="student-class"
                      type="text"
                      value={studentInfo.classRoom}
                      onChange={(e) =>
                        setStudentInfo((prev) => ({ ...prev, classRoom: e.target.value }))
                      }
                      placeholder="เช่น ม.2/1"
                      className="w-full rounded-2xl border border-black/[0.1] bg-[#f5f5f7]/60 px-4 py-3.5 text-sm sm:text-base text-[#1d1d1f] placeholder:text-[#86868b] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0071e3] focus:border-transparent transition"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="student-number"
                      className="block text-xs font-semibold text-[#424245] mb-1.5"
                    >
                      เลขที่
                    </label>
                    <input
                      id="student-number"
                      type="text"
                      inputMode="numeric"
                      value={studentInfo.number}
                      onChange={(e) =>
                        setStudentInfo((prev) => ({ ...prev, number: e.target.value }))
                      }
                      placeholder="เช่น 15"
                      className="w-full rounded-2xl border border-black/[0.1] bg-[#f5f5f7]/60 px-4 py-3.5 text-sm sm:text-base text-[#1d1d1f] placeholder:text-[#86868b] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0071e3] focus:border-transparent transition"
                    />
                  </div>
                </div>

                <div className="pt-3 flex flex-col sm:flex-row gap-3">
                  <button
                    type="submit"
                    className="flex-1 rounded-full bg-[#0071e3] hover:bg-[#0077ed] active:scale-[0.99] text-white font-semibold py-3.5 px-7 text-sm sm:text-base shadow-[0_6px_20px_rgba(0,113,227,0.28)] transition inline-flex items-center justify-center gap-2 group cursor-pointer"
                  >
                    <span>เริ่มเรียน</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      unlockAudio();
                      playClickSound();
                      setFcFlipped(false);
                      setScreen('flashcard');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="rounded-full bg-[#f5f5f7] hover:bg-[#e8e8ed] active:scale-[0.99] text-[#1d1d1f] font-semibold py-3.5 px-6 text-sm sm:text-base transition inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Layers className="w-4 h-4 text-[#0071e3]" />
                    <span>FlashCard - ทบทวนเนื้อหา</span>
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
        )}

        {/* ================= 2. WELCOME SCREEN ================= */}
        {screen === 'welcome' && (
          <motion.div
            key="welcome"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="bg-white rounded-3xl border border-black/[0.06] shadow-[0_12px_40px_rgba(0,0,0,0.05)] p-8 sm:p-14 text-center space-y-8"
          >
            <div className="w-16 h-16 rounded-2xl bg-[#0071e3]/10 text-[#0071e3] flex items-center justify-center mx-auto">
              <Headphones className="w-8 h-8" />
            </div>

            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#0071e3]">
                ยินดีต้อนรับเข้าสู่บทเรียน
              </p>
              <h2 className="text-2xl sm:text-4xl font-bold text-[#1d1d1f] tracking-tight">
                {studentInfo.name}
              </h2>
              <p className="text-sm sm:text-base text-[#6e6e73]">
                ชั้น {studentInfo.classRoom} &nbsp;•&nbsp; เลขที่ {studentInfo.number}
              </p>
            </div>

            {/* Auto-read greeting text is intentionally hidden per specification */}
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() =>
                  speakText(
                    'ยินดีต้อนรับนักเรียนเข้าสู่บทเรียน เรื่อง ระบบเศรษฐกิจ หากพร้อมเรียนแล้ว กดปุ่มถัดไป'
                  )
                }
                className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-[#f5f5f7] hover:bg-[#e8e8ed] px-4 py-2 text-xs font-medium text-[#424245] transition cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#0071e3]" />
                <span>ฟังเสียงต้อนรับอีกครั้ง</span>
              </button>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={startLesson}
                className="w-full sm:w-auto rounded-full bg-[#0071e3] hover:bg-[#0077ed] active:scale-[0.99] text-white font-semibold py-3.5 px-10 text-base shadow-[0_6px_20px_rgba(0,113,227,0.28)] transition inline-flex items-center justify-center gap-2 group cursor-pointer"
              >
                <span>ถัดไป</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </button>
            </div>
          </motion.div>
        )}

        {/* ================= 3. FLASHCARD MODE ================= */}
        {screen === 'flashcard' && (
          <motion.div
            key="flashcard"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="space-y-6"
          >
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  stopSpeech();
                  playClickSound();
                  setScreen('home');
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-white border border-black/[0.08] px-4 py-2 text-xs font-semibold text-[#1d1d1f] hover:bg-slate-50 transition cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>กลับหน้าแรก</span>
              </button>

              <div className="text-right">
                <p className="text-xs font-semibold text-[#1d1d1f] tabular-nums">
                  การ์ดที่ {fcIndex + 1} / {flashcardsData.length}
                </p>
                <p className="text-[11px] text-emerald-600 font-medium tabular-nums">
                  เข้าใจแล้ว {fcMasteredIds.length} / {flashcardsData.length} ใบ
                </p>
              </div>
            </div>

            {/* 3D Flip Card */}
            <div className="perspective-1000">
              <div
                role="button"
                tabIndex={0}
                onClick={() => {
                  playClickSound();
                  setFcFlipped((prev) => !prev);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    playClickSound();
                    setFcFlipped((prev) => !prev);
                  }
                }}
                className={`relative min-h-[340px] sm:min-h-[370px] w-full cursor-pointer transition-transform duration-500 transform-style-3d ${
                  fcFlipped ? 'rotate-y-180' : ''
                }`}
              >
                {/* Front Face */}
                <div className="absolute inset-0 backface-hidden bg-white rounded-3xl border border-black/[0.06] shadow-[0_12px_36px_rgba(0,0,0,0.05)] p-7 sm:p-10 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0071e3]">
                      {flashcardsData[fcIndex].category}
                    </span>
                    <div className="flex items-center gap-2">
                      {fcMasteredIds.includes(flashcardsData[fcIndex].id) && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>จำได้แล้ว</span>
                        </span>
                      )}
                      <span className="text-[11px] font-medium text-[#86868b]">
                        ด้านหน้า
                      </span>
                    </div>
                  </div>

                  <div className="my-auto text-center space-y-3 px-2">
                    <h2 className="text-2xl sm:text-3xl font-bold text-[#1d1d1f] leading-snug">
                      {flashcardsData[fcIndex].term}
                    </h2>
                    <p className="text-xs text-[#86868b]">
                      แตะที่การ์ดเพื่อพลิกดูคำอธิบาย
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-black/[0.05]">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        speakText(flashcardsData[fcIndex].term);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#f5f5f7] hover:bg-[#e8e8ed] px-3.5 py-2 text-xs font-semibold text-[#1d1d1f] transition cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-[#0071e3]" />
                      <span>ฟังเสียงอ่าน</span>
                    </button>
                    <span className="text-xs text-[#86868b]">พลิกการ์ด ↻</span>
                  </div>
                </div>

                {/* Back Face */}
                <div className="absolute inset-0 backface-hidden rotate-y-180 bg-[#1d1d1f] text-white rounded-3xl shadow-[0_12px_36px_rgba(0,0,0,0.12)] p-7 sm:p-10 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-sky-300">
                      คำอธิบาย • {flashcardsData[fcIndex].term}
                    </span>
                    <span className="text-[11px] font-medium text-white/50">
                      ด้านหลัง
                    </span>
                  </div>

                  <div className="my-auto space-y-4">
                    <p className="text-base sm:text-lg font-medium leading-relaxed text-white/95">
                      {flashcardsData[fcIndex].definition}
                    </p>
                    <div className="rounded-2xl bg-white/10 border border-white/10 px-4 py-3 text-xs sm:text-sm text-white/85 leading-relaxed">
                      <span className="font-semibold text-emerald-300">จุดจำสำคัญ: </span>
                      {flashcardsData[fcIndex].example}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-white/10">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        speakText(
                          `${flashcardsData[fcIndex].definition} ${flashcardsData[fcIndex].example}`
                        );
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-sky-300" />
                      <span>ฟังคำอธิบาย</span>
                    </button>
                    <span className="text-xs text-white/50">แตะเพื่อพลิกกลับ ↻</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Card Dot Progress */}
            <div className="flex justify-center gap-1.5 flex-wrap">
              {flashcardsData.map((card, i) => {
                const isMastered = fcMasteredIds.includes(card.id);
                const isActive = i === fcIndex;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      stopSpeech();
                      playClickSound();
                      setFcIndex(i);
                      setFcFlipped(false);
                    }}
                    aria-label={`ไปที่การ์ด ${i + 1}`}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      isActive
                        ? 'w-7 bg-[#0071e3]'
                        : isMastered
                        ? 'w-2.5 bg-emerald-500'
                        : 'w-2.5 bg-black/15 hover:bg-black/30'
                    }`}
                  />
                );
              })}
            </div>

            {/* Flashcard Controls */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                disabled={fcIndex === 0}
                onClick={() => {
                  stopSpeech();
                  playClickSound();
                  setFcIndex((prev) => Math.max(0, prev - 1));
                  setFcFlipped(false);
                }}
                className={`rounded-full px-5 py-3 text-sm font-semibold inline-flex items-center justify-center gap-1.5 border transition ${
                  fcIndex === 0
                    ? 'bg-slate-100 border-transparent text-slate-400 cursor-not-allowed'
                    : 'bg-white border-black/[0.08] text-[#1d1d1f] hover:bg-slate-50 cursor-pointer'
                }`}
              >
                <ArrowLeft className="w-4 h-4" />
                <span>ก่อนหน้า</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  stopSpeech();
                  playCorrectSound();
                  const currentId = flashcardsData[fcIndex].id;
                  if (!fcMasteredIds.includes(currentId)) {
                    setFcMasteredIds((prev) => [...prev, currentId]);
                  }
                  setFcFlipped(false);
                  if (fcIndex + 1 < flashcardsData.length) {
                    setFcIndex((prev) => prev + 1);
                  }
                }}
                className="flex-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>จำได้แล้ว / เข้าใจแล้ว</span>
              </button>

              <button
                type="button"
                disabled={fcIndex === flashcardsData.length - 1}
                onClick={() => {
                  stopSpeech();
                  playClickSound();
                  setFcIndex((prev) => Math.min(flashcardsData.length - 1, prev + 1));
                  setFcFlipped(false);
                }}
                className={`rounded-full px-5 py-3 text-sm font-semibold inline-flex items-center justify-center gap-1.5 border transition ${
                  fcIndex === flashcardsData.length - 1
                    ? 'bg-slate-100 border-transparent text-slate-400 cursor-not-allowed'
                    : 'bg-white border-black/[0.08] text-[#1d1d1f] hover:bg-slate-50 cursor-pointer'
                }`}
              >
                <span>ถัดไป</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}

        {/* ================= 4. LESSON (CUMULATIVE INLINE CHECKPOINT) ================= */}
        {screen === 'lesson' && (
          <div className="space-y-6">
            {visibleStages.map((stage, idx) => {
              const isLatest = idx === revealedIndex;

              return (
                <motion.section
                  key={stage.id}
                  ref={(el) => {
                    stageRefs.current[stage.id] = el;
                  }}
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                  className={`scroll-mt-24 rounded-3xl bg-white border transition-all duration-300 ${
                    isLatest
                      ? 'border-black/[0.08] shadow-[0_12px_36px_rgba(0,0,0,0.06)]'
                      : 'border-black/[0.05] shadow-[0_2px_10px_rgba(0,0,0,0.02)] opacity-90'
                  } p-6 sm:p-8 space-y-6`}
                >
                  {/* ---------- STAGE TYPE: OBJECTIVES (K-P-A ครบ 3 ข้อ) ---------- */}
                  {stage.type === 'objectives' && (
                    <>
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1">
                          <p className="text-xs font-semibold text-[#0071e3]">
                            {stage.badge}
                          </p>
                          <h2 className="text-xl sm:text-2xl font-bold text-[#1d1d1f] leading-snug">
                            {stage.title}
                          </h2>
                          <p className="text-xs sm:text-sm text-[#6e6e73]">
                            จุดประสงค์การเรียนรู้ครบทั้ง 3 ด้าน (K - P - A)
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => speakText(stage.audioText)}
                          className="w-10 h-10 rounded-full bg-[#f5f5f7] hover:bg-[#e8e8ed] text-[#0071e3] flex items-center justify-center shrink-0 transition cursor-pointer"
                          title="ฟังเสียงอ่านจุดประสงค์การเรียนรู้"
                          aria-label="ฟังเสียงอ่านจุดประสงค์การเรียนรู้"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="space-y-3">
                        {learningObjectives.map((obj, oIdx) => (
                          <div
                            key={obj.code}
                            className={`rounded-2xl border ${obj.accentBorder} ${obj.accentBg} p-4 sm:p-5 flex items-start gap-4`}
                          >
                            <div
                              className={`w-10 h-10 rounded-xl bg-white border ${obj.accentBorder} flex items-center justify-center font-extrabold text-base ${obj.accentText} shrink-0 shadow-2xs`}
                            >
                              {obj.code}
                            </div>
                            <div className="space-y-1 min-w-0">
                              <p className={`text-xs sm:text-sm font-bold ${obj.accentText}`}>
                                {oIdx + 1}. {obj.code} ({obj.label} - {obj.thaiLabel})
                              </p>
                              <p className="text-sm text-[#1d1d1f] leading-relaxed">
                                {obj.description}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>

                      {isLatest && (
                        <div className="pt-2 flex justify-end">
                          <button
                            type="button"
                            onClick={revealNextStage}
                            className="rounded-full bg-[#0071e3] hover:bg-[#0077ed] active:scale-[0.99] text-white font-semibold py-3 px-8 text-sm sm:text-base shadow-[0_6px_18px_rgba(0,113,227,0.24)] transition inline-flex items-center gap-2 cursor-pointer"
                          >
                            <span>ถัดไป</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  {/* ---------- STAGE TYPE: ACTIVITY INTRO ---------- */}
                  {stage.type === 'activity_intro' && (
                    <>
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1">
                          <p className="text-xs font-semibold text-[#0071e3]">
                            {stage.badge}
                          </p>
                          <h2 className="text-xl sm:text-2xl font-bold text-[#1d1d1f]">
                            {stage.title}
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => speakText(stage.audioText)}
                          className="w-10 h-10 rounded-full bg-[#f5f5f7] hover:bg-[#e8e8ed] text-[#0071e3] flex items-center justify-center shrink-0 transition cursor-pointer"
                          title="ฟังเสียงคำสั่ง"
                          aria-label="ฟังเสียงคำสั่ง"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="rounded-2xl bg-[#f5f5f7] border border-black/[0.06] p-5 text-sm sm:text-base text-[#1d1d1f] leading-relaxed">
                        <span className="font-semibold text-[#0071e3]">คำสั่ง: </span>
                        {stage.instruction}
                      </div>

                      {isLatest && (
                        <div className="pt-2 flex justify-end">
                          <button
                            type="button"
                            onClick={revealNextStage}
                            className="rounded-full bg-[#0071e3] hover:bg-[#0077ed] active:scale-[0.99] text-white font-semibold py-3 px-7 text-sm sm:text-base shadow-[0_6px_18px_rgba(0,113,227,0.24)] transition inline-flex items-center gap-2 cursor-pointer"
                          >
                            <span>{stage.buttonLabel}</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  {/* ---------- STAGE TYPE: MEDIA SLIDE (IMAGE + HIDDEN AUTO-READ) ---------- */}
                  {stage.type === 'media' && (
                    <>
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs font-semibold text-[#6e6e73]">
                          {stage.badge}
                        </p>
                        <button
                          type="button"
                          onClick={() => speakText(stage.audioText)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#f5f5f7] hover:bg-[#e8e8ed] px-3.5 py-2 text-xs font-semibold text-[#0071e3] transition cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>ฟังเสียงบรรยายอีกครั้ง</span>
                        </button>
                      </div>

                      <DriveImage fileIdOrUrl={stage.driveFileId} alt={stage.imageAlt} />

                      {isLatest && (
                        <div className="pt-1 flex justify-end">
                          <button
                            type="button"
                            onClick={revealNextStage}
                            className="rounded-full bg-[#0071e3] hover:bg-[#0077ed] active:scale-[0.99] text-white font-semibold py-3 px-8 text-sm sm:text-base shadow-[0_6px_18px_rgba(0,113,227,0.24)] transition inline-flex items-center gap-2 cursor-pointer"
                          >
                            <span>ถัดไป</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  {/* ---------- STAGE TYPE: INLINE CHECKPOINT QUESTION ---------- */}
                  {stage.type === 'question' && (() => {
                    const options = stageOptionsMap[stage.id] ?? stage.options;
                    const ansState = checkpointAnswers[stage.id];
                    const isAnswered = Boolean(ansState?.answered);
                    const isCorrect = Boolean(ansState?.isCorrect);

                    return (
                      <>
                        <div className="flex items-start justify-between gap-4">
                          <div className="space-y-1.5">
                            <p className="text-xs font-semibold text-[#0071e3]">
                              {stage.badge}
                            </p>
                            <h3 className="text-lg sm:text-xl font-bold text-[#1d1d1f] leading-snug">
                              {stage.question}
                            </h3>
                            {stage.multiSelect && (
                              <p className="text-xs text-[#6e6e73]">
                                ต้องเลือกคำตอบที่ถูกต้องทั้ง 2 ข้อ แล้วกด “ตรวจคำตอบ”
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => speakText(stage.audioText)}
                            className="w-10 h-10 rounded-full bg-[#f5f5f7] hover:bg-[#e8e8ed] text-[#0071e3] flex items-center justify-center shrink-0 transition cursor-pointer"
                            title="ฟังเสียงอ่านคำถาม"
                            aria-label="ฟังเสียงอ่านคำถาม"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="space-y-2.5">
                          {options.map((opt) => {
                            const isSelected = stage.multiSelect
                              ? (ansState?.selectedMulti ?? []).includes(opt)
                              : ansState?.selectedSingle === opt;

                            const isCorrectOpt = stage.multiSelect
                              ? stage.correctAnswers.includes(opt)
                              : opt === stage.correctAnswer;

                            let cardClasses =
                              'bg-[#fbfbfd] border-black/[0.08] text-[#1d1d1f] hover:border-[#0071e3]/60 hover:bg-white';

                            if (isAnswered) {
                              if (isCorrectOpt) {
                                cardClasses =
                                  'bg-emerald-50 border-emerald-500 text-emerald-950 font-semibold';
                              } else if (isSelected && !isCorrectOpt) {
                                cardClasses =
                                  'bg-rose-50 border-rose-400 text-rose-950';
                              } else {
                                cardClasses =
                                  'bg-[#fbfbfd] border-black/[0.05] text-[#86868b]';
                              }
                            } else if (isSelected) {
                              cardClasses =
                                'bg-[#0071e3]/[0.06] border-[#0071e3] text-[#1d1d1f] font-medium';
                            }

                            return (
                              <div key={opt} className="flex items-stretch gap-2">
                                <button
                                  type="button"
                                  disabled={isAnswered}
                                  onClick={() => {
                                    if (stage.multiSelect) {
                                      handleToggleMultiOption(stage.id, opt);
                                    } else {
                                      handleSingleCheckpointAnswer(stage, opt);
                                    }
                                  }}
                                  className={`flex-1 rounded-2xl border-[1.5px] px-4 py-3.5 text-left text-sm sm:text-[15px] leading-relaxed transition flex items-center justify-between gap-3 ${cardClasses} ${
                                    isAnswered ? 'cursor-default' : 'cursor-pointer'
                                  }`}
                                >
                                  <div className="flex items-start gap-3">
                                    {stage.multiSelect && (
                                      <span className="mt-0.5 shrink-0">
                                        {isSelected ? (
                                          <CheckSquare className="w-4 h-4 text-[#0071e3]" />
                                        ) : (
                                          <Square className="w-4 h-4 text-[#86868b]" />
                                        )}
                                      </span>
                                    )}
                                    <span>{opt}</span>
                                  </div>

                                  {isAnswered && isCorrectOpt && (
                                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                                  )}
                                  {isAnswered && isSelected && !isCorrectOpt && (
                                    <XCircle className="w-5 h-5 text-rose-500 shrink-0" />
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => speakText(opt)}
                                  className="w-11 rounded-2xl border border-black/[0.08] bg-[#f5f5f7] hover:bg-[#e8e8ed] text-[#424245] flex items-center justify-center shrink-0 transition cursor-pointer"
                                  title="ฟังเสียงอ่านตัวเลือกนี้"
                                  aria-label={`ฟังเสียงตัวเลือก ${opt}`}
                                >
                                  <Volume2 className="w-4 h-4" />
                                </button>
                              </div>
                            );
                          })}
                        </div>

                        {/* Multi-select submit button */}
                        {stage.multiSelect && !isAnswered && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              disabled={(ansState?.selectedMulti?.length ?? 0) === 0}
                              onClick={() => handleSubmitMultiCheckpoint(stage)}
                              className={`rounded-full px-7 py-2.5 text-sm font-semibold transition ${
                                (ansState?.selectedMulti?.length ?? 0) > 0
                                  ? 'bg-[#1d1d1f] hover:bg-black text-white cursor-pointer'
                                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                              }`}
                            >
                              ตรวจคำตอบ (เลือกแล้ว {ansState?.selectedMulti?.length ?? 0} ข้อ)
                            </button>
                          </div>
                        )}

                        {/* Instant feedback banner */}
                        {isAnswered && (
                          <motion.div
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            className={`rounded-2xl border px-4 py-3.5 text-sm leading-relaxed space-y-1 ${
                              isCorrect
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                : 'bg-amber-50 border-amber-200 text-amber-950'
                            }`}
                          >
                            <p className="font-bold flex items-center gap-1.5">
                              {isCorrect ? (
                                <>
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                  <span>ถูกต้อง! เก่งมากครับ</span>
                                </>
                              ) : (
                                <>
                                  <AlertCircle className="w-4 h-4 text-amber-600" />
                                  <span>ยังไม่ถูกต้อง</span>
                                </>
                              )}
                            </p>
                            {!isCorrect && (
                              <p className="text-xs sm:text-sm text-amber-900/90">
                                <strong>เฉลย: </strong>
                                {stage.multiSelect
                                  ? stage.correctAnswers.join(' และ ')
                                  : stage.correctAnswer}
                              </p>
                            )}
                          </motion.div>
                        )}

                        {/* Action bar: ALWAYS unlock "ถัดไป" once answered (even if wrong!) */}
                        {isLatest && isAnswered && (
                          <div className="pt-1 flex flex-wrap items-center justify-end gap-2.5">
                            {!isCorrect && (
                              <button
                                type="button"
                                onClick={() => handleRetryCheckpoint(stage.id)}
                                className="rounded-full border border-black/[0.1] bg-white hover:bg-slate-50 text-[#1d1d1f] font-semibold py-3 px-5 text-sm transition inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>ลองตอบอีกครั้ง</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={revealNextStage}
                              className="rounded-full bg-[#0071e3] hover:bg-[#0077ed] active:scale-[0.99] text-white font-semibold py-3 px-8 text-sm sm:text-base shadow-[0_6px_18px_rgba(0,113,227,0.24)] transition inline-flex items-center gap-2 cursor-pointer"
                            >
                              <span>ถัดไป</span>
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </>
                    );
                  })()}

                  {/* ---------- STAGE TYPE: PROS & CONS 3 TABS ---------- */}
                  {stage.type === 'pros_cons' && (() => {
                    const activeTab = prosConsTabs[prosConsTabIndex];
                    return (
                      <>
                        <div className="flex items-start justify-between gap-4">
                          <div className="space-y-1">
                            <p className="text-xs font-semibold text-[#0071e3]">
                              {stage.badge}
                            </p>
                            <h2 className="text-2xl sm:text-3xl font-bold text-[#1d1d1f] tracking-tight">
                              {stage.title}
                            </h2>
                            <p className="text-xs sm:text-sm text-[#6e6e73]">
                              เลือกดูข้อดีและข้อเสียของแต่ละระบบเศรษฐกิจจากแท็บด้านล่าง
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => speakText(stage.audioText)}
                            className="w-10 h-10 rounded-full bg-[#f5f5f7] hover:bg-[#e8e8ed] text-[#0071e3] flex items-center justify-center shrink-0 transition cursor-pointer"
                            title="ฟังเสียงแนะนำ"
                            aria-label="ฟังเสียงแนะนำ"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Apple-style Segmented Control */}
                        <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#f5f5f7] p-1.5">
                          {prosConsTabs.map((tab, tIdx) => {
                            const selected = tIdx === prosConsTabIndex;
                            return (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => {
                                  stopSpeech();
                                  playClickSound();
                                  setProsConsTabIndex(tIdx);
                                }}
                                className={`rounded-xl py-2.5 px-2 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                                  selected
                                    ? 'bg-white text-[#1d1d1f] shadow-xs'
                                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                                }`}
                              >
                                {tab.shortTitle}
                              </button>
                            );
                          })}
                        </div>

                        <AnimatePresence mode="wait">
                          <motion.div
                            key={activeTab.id}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.22 }}
                            className="space-y-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#f5f5f7] px-4 py-3.5">
                              <div>
                                <h3 className="text-base sm:text-lg font-bold text-[#1d1d1f]">
                                  {activeTab.fullTitle}
                                </h3>
                                <p className="text-xs text-[#6e6e73]">{activeTab.subtitle}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => speakText(activeTab.audioText)}
                                className="inline-flex items-center gap-1.5 rounded-full bg-white border border-black/[0.08] px-4 py-2 text-xs font-semibold text-[#0071e3] hover:bg-slate-50 transition cursor-pointer"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                                <span>ฟังรายละเอียด</span>
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200/70 p-5 space-y-3">
                                <h4 className="text-sm font-bold text-emerald-800 flex items-center gap-1.5">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                  <span>ข้อดี</span>
                                </h4>
                                <ul className="space-y-2 text-sm text-[#1d1d1f] leading-relaxed list-disc pl-4 marker:text-emerald-600">
                                  {activeTab.pros.map((item) => (
                                    <li key={item}>{item}</li>
                                  ))}
                                </ul>
                              </div>

                              <div className="rounded-2xl bg-rose-50/70 border border-rose-200/70 p-5 space-y-3">
                                <h4 className="text-sm font-bold text-rose-800 flex items-center gap-1.5">
                                  <AlertCircle className="w-4 h-4 text-rose-500" />
                                  <span>ข้อเสีย</span>
                                </h4>
                                <ul className="space-y-2 text-sm text-[#1d1d1f] leading-relaxed list-disc pl-4 marker:text-rose-500">
                                  {activeTab.cons.map((item) => (
                                    <li key={item}>{item}</li>
                                  ))}
                                </ul>
                              </div>
                            </div>
                          </motion.div>
                        </AnimatePresence>

                        <div className="pt-4 border-t border-black/[0.06] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                          <p className="text-xs text-[#6e6e73]">
                            จบบทเรียนแล้ว กด “ถัดไป” เพื่อเข้าสู่แบบทดสอบ Quiz 10 ข้อ
                          </p>
                          <button
                            type="button"
                            onClick={startQuiz}
                            className="rounded-full bg-[#0071e3] hover:bg-[#0077ed] active:scale-[0.99] text-white font-semibold py-3.5 px-8 text-sm sm:text-base shadow-[0_8px_24px_rgba(0,113,227,0.3)] transition inline-flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <span>ถัดไป: ทำแบบทดสอบ (Quiz)</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </div>
                      </>
                    );
                  })()}
                </motion.section>
              );
            })}
          </div>
        )}

        {/* ================= 5. FINAL QUIZ (10 QUESTIONS) ================= */}
        {screen === 'quiz' && quizQuestions[quizIndex] && (() => {
          const currentQ = quizQuestions[quizIndex];
          const isCurrentCorrect = quizSelected === currentQ.correctAnswer;

          return (
            <motion.div
              key={`quiz-${currentQ.id}-${quizIndex}`}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="bg-white rounded-3xl border border-black/[0.06] shadow-[0_12px_36px_rgba(0,0,0,0.05)] p-6 sm:p-10 space-y-6"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <span className="text-[#0071e3]">
                      แบบทดสอบ ข้อที่ {quizIndex + 1} / {quizQuestions.length}
                    </span>
                    <span className="text-[#86868b]">•</span>
                    <span className="text-[#6e6e73]">
                      วัดผลด้าน {currentQ.objectiveTag}
                    </span>
                  </div>
                  <h2 className="text-lg sm:text-2xl font-bold text-[#1d1d1f] leading-snug">
                    {currentQ.question}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => speakText(currentQ.question)}
                  className="w-10 h-10 rounded-full bg-[#f5f5f7] hover:bg-[#e8e8ed] text-[#0071e3] flex items-center justify-center shrink-0 transition cursor-pointer"
                  title="ฟังเสียงอ่านโจทย์"
                  aria-label="ฟังเสียงอ่านโจทย์"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                {currentQ.options.map((opt) => {
                  const isSelected = quizSelected === opt;
                  const isCorrectOpt = opt === currentQ.correctAnswer;

                  let style =
                    'bg-[#fbfbfd] border-black/[0.08] text-[#1d1d1f] hover:border-[#0071e3]/60 hover:bg-white';

                  if (quizAnswered) {
                    if (isCorrectOpt) {
                      style =
                        'bg-emerald-50 border-emerald-500 text-emerald-950 font-semibold';
                    } else if (isSelected && !isCorrectOpt) {
                      style = 'bg-rose-50 border-rose-400 text-rose-950';
                    } else {
                      style = 'bg-[#fbfbfd] border-black/[0.05] text-[#86868b]';
                    }
                  }

                  return (
                    <div key={opt} className="flex items-stretch gap-2">
                      <button
                        type="button"
                        disabled={quizAnswered}
                        onClick={() => handleQuizSelect(opt)}
                        className={`flex-1 rounded-2xl border-[1.5px] px-4 py-4 text-left text-sm sm:text-base leading-relaxed transition flex items-center justify-between gap-3 ${style} ${
                          quizAnswered ? 'cursor-default' : 'cursor-pointer'
                        }`}
                      >
                        <span>{opt}</span>
                        {quizAnswered && isCorrectOpt && (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                        )}
                        {quizAnswered && isSelected && !isCorrectOpt && (
                          <XCircle className="w-5 h-5 text-rose-500 shrink-0" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => speakText(opt)}
                        className="w-11 rounded-2xl border border-black/[0.08] bg-[#f5f5f7] hover:bg-[#e8e8ed] text-[#424245] flex items-center justify-center shrink-0 transition cursor-pointer"
                        title="ฟังเสียงอ่านตัวเลือก"
                        aria-label={`ฟังเสียงตัวเลือก ${opt}`}
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {quizAnswered && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`rounded-2xl border p-5 space-y-2 ${
                    isCurrentCorrect
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      : 'bg-amber-50 border-amber-200 text-amber-950'
                  }`}
                >
                  <p className="text-sm sm:text-base font-bold flex items-center gap-2">
                    {isCurrentCorrect ? (
                      <>
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                        <span>ตอบถูกต้อง!</span>
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-5 h-5 text-amber-600" />
                        <span>ยังไม่ถูกต้อง</span>
                      </>
                    )}
                  </p>
                  {!isCurrentCorrect && (
                    <p className="text-xs sm:text-sm">
                      <strong>เฉลย: </strong>
                      {currentQ.correctAnswer}
                    </p>
                  )}
                  <p className="text-xs sm:text-sm leading-relaxed opacity-90">
                    <strong>คำอธิบาย: </strong>
                    {currentQ.explanation}
                  </p>
                </motion.div>
              )}

              {quizAnswered && (
                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={handleQuizNext}
                    className="rounded-full bg-[#0071e3] hover:bg-[#0077ed] active:scale-[0.99] text-white font-semibold py-3.5 px-8 text-sm sm:text-base shadow-[0_6px_20px_rgba(0,113,227,0.28)] transition inline-flex items-center gap-2 cursor-pointer"
                  >
                    <span>
                      {quizIndex + 1 < quizQuestions.length
                        ? 'ถัดไป'
                        : 'ดูการ์ดสรุปคะแนน'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </motion.div>
          );
        })()}

        {/* ================= 6. SUMMARY SCORE CARD ================= */}
        {screen === 'summary' && (() => {
          const remark = getScoreRemark(quizScore, quizQuestions.length);
          const completedDate = new Date().toLocaleDateString('th-TH', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          });

          return (
            <motion.div
              key="summary"
              initial={{ opacity: 0, scale: 0.98, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-6"
            >
              <div className="text-center space-y-2">
                <p className="text-xs font-semibold uppercase tracking-widest text-emerald-600">
                  เรียนจบบทเรียนเรียบร้อยแล้ว
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold text-[#1d1d1f]">
                  การ์ดสรุปคะแนน
                </h2>
              </div>

              {/* Screenshot-Ready Score Card */}
              <div className="max-w-lg mx-auto rounded-[28px] bg-[#1d1d1f] text-white p-7 sm:p-9 shadow-[0_24px_60px_rgba(0,0,0,0.18)] space-y-6 relative overflow-hidden">
                <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-[#0071e3]/25 blur-3xl pointer-events-none" />
                <div className="absolute -left-12 -bottom-12 w-44 h-44 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />

                <div className="relative flex items-center justify-between border-b border-white/10 pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center">
                      <Award className="w-5 h-5 text-amber-300" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-white">
                        วิชาสังคมศึกษา รหัส ส22103
                      </p>
                      <p className="text-[11px] text-white/60">ชั้นมัธยมศึกษาปีที่ 2</p>
                    </div>
                  </div>
                  <span className="text-[11px] font-medium text-white/60">
                    {completedDate}
                  </span>
                </div>

                <div className="relative text-center py-3 space-y-1">
                  <p className="text-xs text-white/60">คะแนนแบบทดสอบ</p>
                  <p className="text-5xl sm:text-6xl font-extrabold tracking-tight tabular-nums">
                    {quizScore}
                    <span className="text-2xl sm:text-3xl font-semibold text-white/50">
                      {' '}
                      / {quizQuestions.length}
                    </span>
                  </p>
                  <p className={`text-sm font-semibold pt-1 ${remark.tone}`}>
                    ระดับผลคะแนน: {remark.label}
                  </p>
                </div>

                <div className="relative rounded-2xl bg-white/[0.07] border border-white/10 p-4 space-y-2.5 text-sm">
                  <div className="flex justify-between gap-4">
                    <span className="text-white/60 shrink-0">ชื่อ - นามสกุล</span>
                    <span className="font-semibold text-right">{studentInfo.name}</span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-white/60 shrink-0">ชั้น / เลขที่</span>
                    <span className="font-semibold text-right">
                      {studentInfo.classRoom} • เลขที่ {studentInfo.number}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-white/60 shrink-0">เรื่องที่เรียน</span>
                    <span className="font-medium text-sky-200 text-right">
                      ระบบเศรษฐกิจ
                    </span>
                  </div>
                </div>
              </div>

              {/* Screenshot instruction */}
              <div className="max-w-lg mx-auto rounded-2xl bg-white border border-black/[0.06] p-4 sm:p-5 flex items-start gap-3 shadow-2xs">
                <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <Camera className="w-4 h-4" />
                </div>
                <p className="text-xs sm:text-sm text-[#424245] leading-relaxed">
                  <strong className="text-[#1d1d1f]">คำแนะนำ: </strong>
                  ให้นักเรียนถ่ายภาพหน้าจอ <strong>“การ์ดสรุปคะแนน”</strong> ด้านบน
                  ส่งให้คุณครูในระบบ <strong>D-Classroom</strong>
                </p>
              </div>

              {/* Action buttons */}
              <div className="max-w-lg mx-auto flex flex-col sm:flex-row gap-3 pt-1">
                <button
                  type="button"
                  onClick={startQuiz}
                  className="flex-1 rounded-full bg-[#0071e3] hover:bg-[#0077ed] text-white font-semibold py-3.5 px-6 text-sm shadow-[0_6px_18px_rgba(0,113,227,0.24)] transition inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>ทำแบบทดสอบอีกครั้ง</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopSpeech();
                    playClickSound();
                    setScreen('home');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="rounded-full bg-white border border-black/[0.08] hover:bg-slate-50 text-[#1d1d1f] font-semibold py-3.5 px-6 text-sm transition inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>กลับหน้าแรก</span>
                </button>
              </div>
            </motion.div>
          );
        })()}
      </main>
    </div>
  );
}
