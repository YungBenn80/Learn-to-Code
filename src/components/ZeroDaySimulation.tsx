import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Database,
  Globe,
  Pause,
  Play,
  RotateCcw,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Terminal,
  XCircle,
} from 'lucide-react';
import {
  ZERO_DAY_SCENARIOS,
  type ContainmentOption,
  type PatchOption,
  type SimulatedPacketTemplate,
  type ZeroDayScenario,
} from '../data/zeroDayScenarios';
import { useProgress } from '../context/ProgressContext';
import type { ActiveTutorContext } from './LessonPlayer';

type SimPhase = 'intercept' | 'contain' | 'patch' | 'verifying' | 'secured';

interface LivePacket {
  id: string;
  timestamp: string;
  latencyMs: number;
  template: SimulatedPacketTemplate;
  outcome: 'allowed' | 'leaked' | 'blocked_gw' | 'blocked_patch';
  statusCode: number;
  isVerificationProbe?: boolean;
}

const SPRING_SNAPPY = { type: 'spring' as const, stiffness: 420, damping: 26, mass: 0.75 };
const SPRING_BOUNCY = { type: 'spring' as const, stiffness: 340, damping: 18, mass: 0.8 };
const SPRING_CARD = { type: 'spring' as const, stiffness: 320, damping: 28, mass: 0.85 };

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function nowTimeStr(): string {
  const d = new Date();
  return [d.getHours(), d.getMinutes(), d.getSeconds()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

interface ZeroDaySimulationProps {
  initialScenarioId?: string;
  clearedIds: string[];
  onScenarioSecured: (scenarioId: string) => void;
  onExit: () => void;
  onContextChange?: (ctx: ActiveTutorContext) => void;
}

export function ZeroDaySimulation({
  initialScenarioId,
  clearedIds,
  onScenarioSecured,
  onExit,
  onContextChange,
}: ZeroDaySimulationProps) {
  const { reduceMotion } = useProgress();
  const [scenarioId, setScenarioId] = useState<string>(
    () => initialScenarioId || ZERO_DAY_SCENARIOS[0].id
  );

  const scenario: ZeroDayScenario = useMemo(
    () => ZERO_DAY_SCENARIOS.find((s) => s.id === scenarioId) ?? ZERO_DAY_SCENARIOS[0],
    [scenarioId]
  );

  const [phase, setPhase] = useState<SimPhase>('intercept');
  const [running, setRunning] = useState<boolean>(true);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [exposedRecords, setExposedRecords] = useState<number>(scenario.initialExposed);
  const [blockedCount, setBlockedCount] = useState<number>(0);
  const [allowedCount, setAllowedCount] = useState<number>(0);
  const [packets, setPackets] = useState<LivePacket[]>([]);
  const [selectedPacketId, setSelectedPacketId] = useState<string | null>(null);
  const [capturedPacket, setCapturedPacket] = useState<LivePacket | null>(null);
  const [interceptNotice, setInterceptNotice] = useState<{
    kind: 'info' | 'warn' | 'ok';
    text: string;
  } | null>(null);

  // Shuffled choices for Containment (Step 2) & Code Patch (Step 3)
  const [containmentOrder, setContainmentOrder] = useState<ContainmentOption[]>(() =>
    shuffleArray(scenario.containmentOptions)
  );
  const [selectedContainmentId, setSelectedContainmentId] = useState<string | null>(null);
  const [containmentFeedback, setContainmentFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const [patchOrder, setPatchOrder] = useState<PatchOption[]>(() =>
    shuffleArray(scenario.patchOptions)
  );
  const [selectedPatchId, setSelectedPatchId] = useState<string | null>(null);
  const [patchFeedback, setPatchFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [verifyProgress, setVerifyProgress] = useState<number>(0);
  const [copiedPrompt, setCopiedPrompt] = useState<boolean>(false);

  // Celebratory animation triggers
  const [stageBurstKey, setStageBurstKey] = useState<number>(0);
  const [grandBurstKey, setGrandBurstKey] = useState<number>(0);
  const [pulseSignal, setPulseSignal] = useState<{
    id: number;
    kind: 'allowed' | 'leaked' | 'blocked_gw' | 'blocked_patch';
  } | null>(null);

  const packetSeqRef = useRef<number>(100);
  const tickCountRef = useRef<number>(0);
  const phaseRef = useRef<SimPhase>(phase);
  phaseRef.current = phase;

  const clearedSet = useMemo(() => new Set(clearedIds), [clearedIds]);
  const clearedSetRef = useRef<Set<string>>(clearedSet);
  clearedSetRef.current = clearedSet;

  const makePacket = useCallback(
    (
      template: SimulatedPacketTemplate,
      activePhase: SimPhase,
      isVerificationProbe = false
    ): LivePacket => {
      packetSeqRef.current += 1;
      const id = `req_${packetSeqRef.current}`;
      const latencyMs = template.isExploit
        ? 24 + ((packetSeqRef.current * 13) % 42)
        : 14 + ((packetSeqRef.current * 7) % 28);

      let outcome: LivePacket['outcome'] = 'allowed';
      let statusCode = 200;

      if (template.isExploit) {
        if (activePhase === 'intercept' || activePhase === 'contain') {
          outcome = 'leaked';
          statusCode = 200;
        } else if (activePhase === 'patch') {
          outcome = 'blocked_gw';
          statusCode = 403;
        } else {
          outcome = 'blocked_patch';
          statusCode = 403;
        }
      }

      return {
        id,
        timestamp: nowTimeStr(),
        latencyMs,
        template,
        outcome,
        statusCode,
        isVerificationProbe,
      };
    },
    []
  );

  const resetSimulation = useCallback(
    (targetScenario: ZeroDayScenario, forceReplay = false) => {
      tickCountRef.current = 0;
      const benigns = targetScenario.trafficPool.filter((t) => !t.isExploit);
      const exploits = targetScenario.trafficPool.filter((t) => t.isExploit);
      const isReviewingCleared = !forceReplay && clearedSetRef.current.has(targetScenario.id);
      const activePhase: SimPhase = isReviewingCleared ? 'secured' : 'intercept';

      const seed1 = makePacket(benigns[0] ?? targetScenario.trafficPool[0], activePhase);
      const seed2 = makePacket(exploits[0] ?? targetScenario.trafficPool[0], activePhase);
      const seed3 = makePacket(
        benigns[1] ?? benigns[0] ?? targetScenario.trafficPool[0],
        activePhase
      );

      setPhase(activePhase);
      setRunning(!isReviewingCleared);
      setElapsedSec(0);
      setExposedRecords(isReviewingCleared ? targetScenario.initialExposed : targetScenario.initialExposed);
      setBlockedCount(isReviewingCleared ? 3 : 0);
      setAllowedCount(2);
      setPackets([seed3, seed2, seed1]);
      setSelectedPacketId(seed2.id);
      setCapturedPacket(isReviewingCleared ? seed2 : null);
      setInterceptNotice(
        isReviewingCleared
          ? {
              kind: 'ok',
              text: 'Previously secured — reviewing your captured exploit, containment rule, and deployed code patch.',
            }
          : null
      );
      setContainmentOrder(shuffleArray(targetScenario.containmentOptions));
      const winningContainment = targetScenario.containmentOptions.find((o) => o.isCorrect) ?? null;
      setSelectedContainmentId(isReviewingCleared && winningContainment ? winningContainment.id : null);
      setContainmentFeedback(
        isReviewingCleared && winningContainment
          ? { ok: true, text: winningContainment.feedback }
          : null
      );
      setPatchOrder(shuffleArray(targetScenario.patchOptions));
      const winningPatch = targetScenario.patchOptions.find((o) => o.isCorrect) ?? null;
      setSelectedPatchId(isReviewingCleared && winningPatch ? winningPatch.id : null);
      setPatchFeedback(
        isReviewingCleared && winningPatch ? { ok: true, text: winningPatch.feedback } : null
      );
      setVerifyProgress(isReviewingCleared ? 3 : 0);
      setCopiedPrompt(false);
      setStageBurstKey(0);
      setPulseSignal({ id: packetSeqRef.current, kind: isReviewingCleared ? 'blocked_patch' : 'leaked' });
    },
    [makePacket]
  );

  // Initialize / reset whenever scenario changes
  useEffect(() => {
    resetSimulation(scenario, false);
  }, [scenario, resetSimulation]);

  // Emit a single simulated traffic packet
  const emitNextPacket = useCallback(() => {
    const currentPhase = phaseRef.current;
    if (currentPhase === 'verifying' || currentPhase === 'secured') return;

    tickCountRef.current += 1;
    const exploits = scenario.trafficPool.filter((t) => t.isExploit);
    const benigns = scenario.trafficPool.filter((t) => !t.isExploit);

    // Balanced realistic stream: an exploit probe arrives roughly every 2-3 requests
    const pickExploit = tickCountRef.current % 2 === 1;
    const pool = pickExploit && exploits.length > 0 ? exploits : benigns;
    const chosen = pool[tickCountRef.current % pool.length] ?? scenario.trafficPool[0];
    const nextPacket = makePacket(chosen, currentPhase);

    setPackets((prev) => [nextPacket, ...prev].slice(0, 14));
    setPulseSignal({ id: packetSeqRef.current, kind: nextPacket.outcome });

    if (nextPacket.outcome === 'leaked') {
      const dmg = nextPacket.template.damageRecords ?? 20;
      setExposedRecords((prev) => Math.min(scenario.maxExposureLimit, prev + dmg));
    } else if (nextPacket.outcome === 'blocked_gw' || nextPacket.outcome === 'blocked_patch') {
      setBlockedCount((prev) => prev + 1);
    } else {
      setAllowedCount((prev) => prev + 1);
    }
  }, [scenario, makePacket]);

  // Live traffic interval
  useEffect(() => {
    if (!running || phase === 'verifying' || phase === 'secured') return;
    const timer = window.setInterval(() => {
      emitNextPacket();
    }, 1850);
    return () => window.clearInterval(timer);
  }, [running, phase, emitNextPacket]);

  // Elapsed incident timer
  useEffect(() => {
    if (!running || phase === 'secured') return;
    const timer = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, phase]);

  // Live verification wave after deploying code hotfix
  useEffect(() => {
    if (phase !== 'verifying') return;
    const exploits = scenario.trafficPool.filter((t) => t.isExploit);
    const timers: number[] = [];

    for (let step = 1; step <= 3; step++) {
      const t = window.setTimeout(() => {
        const probeTemplate = exploits[(step - 1) % exploits.length] ?? scenario.trafficPool[0];
        const probePacket = makePacket(probeTemplate, 'verifying', true);
        setPackets((prev) => [probePacket, ...prev].slice(0, 14));
        setBlockedCount((prev) => prev + 1);
        setVerifyProgress(step);
        setPulseSignal({ id: packetSeqRef.current, kind: 'blocked_patch' });

        if (step === 3) {
          const finishTimer = window.setTimeout(() => {
            setPhase('secured');
            setGrandBurstKey((k) => k + 1);
            onScenarioSecured(scenario.id);
          }, 420);
          timers.push(finishTimer);
        }
      }, step * 440);
      timers.push(t);
    }

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [phase, scenario, makePacket, onScenarioSecured]);

  // Sync context with AI Tutor drawer
  useEffect(() => {
    if (!onContextChange) return;
    onContextChange({
      lessonTitle: `Zero-Day Simulation · ${scenario.title}`,
      courseName: `Live Incident Response (${scenario.endpoint})`,
      stepType: 'zero-day-simulation',
      stepPrompt:
        phase === 'intercept'
          ? scenario.symptomClue
          : phase === 'contain'
            ? scenario.containmentPrompt
            : scenario.patchPrompt,
      userCode: scenario.vulnerableCode,
      lastError: `Active phase: ${phase}. Exposed records: ${exposedRecords}.`,
    });
  }, [scenario, phase, exposedRecords, onContextChange]);

  const selectedPacket = useMemo(
    () => packets.find((p) => p.id === selectedPacketId) ?? packets[0] ?? null,
    [packets, selectedPacketId]
  );

  const handleInterceptSelected = () => {
    if (!selectedPacket || phase !== 'intercept') return;
    if (selectedPacket.template.isExploit) {
      setCapturedPacket(selectedPacket);
      setInterceptNotice({
        kind: 'ok',
        text: `Exploit captured (${selectedPacket.id}) — now apply an emergency containment rule to stop live data exposure.`,
      });
      setStageBurstKey((k) => k + 1);
      setPhase('contain');
    } else {
      setInterceptNotice({
        kind: 'warn',
        text:
          selectedPacket.template.benignNote ||
          'That request is normal customer traffic. Inspect a request targeting the vulnerable route with an unexpected payload.',
      });
    }
  };

  const handleApplyContainment = (option: ContainmentOption) => {
    if (phase !== 'contain') return;
    setSelectedContainmentId(option.id);
    if (option.isCorrect) {
      setContainmentFeedback({ ok: true, text: option.feedback });
      setStageBurstKey((k) => k + 1);
      setPhase('patch');
    } else {
      setContainmentFeedback({ ok: false, text: option.feedback });
    }
  };

  const handleDeployHotfix = () => {
    if (phase !== 'patch' || !selectedPatchId) return;
    const chosen = patchOrder.find((p) => p.id === selectedPatchId);
    if (!chosen) return;
    if (chosen.isCorrect) {
      setPatchFeedback({ ok: true, text: chosen.feedback });
      setVerifyProgress(0);
      setPhase('verifying');
    } else {
      setPatchFeedback({ ok: false, text: chosen.feedback });
    }
  };

  const handleCopyPrompt = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      setCopiedPrompt(false);
    }
  };

  const exposurePct = Math.min(
    100,
    Math.round((exposedRecords / scenario.maxExposureLimit) * 100)
  );
  const breachExceeded = exposedRecords >= scenario.maxExposureLimit && phase !== 'secured';

  const stageStepNumber =
    phase === 'intercept' ? 1 : phase === 'contain' ? 2 : phase === 'patch' ? 3 : 4;

  const statusMeta =
    phase === 'secured'
      ? { label: 'Hardened & Verified', tone: 'text-[var(--green-dark)]', icon: ShieldCheck }
      : phase === 'verifying'
        ? { label: 'Verifying Hotfix', tone: 'text-sky-600 dark:text-sky-400', icon: Shield }
        : phase === 'patch'
          ? { label: 'Contained at Gateway', tone: 'text-amber-600 dark:text-amber-400', icon: Shield }
          : { label: 'Active Zero-Day Breach', tone: 'text-[var(--danger)]', icon: ShieldAlert };

  const StatusIcon = statusMeta.icon;
  const nextScenario =
    ZERO_DAY_SCENARIOS.find((s) => s.id !== scenario.id && !clearedSet.has(s.id)) ??
    ZERO_DAY_SCENARIOS[(ZERO_DAY_SCENARIOS.findIndex((s) => s.id === scenario.id) + 1) % ZERO_DAY_SCENARIOS.length];

  return (
    <div className="max-w-6xl mx-auto px-5 lg:px-8 py-6 space-y-5">
      {/* Top Bar: Back + Scenario Selector + Playback Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onExit}
            className="btn-flat text-xs px-3 py-2 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Security Hub
          </button>

          {/* Segmented Incident Switcher */}
          <div
            role="tablist"
            aria-label="Zero-day simulation incidents"
            className="inline-flex items-center p-1 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] gap-1 overflow-x-auto max-w-full"
          >
            {ZERO_DAY_SCENARIOS.map((sc, idx) => {
              const active = sc.id === scenario.id;
              const isDone = clearedSet.has(sc.id);
              return (
                <button
                  key={sc.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setScenarioId(sc.id)}
                  className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                    active ? 'text-[var(--ink)]' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="zeroDayScenarioTab"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-lg bg-[var(--surface)] border border-[var(--line)] shadow-xs"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    {isDone && <Check className="w-3 h-3 text-[var(--green-dark)] stroke-[2.75]" />}
                    <span>
                      0{idx + 1}. {sc.category.split(' ')[0]}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Simulation Playback Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {phase !== 'secured' && phase !== 'verifying' && (
            <>
              <button
                type="button"
                onClick={() => setRunning((r) => !r)}
                className="btn-flat text-xs px-3 py-2 whitespace-nowrap shrink-0"
              >
                {running ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    Pause traffic
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Resume traffic
                  </>
                )}
              </button>
              {!running && (
                <button
                  type="button"
                  onClick={emitNextPacket}
                  className="btn-flat text-xs px-3 py-2 whitespace-nowrap shrink-0"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  Next packet
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => resetSimulation(scenario, true)}
            className="btn-flat text-xs px-3 py-2 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Incident Overview & Live API Request Pipeline */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SPRING_CARD}
        className="surface-card rounded-2xl p-5 lg:p-6 space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            {/* Clean Unboxed Metadata Line */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)] tabular-nums">
              <span className={`inline-flex items-center gap-1.5 font-semibold ${statusMeta.tone}`}>
                <StatusIcon className="w-3.5 h-3.5" />
                {statusMeta.label}
              </span>
              <span aria-hidden="true">·</span>
              <span>{scenario.category}</span>
              <span aria-hidden="true">·</span>
              <span className="font-code text-[var(--ink)]">{scenario.endpoint}</span>
            </div>

            <h1 className="text-xl lg:text-2xl font-bold text-[var(--ink)] tracking-tight">
              {scenario.title}
            </h1>
            <p className="text-sm text-[var(--dim)] max-w-2xl leading-relaxed">
              {scenario.alertSummary}
            </p>
          </div>

          {/* Live Numeric Telemetry Strip (Tabular Numerals) */}
          <div className="grid grid-cols-3 gap-3 shrink-0 tabular-nums">
            <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--line)] px-3.5 py-2.5 min-w-[96px]">
              <div className="text-[11px] text-[var(--muted)]">Elapsed</div>
              <div className="text-base font-code font-bold text-[var(--ink)] mt-0.5">
                {formatClock(elapsedSec)}
              </div>
            </div>

            <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--line)] px-3.5 py-2.5 min-w-[116px]">
              <div className="text-[11px] text-[var(--muted)]">Records exposed</div>
              <div
                className={`text-base font-code font-bold mt-0.5 ${
                  phase === 'secured'
                    ? 'text-[var(--green-dark)]'
                    : exposurePct >= 75
                      ? 'text-[var(--danger)]'
                      : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {exposedRecords}
                <span className="text-xs font-normal text-[var(--muted)]">
                  /{scenario.maxExposureLimit}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--line)] px-3.5 py-2.5 min-w-[100px]">
              <div className="text-[11px] text-[var(--muted)]">Blocked</div>
              <motion.div
                key={`blk-${blockedCount}`}
                initial={{ scale: 1.18 }}
                animate={{ scale: 1 }}
                transition={SPRING_BOUNCY}
                className="text-base font-code font-bold text-[var(--green-dark)] mt-0.5"
              >
                {blockedCount}
              </motion.div>
            </div>
          </div>
        </div>

        {/* Live Data Exposure Meter & 3-Stage Response Stepper */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center pt-1">
          <div className="lg:col-span-5 space-y-1.5">
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span className="font-medium text-[var(--dim)]">
                {phase === 'secured'
                  ? 'Breach neutralized — data protected'
                  : phase === 'patch'
                    ? 'Exposure halted by gateway rule'
                    : 'Live breach exposure level'}
              </span>
              <span className="font-code font-semibold text-[var(--ink)]">{exposurePct}%</span>
            </div>
            <div className="h-2 rounded-full bg-[var(--surface-subtle)] border border-[var(--line)] overflow-hidden">
              <motion.div
                animate={{ width: `${exposurePct}%` }}
                transition={SPRING_CARD}
                className={`h-full rounded-full ${
                  phase === 'secured'
                    ? 'bg-[var(--green)]'
                    : phase === 'patch'
                      ? 'bg-amber-500'
                      : 'bg-[var(--danger)]'
                }`}
              />
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-wrap items-center lg:justify-end gap-2 text-xs">
            {[
              { step: 1, label: '1. Intercept exploit' },
              { step: 2, label: '2. Contain at gateway' },
              { step: 3, label: '3. Patch API code' },
            ].map((item, idx) => {
              const done = stageStepNumber > item.step;
              const current = stageStepNumber === item.step;
              return (
                <React.Fragment key={item.step}>
                  <span
                    className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap ${
                      done
                        ? 'text-[var(--green-dark)]'
                        : current
                          ? 'text-[var(--pri-text)]'
                          : 'text-[var(--muted)]'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <span
                        className={`w-4 h-4 rounded-full text-[10px] font-code flex items-center justify-center border ${
                          current
                            ? 'border-[var(--pri)] bg-[var(--pri-soft)] text-[var(--pri-text)]'
                            : 'border-[var(--line-strong)] text-[var(--muted)]'
                        }`}
                      >
                        {item.step}
                      </span>
                    )}
                    {item.label}
                  </span>
                  {idx < 2 && (
                    <span aria-hidden="true" className="text-[var(--line-strong)]">
                      /
                    </span>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Interactive Request Pipeline Diagram */}
        <ApiTrafficDiagram
          phase={phase}
          pulseSignal={pulseSignal}
          reduceMotion={reduceMotion}
          allowedCount={allowedCount}
          blockedCount={blockedCount}
        />

        {breachExceeded && (
          <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="inline-flex items-center gap-2 font-semibold text-[var(--ink)]">
              <AlertTriangle className="w-4 h-4 text-[var(--danger)] shrink-0" />
              Exposure reached the breach threshold — you can finish practicing the fix or reset for a cleaner response time.
            </span>
            <button
              type="button"
              onClick={() => resetSimulation(scenario, true)}
              className="btn-flat text-xs px-3 py-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restart incident
            </button>
          </div>
        )}
      </motion.section>

      {/* Main Two-Zone Simulation Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT ZONE (7 cols): Live API Traffic Interceptor & Packet Inspector */}
        <section className="lg:col-span-7 surface-card rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--line)] bg-[var(--surface-2)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Activity className="w-4 h-4 text-[var(--pri)] shrink-0" />
              <h2 className="text-sm font-bold text-[var(--ink)] truncate">
                Live API traffic stream
              </h2>
            </div>
            <span className="text-xs text-[var(--muted)] font-code tabular-nums shrink-0">
              {phase === 'secured'
                ? 'Stream secured'
                : running
                  ? 'Streaming live'
                  : 'Paused'}
            </span>
          </div>

          {/* Scrolling Request Stream */}
          <div className="divide-y divide-[var(--line-subtle)] max-h-[300px] overflow-y-auto">
            <AnimatePresence initial={false}>
              {packets.map((pkt) => {
                const isSelected = selectedPacket?.id === pkt.id;
                const isCaptured = capturedPacket?.id === pkt.id;
                const outcomeInfo =
                  pkt.outcome === 'leaked'
                    ? { text: `${pkt.statusCode} Leaked`, cls: 'text-[var(--danger)] font-semibold' }
                    : pkt.outcome === 'blocked_gw'
                      ? {
                          text: `${pkt.statusCode} Blocked (GW)`,
                          cls: 'text-amber-600 dark:text-amber-400 font-semibold',
                        }
                      : pkt.outcome === 'blocked_patch'
                        ? {
                            text: `${pkt.statusCode} Hardened`,
                            cls: 'text-[var(--green-dark)] font-semibold',
                          }
                        : { text: `${pkt.statusCode} OK`, cls: 'text-[var(--muted)]' };

                return (
                  <motion.button
                    key={pkt.id}
                    type="button"
                    initial={reduceMotion ? false : { opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={SPRING_SNAPPY}
                    onClick={() => {
                      setSelectedPacketId(pkt.id);
                      if (phase === 'intercept') setInterceptNotice(null);
                    }}
                    className={`w-full px-4 py-2.5 text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-[var(--surface-hover)]'
                        : 'hover:bg-[var(--surface-hover)]/55'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-code text-[11px] font-bold text-[var(--ink)] w-11 shrink-0">
                        {pkt.template.method}
                      </span>
                      <div className="min-w-0">
                        <div className="font-code text-xs text-[var(--ink)] truncate">
                          {pkt.template.path}
                        </div>
                        <div className="text-[11px] text-[var(--muted)] truncate tabular-nums">
                          {pkt.timestamp} · {pkt.template.ip} · {pkt.latencyMs}ms
                          {isCaptured ? ' · Captured' : ''}
                          {pkt.isVerificationProbe ? ' · Verification probe' : ''}
                        </div>
                      </div>
                    </div>

                    <span className={`font-code text-[11px] tabular-nums shrink-0 ${outcomeInfo.cls}`}>
                      {outcomeInfo.text}
                    </span>
                  </motion.button>
                );
              })}
            </AnimatePresence>
          </div>

          {/* Selected Request Inspector */}
          {selectedPacket && (
            <div className="border-t border-[var(--line)] p-5 bg-[var(--surface-2)]/65 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-[var(--dim)] tabular-nums">
                  <strong className="font-semibold text-[var(--ink)]">Request inspector</strong>
                  <span aria-hidden="true" className="mx-1.5 text-[var(--muted)]">
                    ·
                  </span>
                  <span className="font-code">{selectedPacket.id}</span>
                  <span aria-hidden="true" className="mx-1.5 text-[var(--muted)]">
                    ·
                  </span>
                  <span className="font-code">{selectedPacket.template.userAgent}</span>
                </div>

                {phase === 'intercept' && (
                  <motion.button
                    type="button"
                    whileHover={{ y: -1, scale: 1.02 }}
                    whileTap={{ scale: 0.96 }}
                    transition={SPRING_SNAPPY}
                    onClick={handleInterceptSelected}
                    className="btn-primary text-xs px-3.5 py-2 whitespace-nowrap shrink-0"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Intercept request
                  </motion.button>
                )}
              </div>

              <div className="rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] p-3.5 space-y-2.5 font-code text-xs overflow-x-auto">
                <div className="text-[var(--ink)] font-semibold break-all">
                  {selectedPacket.template.method} {selectedPacket.template.path} HTTP/1.1
                </div>
                <div className="text-[var(--dim)] space-y-0.5">
                  {Object.entries(selectedPacket.template.headers).map(([k, v]) => (
                    <div key={k}>
                      <span className="text-[var(--muted)]">{k}:</span> {v}
                    </div>
                  ))}
                </div>
                {selectedPacket.template.body && (
                  <pre className="pt-2 border-t border-[var(--code-border)] text-[var(--ink)] m-0 overflow-x-auto leading-relaxed">
                    <code>{selectedPacket.template.body}</code>
                  </pre>
                )}
              </div>

              <AnimatePresence mode="wait">
                {interceptNotice && (
                  <motion.div
                    key={interceptNotice.text}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={SPRING_SNAPPY}
                    className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed flex items-start gap-2 ${
                      interceptNotice.kind === 'ok'
                        ? 'bg-[var(--green-soft)] border-[var(--green)]/40 text-[var(--ink)]'
                        : 'bg-amber-500/10 border-amber-500/35 text-[var(--ink)]'
                    }`}
                  >
                    {interceptNotice.kind === 'ok' ? (
                      <CheckCircle2 className="w-4 h-4 text-[var(--green-dark)] shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <span>{interceptNotice.text}</span>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </section>

        {/* RIGHT ZONE (5 cols): Active Response Deck & Live Hotfix Editor */}
        <section className="lg:col-span-5 surface-card relative overflow-hidden rounded-2xl p-5 lg:p-6 space-y-4">
          {/* Stage Milestone Mini Particle Burst */}
          {!reduceMotion && stageBurstKey > 0 && phase !== 'secured' && (
            <StageMilestoneBurst burstKey={stageBurstKey} />
          )}

          {/* Grand Celebratory Particle Burst on Secured */}
          {!reduceMotion && phase === 'secured' && (
            <ZeroDayCelebrationBurst burstKey={grandBurstKey} />
          )}

          <AnimatePresence mode="wait">
            {/* PHASE 1: INTERCEPT */}
            {phase === 'intercept' && (
              <motion.div
                key="deck-intercept"
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={SPRING_CARD}
                className="space-y-4"
              >
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-[var(--pri-text)]">
                    Step 1 of 3 · Intercept the zero-day
                  </div>
                  <h2 className="text-lg font-bold text-[var(--ink)] tracking-tight">
                    Spot the exploit in live traffic
                  </h2>
                  <p className="text-xs sm:text-[13px] text-[var(--dim)] leading-relaxed">
                    {scenario.symptomClue}
                  </p>
                </div>

                <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--line)] p-4 space-y-2.5 text-xs text-[var(--dim)] leading-relaxed">
                  <div className="font-semibold text-[var(--ink)]">How to intercept</div>
                  <ol className="list-decimal pl-4 space-y-1.5 m-0">
                    <li>Click any suspicious incoming request in the live stream on the left.</li>
                    <li>Inspect its path, headers, and JSON body in the inspector below it.</li>
                    <li>
                      Click <strong className="text-[var(--ink)]">Intercept request</strong> to lock
                      in the attacker signature (you can pause traffic anytime).
                    </li>
                  </ol>
                </div>

                {/* Preview of the vulnerable route under attack */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                    <span className="font-semibold text-[var(--ink)] inline-flex items-center gap-1.5">
                      <Code2 className="w-3.5 h-3.5 text-[var(--pri)]" />
                      Suspect handler
                    </span>
                    <span className="font-code">{scenario.vulnerableFileName}</span>
                  </div>
                  <pre className="p-3.5 rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] text-xs font-code text-[var(--ink)] overflow-x-auto m-0 leading-relaxed">
                    <code>{scenario.vulnerableCode}</code>
                  </pre>
                </div>
              </motion.div>
            )}

            {/* PHASE 2: EMERGENCY CONTAINMENT */}
            {phase === 'contain' && (
              <motion.div
                key="deck-contain"
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={SPRING_CARD}
                className="space-y-4"
              >
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                    Step 2 of 3 · Emergency containment
                  </div>
                  <h2 className="text-lg font-bold text-[var(--ink)] tracking-tight">
                    Stop the live breach at the gateway
                  </h2>
                  <p className="text-xs sm:text-[13px] text-[var(--dim)] leading-relaxed">
                    {scenario.containmentPrompt}
                  </p>
                </div>

                {capturedPacket && (
                  <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--line)] px-3.5 py-2.5 text-xs">
                    <div className="text-[var(--muted)]">Captured zero-day signature</div>
                    <div className="font-code text-[var(--ink)] font-semibold mt-0.5 break-all">
                      {capturedPacket.template.method} {capturedPacket.template.path}
                    </div>
                  </div>
                )}

                <div className="space-y-2.5">
                  {containmentOrder.map((opt, idx) => {
                    const isPicked = selectedContainmentId === opt.id;
                    const wrongPicked = isPicked && !opt.isCorrect;
                    return (
                      <motion.button
                        key={opt.id}
                        type="button"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ ...SPRING_CARD, delay: idx * 0.04 }}
                        whileHover={{ x: 3 }}
                        whileTap={{ scale: 0.985 }}
                        onClick={() => handleApplyContainment(opt)}
                        className={`w-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer space-y-1 ${
                          wrongPicked
                            ? 'bg-[var(--danger-soft)] border-[var(--danger)] animate-shake'
                            : 'bg-[var(--surface)] border-[var(--line)] hover:border-[var(--sky)] hover:bg-[var(--surface-hover)]'
                        }`}
                      >
                        <div className="text-xs sm:text-[13px] font-semibold text-[var(--ink)] leading-snug">
                          {opt.label}
                        </div>
                        <div className="text-[11.5px] text-[var(--muted)] leading-relaxed">
                          {opt.detail}
                        </div>
                      </motion.button>
                    );
                  })}
                </div>

                {containmentFeedback && !containmentFeedback.ok && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-3 text-xs text-[var(--ink)] flex items-start gap-2 leading-relaxed"
                  >
                    <XCircle className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5" />
                    <span>{containmentFeedback.text}</span>
                  </motion.div>
                )}
              </motion.div>
            )}

            {/* PHASE 3: LIVE CODE PATCH */}
            {phase === 'patch' && (
              <motion.div
                key="deck-patch"
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={SPRING_CARD}
                className="space-y-4"
              >
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-[var(--green-dark)]">
                    Step 3 of 3 · Deploy permanent code hotfix
                  </div>
                  <h2 className="text-lg font-bold text-[var(--ink)] tracking-tight">
                    Patch {scenario.vulnerableFileName}
                  </h2>
                  <p className="text-xs sm:text-[13px] text-[var(--dim)] leading-relaxed">
                    {scenario.patchPrompt}
                  </p>
                </div>

                {containmentFeedback?.ok && (
                  <div className="rounded-xl border border-[var(--green)]/35 bg-[var(--green-soft)] px-3.5 py-2.5 text-xs text-[var(--ink)] flex items-start gap-2">
                    <Shield className="w-4 h-4 text-[var(--green-dark)] shrink-0 mt-0.5" />
                    <span>{containmentFeedback.text}</span>
                  </div>
                )}

                <div className="space-y-2.5">
                  {patchOrder.map((opt, idx) => {
                    const isSelected = selectedPatchId === opt.id;
                    return (
                      <motion.button
                        key={opt.id}
                        type="button"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ ...SPRING_CARD, delay: idx * 0.04 }}
                        whileTap={{ scale: 0.99 }}
                        onClick={() => {
                          setSelectedPatchId(opt.id);
                          setPatchFeedback(null);
                        }}
                        className={`w-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer space-y-2 ${
                          isSelected
                            ? 'bg-[var(--pri-soft)]/50 border-[var(--pri)]'
                            : 'bg-[var(--surface)] border-[var(--line)] hover:border-[var(--sky)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs sm:text-[13px] font-semibold text-[var(--ink)] leading-snug">
                            {opt.label}
                          </span>
                          <span
                            className={`w-4 h-4 rounded-full border shrink-0 mt-0.5 flex items-center justify-center ${
                              isSelected
                                ? 'border-[var(--pri)] bg-[var(--pri)] text-white'
                                : 'border-[var(--line-strong)]'
                            }`}
                          >
                            {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </span>
                        </div>
                        <pre className="p-2.5 rounded-lg bg-[var(--code-bg)] border border-[var(--code-border)] text-[11px] font-code text-[var(--ink)] overflow-x-auto m-0 leading-relaxed">
                          <code>{opt.code}</code>
                        </pre>
                      </motion.button>
                    );
                  })}
                </div>

                {patchFeedback && !patchFeedback.ok && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-3 text-xs text-[var(--ink)] flex items-start gap-2 leading-relaxed"
                  >
                    <XCircle className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5" />
                    <span>{patchFeedback.text}</span>
                  </motion.div>
                )}

                <motion.button
                  type="button"
                  disabled={!selectedPatchId}
                  whileHover={selectedPatchId ? { y: -1.5, scale: 1.01 } : undefined}
                  whileTap={selectedPatchId ? { scale: 0.97 } : undefined}
                  transition={SPRING_SNAPPY}
                  onClick={handleDeployHotfix}
                  className="btn-primary w-full justify-center text-sm py-2.5 disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Deploy hotfix &amp; test against live exploits
                </motion.button>
              </motion.div>
            )}

            {/* PHASE 4: LIVE VERIFICATION WAVE */}
            {phase === 'verifying' && (
              <motion.div
                key="deck-verifying"
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={SPRING_CARD}
                className="py-10 text-center space-y-4"
              >
                <motion.div
                  animate={reduceMotion ? undefined : { scale: [1, 1.08, 1] }}
                  transition={{ repeat: Infinity, duration: 0.9 }}
                  className="w-14 h-14 mx-auto rounded-2xl bg-sky-500/15 border border-sky-500/35 text-sky-600 dark:text-sky-400 flex items-center justify-center"
                >
                  <Shield className="w-7 h-7" />
                </motion.div>
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-[var(--ink)]">
                    Deploying hotfix &amp; replaying exploit probes
                  </h2>
                  <p className="text-xs text-[var(--dim)] tabular-nums">
                    Verification probe {verifyProgress} of 3 neutralized
                  </p>
                </div>
                <div className="max-w-xs mx-auto h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                  <motion.div
                    animate={{ width: `${Math.max(12, Math.round((verifyProgress / 3) * 100))}%` }}
                    transition={SPRING_SNAPPY}
                    className="h-full rounded-full progress-fill-live"
                  />
                </div>
              </motion.div>
            )}

            {/* PHASE 5: ZERO-DAY NEUTRALIZED — CELEBRATORY POST-MORTEM */}
            {phase === 'secured' && (
              <motion.div
                key="deck-secured"
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={SPRING_BOUNCY}
                className="relative z-10 space-y-4"
              >
                <div className="flex flex-col items-center text-center space-y-2.5 pt-2">
                  <motion.button
                    type="button"
                    onClick={() => setGrandBurstKey((k) => k + 1)}
                    whileHover={{ scale: 1.09, rotate: [0, -4, 4, 0] }}
                    whileTap={{ scale: 0.92 }}
                    transition={SPRING_BOUNCY}
                    title="Tap to replay celebration"
                    aria-label="Replay celebratory particle burst"
                    className="relative w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 text-white shadow-[0_12px_28px_-8px_rgba(16,185,129,0.65)] flex items-center justify-center cursor-pointer"
                  >
                    <svg width="36" height="36" viewBox="0 0 44 44" fill="none" aria-hidden="true">
                      <motion.path
                        key={`zd-shield-${grandBurstKey}`}
                        d="M22 4L7 10.5V21C7 30.8 13.4 38.2 22 40.5C30.6 38.2 37 30.8 37 21V10.5L22 4Z"
                        stroke="rgba(255,255,255,0.92)"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        fill="rgba(255,255,255,0.14)"
                        initial={reduceMotion ? false : { pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.5 }}
                      />
                      <motion.path
                        key={`zd-check-${grandBurstKey}`}
                        d="M15.5 22.5L20 27L29 17.5"
                        stroke="#ffffff"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        initial={reduceMotion ? false : { pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ delay: 0.22, duration: 0.38 }}
                      />
                    </svg>
                  </motion.button>

                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-[var(--green-dark)] inline-flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      Zero-day neutralized in {formatClock(elapsedSec)}
                    </div>
                    <h2 className="text-xl font-bold text-[var(--ink)] tracking-tight">
                      API Hardened &amp; Verified
                    </h2>
                    <p className="text-xs text-[var(--dim)] leading-relaxed">
                      {scenario.postMortemTakeaway}
                    </p>
                  </div>
                </div>

                {/* Hardened Production Code */}
                <div className="rounded-xl overflow-hidden border border-[var(--green)]/35 bg-[var(--code-bg)]">
                  <div className="px-3.5 py-2 border-b border-[var(--green)]/25 bg-[var(--green-soft)] flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--green-dark)]">
                      Deployed hotfix
                    </span>
                    <span className="font-code text-[11px] text-[var(--green-dark)]">
                      {scenario.vulnerableFileName}
                    </span>
                  </div>
                  <pre className="p-3.5 text-[11.5px] leading-relaxed font-code text-[var(--ink)] overflow-x-auto m-0">
                    <code>{scenario.hardenedCode}</code>
                  </pre>
                </div>

                {/* AI Prevention Prompt */}
                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--pri-text)]">
                      <Terminal className="w-3.5 h-3.5" />
                      Prompt to give AI next time
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyPrompt(scenario.aiPreventionPrompt)}
                      className="btn-flat text-[11px] px-2.5 py-1"
                    >
                      {copiedPrompt ? (
                        <>
                          <Check className="w-3 h-3 text-[var(--green)]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-[var(--ink)] leading-relaxed m-0">
                    “{scenario.aiPreventionPrompt}”
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <motion.button
                    type="button"
                    whileHover={{ y: -1.5 }}
                    whileTap={{ scale: 0.97 }}
                    transition={SPRING_SNAPPY}
                    onClick={() => setScenarioId(nextScenario.id)}
                    className="btn-primary flex-1 justify-center text-xs py-2.5"
                  >
                    Next incident
                    <ArrowRight className="w-3.5 h-3.5" />
                  </motion.button>
                  <button
                    type="button"
                    onClick={() => resetSimulation(scenario, true)}
                    className="btn-flat text-xs px-3.5 py-2.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Replay
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </div>
    </div>
  );
}

/* ==================== INTERACTIVE API FLOW PIPELINE DIAGRAM ==================== */

function ApiTrafficDiagram({
  phase,
  pulseSignal,
  reduceMotion,
  allowedCount,
  blockedCount,
}: {
  phase: SimPhase;
  pulseSignal: { id: number; kind: 'allowed' | 'leaked' | 'blocked_gw' | 'blocked_patch' } | null;
  reduceMotion: boolean;
  allowedCount: number;
  blockedCount: number;
}) {
  const gatewayActive = phase === 'patch' || phase === 'verifying' || phase === 'secured';
  const handlerHardened = phase === 'verifying' || phase === 'secured';

  const nodes = [
    {
      id: 'client',
      label: 'Client & Probes',
      sub: `${allowedCount + blockedCount} reqs`,
      icon: Globe,
      stateCls: 'border-[var(--line-strong)] bg-[var(--surface)] text-[var(--ink)]',
    },
    {
      id: 'gateway',
      label: 'API Gateway',
      sub: gatewayActive ? 'Rule active' : 'Pass-through',
      icon: Shield,
      stateCls: gatewayActive
        ? 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300'
        : 'border-[var(--line-strong)] bg-[var(--surface)] text-[var(--dim)]',
    },
    {
      id: 'handler',
      label: 'API Handler',
      sub: handlerHardened ? 'Patched' : 'Vulnerable',
      icon: Server,
      stateCls: handlerHardened
        ? 'border-[var(--green)]/50 bg-[var(--green-soft)] text-[var(--green-dark)]'
        : 'border-[var(--danger)]/45 bg-[var(--danger-soft)] text-[var(--danger)]',
    },
    {
      id: 'db',
      label: 'Database',
      sub: phase === 'secured' ? 'Protected' : phase === 'patch' ? 'Shielded' : 'Exposing rows',
      icon: Database,
      stateCls:
        phase === 'secured' || phase === 'verifying'
          ? 'border-[var(--green)]/50 bg-[var(--green-soft)] text-[var(--green-dark)]'
          : phase === 'patch'
            ? 'border-amber-500/45 bg-amber-500/10 text-amber-700 dark:text-amber-300'
            : 'border-[var(--danger)]/45 bg-[var(--danger-soft)] text-[var(--danger)]',
    },
  ];

  // Calculate how far the animated packet travels across the 4-node bar
  const pulseColor =
    pulseSignal?.kind === 'leaked'
      ? '#dc2626'
      : pulseSignal?.kind === 'blocked_gw'
        ? '#d97706'
        : pulseSignal?.kind === 'blocked_patch'
          ? '#10b981'
          : '#0ea5e9';

  const pulseEndPct =
    pulseSignal?.kind === 'blocked_gw'
      ? '34%'
      : pulseSignal?.kind === 'blocked_patch'
        ? '66%'
        : '94%';

  return (
    <div className="relative rounded-xl bg-[var(--surface-2)] border border-[var(--line-subtle)] p-3.5 overflow-hidden">
      {/* Connector Track */}
      <div
        aria-hidden="true"
        className="hidden sm:block absolute left-14 right-14 top-1/2 -translate-y-1/2 h-0.5 bg-[var(--line)]"
      />

      {/* Animated Live Packet Pulse */}
      {!reduceMotion && pulseSignal && (
        <motion.span
          key={pulseSignal.id}
          aria-hidden="true"
          initial={{ left: '6%', opacity: 0, scale: 0.7 }}
          animate={{ left: pulseEndPct, opacity: [0, 1, 1, 0], scale: [0.8, 1.15, 0.9] }}
          transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
          style={{ backgroundColor: pulseColor }}
          className="hidden sm:block pointer-events-none absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full shadow-sm z-10"
        />
      )}

      <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {nodes.map((node) => {
          const Icon = node.icon;
          return (
            <div
              key={node.id}
              className={`rounded-lg border px-3 py-2 flex items-center gap-2.5 transition-colors ${node.stateCls}`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">{node.label}</div>
                <div className="text-[10.5px] opacity-80 truncate tabular-nums">{node.sub}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ==================== CELEBRATORY PARTICLE BURSTS ==================== */

const STAGE_SPARKS = Array.from({ length: 16 }, (_, i) => {
  const angle = (i / 16) * Math.PI * 2;
  const dist = 48 + (i % 3) * 24;
  const colors = ['#10b981', '#e54d2e', '#38bdf8', '#f59e0b'];
  return {
    id: i,
    tx: Math.cos(angle) * dist,
    ty: Math.sin(angle) * dist - 14,
    rot: (i % 2 === 0 ? 1 : -1) * 140,
    color: colors[i % colors.length],
    delay: (i % 3) * 0.025,
  };
});

function StageMilestoneBurst({ burstKey }: { burstKey: number }) {
  return (
    <div
      key={burstKey}
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-10 z-20 -translate-x-1/2"
    >
      {STAGE_SPARKS.map((p) => (
        <motion.span
          key={p.id}
          initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
          animate={{
            x: p.tx,
            y: [0, p.ty, p.ty + 20],
            scale: [0, 1.15, 0.2],
            opacity: [1, 1, 0],
            rotate: p.rot,
          }}
          transition={{ duration: 0.72, delay: p.delay, ease: [0.16, 1, 0.3, 1] }}
          style={{ backgroundColor: p.color }}
          className="absolute w-2 h-2 rounded-sm"
        />
      ))}
    </div>
  );
}

const GRAND_SIM_SHARDS = Array.from({ length: 30 }, (_, i) => {
  const angle = (i / 30) * Math.PI * 2 + (i % 2) * 0.1;
  const dist = 76 + (i % 4) * 34;
  const colors = ['#10b981', '#e54d2e', '#38bdf8', '#f59e0b', '#34d399'];
  return {
    id: i,
    tx: Math.cos(angle) * dist,
    ty: Math.sin(angle) * dist - 22,
    rot: (i % 2 === 0 ? 1 : -1) * (150 + (i % 5) * 45),
    w: i % 3 === 0 ? 9 : 6,
    h: i % 3 === 0 ? 4 : 6,
    circle: i % 3 === 1,
    color: colors[i % colors.length],
    delay: (i % 2 === 0 ? 0 : 0.12) + (i % 4) * 0.02,
  };
});

const GRAND_SIM_LABELS = [
  { text: 'PATCHED', x: -112, y: -44, delay: 0.08 },
  { text: '403 BLOCKED', x: 112, y: -42, delay: 0.12 },
  { text: '0-DAY FIXED', x: -96, y: 24, delay: 0.16 },
  { text: 'SAFE', x: 98, y: 26, delay: 0.18 },
];

function ZeroDayCelebrationBurst({ burstKey }: { burstKey: number }) {
  return (
    <div
      key={burstKey}
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-[56px] z-0 -translate-x-1/2"
    >
      {GRAND_SIM_SHARDS.map((p) => (
        <motion.span
          key={p.id}
          initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
          animate={{
            x: p.tx,
            y: [0, p.ty, p.ty + 42],
            scale: [0, 1.25, 0.25],
            opacity: [1, 1, 0],
            rotate: p.rot,
          }}
          transition={{ duration: 1.15, delay: p.delay, ease: [0.16, 1, 0.3, 1] }}
          style={{
            width: p.w,
            height: p.h,
            backgroundColor: p.color,
            borderRadius: p.circle ? 999 : 2,
          }}
          className="absolute -left-1 -top-1 block"
        />
      ))}

      {GRAND_SIM_LABELS.map((badge) => (
        <motion.span
          key={badge.text}
          initial={{ x: 0, y: 0, scale: 0.5, opacity: 0 }}
          animate={{
            x: badge.x,
            y: [0, badge.y, badge.y - 10],
            scale: [0.6, 1.06, 0.95],
            opacity: [0, 1, 1, 0],
          }}
          transition={{ duration: 1.4, delay: badge.delay, ease: [0.16, 1, 0.3, 1] }}
          className="hidden sm:inline-block absolute -translate-x-1/2 font-code text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-[var(--surface)] border border-[var(--line-strong)] text-[var(--ink)] shadow-xs whitespace-nowrap"
        >
          {badge.text}
        </motion.span>
      ))}
    </div>
  );
}
