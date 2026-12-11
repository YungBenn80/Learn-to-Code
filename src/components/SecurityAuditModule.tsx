import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bug,
  Check,
  CheckCircle2,
  ChevronDown,
  Code2,
  Copy,
  Database,
  Flame,
  Gauge,
  KeyRound,
  Lock,
  Play,
  RotateCcw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Unlock,
  Webhook,
  XCircle,
} from 'lucide-react';
import {
  SECURITY_CHALLENGES,
  THREAT_CATEGORIES,
  type SecurityChallenge,
  type ThreatCategory,
} from '../data/securityQuizData';
import { ZERO_DAY_SCENARIOS } from '../data/zeroDayScenarios';
import { useProgress } from '../context/ProgressContext';
import type { ActiveTutorContext } from './LessonPlayer';
import { DDOS_WAVES, DdosWafSimulation } from './DdosWafSimulation';
import { RedisTokenChallengeLab } from './RedisTokenChallengeLab';
import { WebhookSignatureLab } from './WebhookSignatureLab';
import { ZeroDaySimulation } from './ZeroDaySimulation';
import { ZeroTrustGatewayModule } from './ZeroTrustGatewayModule';
import { saveLastActivity, type SecurityLabStage } from '../lib/lastActivity';
import {
  getSecurityStageUnlockState,
  getThreatCategoryUnlockState,
} from '../lib/progression';

export const SECURITY_AUDIT_STORAGE_KEY = 'learn_to_code_security_audit_v1';
export const SECURITY_AUDIT_EVENT = 'security-audit-updated';

export interface SecurityAuditStats {
  clearedIds: string[];
  zeroDayClearedIds: string[];
  zeroTrustCompleted: boolean;
  webhookLabCompleted: boolean;
  redisLabCompleted: boolean;
  ddosClearedIds: string[];
  bestPct: number;
  roundsCompleted: number;
}

const DEFAULT_STATS: SecurityAuditStats = {
  clearedIds: [],
  zeroDayClearedIds: [],
  zeroTrustCompleted: false,
  webhookLabCompleted: false,
  redisLabCompleted: false,
  ddosClearedIds: [],
  bestPct: 0,
  roundsCompleted: 0,
};

const VALID_CHALLENGE_IDS = new Set(SECURITY_CHALLENGES.map((c) => c.id));
const VALID_ZERO_DAY_IDS = new Set(ZERO_DAY_SCENARIOS.map((s) => s.id));
const VALID_DDOS_IDS = new Set(DDOS_WAVES.map((w) => w.id));

export function loadSecurityAuditStats(): SecurityAuditStats {
  try {
    const raw = localStorage.getItem(SECURITY_AUDIT_STORAGE_KEY);
    if (!raw) return DEFAULT_STATS;
    const parsed = JSON.parse(raw) as Partial<SecurityAuditStats>;
    const clearedIds = Array.isArray(parsed.clearedIds)
      ? Array.from(
          new Set(
            parsed.clearedIds.filter(
              (id): id is string => typeof id === 'string' && VALID_CHALLENGE_IDS.has(id)
            )
          )
        )
      : [];
    const zeroDayClearedIds = Array.isArray(parsed.zeroDayClearedIds)
      ? Array.from(
          new Set(
            parsed.zeroDayClearedIds.filter(
              (id): id is string => typeof id === 'string' && VALID_ZERO_DAY_IDS.has(id)
            )
          )
        )
      : [];
    const zeroTrustCompleted = Boolean(parsed.zeroTrustCompleted);
    const webhookLabCompleted = Boolean(parsed.webhookLabCompleted);
    const redisLabCompleted = Boolean(parsed.redisLabCompleted);
    const ddosClearedIds = Array.isArray(parsed.ddosClearedIds)
      ? Array.from(
          new Set(
            parsed.ddosClearedIds.filter(
              (id): id is string => typeof id === 'string' && VALID_DDOS_IDS.has(id)
            )
          )
        )
      : [];
    const bestPct =
      typeof parsed.bestPct === 'number' && Number.isFinite(parsed.bestPct)
        ? Math.max(0, Math.min(100, Math.round(parsed.bestPct)))
        : 0;
    const roundsCompleted =
      typeof parsed.roundsCompleted === 'number' && Number.isFinite(parsed.roundsCompleted)
        ? Math.max(0, Math.floor(parsed.roundsCompleted))
        : 0;
    return {
      clearedIds,
      zeroDayClearedIds,
      zeroTrustCompleted,
      webhookLabCompleted,
      redisLabCompleted,
      ddosClearedIds,
      bestPct,
      roundsCompleted,
    };
  } catch {
    return DEFAULT_STATS;
  }
}

export function saveSecurityAuditStats(stats: SecurityAuditStats): void {
  try {
    localStorage.setItem(SECURITY_AUDIT_STORAGE_KEY, JSON.stringify(stats));
    window.dispatchEvent(new Event(SECURITY_AUDIT_EVENT));
  } catch {
    // ignore storage errors
  }
}

const SPRING_SNAPPY = { type: 'spring' as const, stiffness: 420, damping: 26, mass: 0.75 };
const SPRING_BOUNCY = { type: 'spring' as const, stiffness: 340, damping: 18, mass: 0.8 };
const SPRING_CARD = { type: 'spring' as const, stiffness: 320, damping: 28, mass: 0.85 };

const CATEGORY_ICONS: Record<ThreatCategory, React.ComponentType<{ className?: string }>> = {
  xss: Code2,
  csrf: ShieldAlert,
  sqli: Database,
  ratelimit: Gauge,
};

const CATEGORY_BADGE_STYLES: Record<ThreatCategory, string> = {
  xss: 'bg-[var(--pri-soft)] text-[var(--pri-text)] border-[var(--pri)]/30',
  csrf: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30',
  sqli: 'bg-[var(--green-soft)] text-[var(--green-dark)] border-[var(--green)]/30',
  ratelimit: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30',
};

const CATEGORY_SHORT_LABELS: Record<ThreatCategory, string> = {
  xss: 'XSS',
  csrf: 'CSRF',
  sqli: 'SQLi',
  ratelimit: 'Redis Tokens',
};

const DIFFICULTY_STYLES: Record<SecurityChallenge['difficulty'], string> = {
  Essential: 'bg-[var(--surface-subtle)] text-[var(--dim)] border-[var(--line)]',
  Intermediate: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30',
  Advanced: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30',
};

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

function shuffleIndices(len: number): number[] {
  const arr = Array.from({ length: len }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Safely formats inline `code` segments into React nodes without any HTML parsing */
function InlineCodeText({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`)/g);
  return (
    <>
      {parts.map((part, idx) => {
        if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
          return (
            <code
              key={idx}
              className="font-code text-[0.9em] px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] border border-[var(--line-subtle)] text-[var(--ink)]"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
}

interface AuditSessionItem {
  challenge: SecurityChallenge;
  optionOrder: number[];
}

interface AuditResultEntry {
  challengeId: string;
  correct: boolean;
}

interface SecurityAuditModuleProps {
  initialStage?: SecurityLabStage;
  initialStageNonce?: number;
  onContextChange?: (ctx: ActiveTutorContext) => void;
  onBackToHome?: () => void;
}

export function SecurityAuditModule({
  initialStage,
  initialStageNonce,
  onContextChange,
  onBackToHome,
}: SecurityAuditModuleProps) {
  const { reduceMotion, guidedMode, setGuidedMode } = useProgress();
  const [stats, setStats] = useState<SecurityAuditStats>(loadSecurityAuditStats);
  const [stage, setStage] = useState<
    'hub' | 'audit' | 'complete' | 'simulation' | 'zerotrust' | 'ddos' | 'webhook' | 'redis-tokens'
  >(() => (initialStage && initialStage !== 'audit' ? initialStage : 'hub'));
  const [activeSimScenarioId, setActiveSimScenarioId] = useState<string>(ZERO_DAY_SCENARIOS[0].id);
  const [hubFilter, setHubFilter] = useState<'all' | ThreatCategory>('all');

  // Active audit state
  const [sessionLabel, setSessionLabel] = useState('Full Security Audit');
  const [sessionItems, setSessionItems] = useState<AuditSessionItem[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [direction, setDirection] = useState(1);
  const [selectedDisplayIdx, setSelectedDisplayIdx] = useState<number | null>(null);
  const [showPayload, setShowPayload] = useState(false);
  const [results, setResults] = useState<AuditResultEntry[]>([]);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [miniBurstKey, setMiniBurstKey] = useState(0);
  const [replayBurstKey, setReplayBurstKey] = useState(0);

  const clearedSet = useMemo(() => new Set(stats.clearedIds), [stats.clearedIds]);
  const zeroDayClearedSet = useMemo(
    () => new Set(stats.zeroDayClearedIds),
    [stats.zeroDayClearedIds]
  );
  const totalChallenges = SECURITY_CHALLENGES.length;
  const clearedCount = stats.clearedIds.length;
  const overallClearancePct = totalChallenges ? Math.round((clearedCount / totalChallenges) * 100) : 0;

  const currentItem = sessionItems[currentIdx] ?? null;
  const currentChallenge = currentItem?.challenge ?? null;

  // Keep AI Tutor aware of the active security audit challenge
  useEffect(() => {
    if (
      !onContextChange ||
      stage === 'simulation' ||
      stage === 'zerotrust' ||
      stage === 'ddos' ||
      stage === 'webhook' ||
      stage === 'redis-tokens'
    ) {
      return;
    }
    if (stage === 'audit' && currentChallenge) {
      onContextChange({
        lessonTitle: `Security Audit · ${currentChallenge.title}`,
        courseName: `Security Hardening (${CATEGORY_SHORT_LABELS[currentChallenge.category]})`,
        stepType: 'security-audit',
        stepPrompt: currentChallenge.question,
        userCode: currentChallenge.vulnerableCode,
        lastError:
          selectedDisplayIdx !== null
            ? `User already answered. Correct mitigation: ${currentChallenge.options[currentChallenge.correctIndex]}`
            : `Attacker payload to defend against: ${currentChallenge.attackerPayload}`,
      });
    } else {
      onContextChange({
        lessonTitle: 'Security Hardening & Threat Mitigation',
        courseName: 'Security Audit Lab',
        stepType: 'security-audit',
        stepPrompt: 'XSS, CSRF, SQLi, Zero Trust Gateway, Webhook HMAC, and DDoS/WAF Defense',
      });
    }
  }, [stage, currentChallenge, selectedDisplayIdx, onContextChange]);

  const handleLaunchSimulation = useCallback((scenarioId?: string) => {
    setActiveSimScenarioId(scenarioId || ZERO_DAY_SCENARIOS[0].id);
    setStage('simulation');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleScenarioSecured = useCallback((scenarioId: string) => {
    setStats((prev) => {
      if (prev.zeroDayClearedIds.includes(scenarioId)) return prev;
      const next: SecurityAuditStats = {
        ...prev,
        zeroDayClearedIds: [...prev.zeroDayClearedIds, scenarioId],
      };
      saveSecurityAuditStats(next);
      return next;
    });
  }, []);

  const handleZeroTrustComplete = useCallback(() => {
    setStats((prev) => {
      if (prev.zeroTrustCompleted) return prev;
      const next: SecurityAuditStats = {
        ...prev,
        zeroTrustCompleted: true,
      };
      saveSecurityAuditStats(next);
      return next;
    });
  }, []);

  const handleWebhookLabComplete = useCallback(() => {
    setStats((prev) => {
      if (prev.webhookLabCompleted) return prev;
      const next: SecurityAuditStats = {
        ...prev,
        webhookLabCompleted: true,
      };
      saveSecurityAuditStats(next);
      return next;
    });
  }, []);

  const handleRedisLabComplete = useCallback(() => {
    setStats((prev) => {
      if (prev.redisLabCompleted) return prev;
      const next: SecurityAuditStats = {
        ...prev,
        redisLabCompleted: true,
      };
      saveSecurityAuditStats(next);
      return next;
    });
  }, []);

  const handleDdosWaveMitigated = useCallback((waveId: string) => {
    setStats((prev) => {
      if (prev.ddosClearedIds.includes(waveId)) return prev;
      const next: SecurityAuditStats = {
        ...prev,
        ddosClearedIds: [...prev.ddosClearedIds, waveId],
      };
      saveSecurityAuditStats(next);
      return next;
    });
  }, []);

  // Remember the active security lab so learners can pick up right where they left off
  useEffect(() => {
    if (stage === 'redis-tokens') {
      saveLastActivity({
        kind: 'security-redis',
        tab: 'security',
        title: 'Redis Token Bucket & Bot Mitigation',
        subtitle: 'Configure atomic Lua token buckets, TTLs, and bot challenge tokens',
        contextLabel: 'Security Audit · Redis Lab',
        securityStage: 'redis-tokens',
      });
    } else if (stage === 'zerotrust') {
      saveLastActivity({
        kind: 'security-zerotrust',
        tab: 'security',
        title: 'API Gateway & Zero Trust Auth',
        subtitle: 'Verify JWT claims, OAuth2 scopes, and rate-limiting proxy patterns',
        contextLabel: 'Security Audit · Zero Trust',
        securityStage: 'zerotrust',
      });
    } else if (stage === 'webhook') {
      saveLastActivity({
        kind: 'security-webhook',
        tab: 'security',
        title: 'Webhook HMAC SHA-256 Verification',
        subtitle: 'Validate live webhook signatures and block replay attacks',
        contextLabel: 'Security Audit · Webhook Lab',
        securityStage: 'webhook',
      });
    } else if (stage === 'ddos') {
      saveLastActivity({
        kind: 'security-ddos',
        tab: 'security',
        title: 'DDoS Defense & Nginx/WAF Rules',
        subtitle: 'Tune Nginx limit_req and OWASP WAF rules against traffic spikes',
        contextLabel: 'Security Audit · Edge Defense',
        securityStage: 'ddos',
      });
    } else if (stage === 'simulation') {
      saveLastActivity({
        kind: 'security-zeroday',
        tab: 'security',
        title: 'Live API Zero-Day Incident Response',
        subtitle: 'Intercept live exploits, deploy containment, and ship the hotfix',
        contextLabel: 'Security Audit · Zero-Day Sim',
        securityStage: 'simulation',
      });
    } else if (stage === 'audit' && currentChallenge) {
      saveLastActivity({
        kind: 'security-quiz',
        tab: 'security',
        title: currentChallenge.title,
        subtitle: `${sessionLabel} · Threat ${currentIdx + 1} of ${sessionItems.length}`,
        contextLabel: 'Security Audit · Threat Quiz',
        securityStage: 'audit',
      });
    }
  }, [stage, currentChallenge, sessionLabel, currentIdx, sessionItems.length]);

  const startSession = useCallback(
    (challenges: SecurityChallenge[], label: string) => {
      if (challenges.length === 0) return;
      const built: AuditSessionItem[] = challenges.map((challenge) => ({
        challenge,
        optionOrder: shuffleIndices(challenge.options.length),
      }));
      const first = built[0];
      const firstAlreadyCleared = clearedSet.has(first.challenge.id);
      const preselectedIdx = firstAlreadyCleared
        ? first.optionOrder.indexOf(first.challenge.correctIndex)
        : null;

      setSessionLabel(label);
      setSessionItems(built);
      setCurrentIdx(0);
      setDirection(1);
      setSelectedDisplayIdx(preselectedIdx !== null && preselectedIdx >= 0 ? preselectedIdx : null);
      setShowPayload(false);
      setResults(firstAlreadyCleared ? [{ challengeId: first.challenge.id, correct: true }] : []);
      setCopiedPrompt(false);
      setMiniBurstKey(0);
      setStage('audit');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [clearedSet]
  );

  const startFullAudit = useCallback(() => {
    const unlockedPool = SECURITY_CHALLENGES.filter(
      (c) => getThreatCategoryUnlockState(c.category, stats.clearedIds, guidedMode).unlocked
    );
    const pool = unlockedPool.length > 0 ? unlockedPool : SECURITY_CHALLENGES;
    const shuffled = [...pool];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const label =
      pool.length === SECURITY_CHALLENGES.length
        ? `Full ${SECURITY_CHALLENGES.length}-Threat Security Audit`
        : `Active ${pool.length}-Threat Security Audit`;
    startSession(shuffled, label);
  }, [guidedMode, startSession, stats.clearedIds]);

  // Honor deep-link stage resume when user clicks "Continue where you left off"
  useEffect(() => {
    if (!initialStage) return;
    if (initialStage === 'audit') {
      startFullAudit();
      return;
    }
    if (initialStage !== 'hub') {
      const gate = getSecurityStageUnlockState(initialStage, stats, guidedMode);
      if (!gate.unlocked) {
        setStage('hub');
        return;
      }
    }
    setStage(initialStage);
  }, [guidedMode, initialStage, initialStageNonce, startFullAudit, stats]);

  const firstUnlockedCategory = useMemo((): ThreatCategory => {
    const order: ThreatCategory[] = ['xss', 'csrf', 'sqli', 'ratelimit'];
    for (const cat of order) {
      const unlock = getThreatCategoryUnlockState(cat, stats.clearedIds, guidedMode);
      if (!unlock.unlocked) continue;
      const list = SECURITY_CHALLENGES.filter((c) => c.category === cat);
      const clearedInCat = list.filter((c) => clearedSet.has(c.id)).length;
      if (clearedInCat < list.length) return cat;
    }
    return 'xss';
  }, [clearedSet, guidedMode, stats.clearedIds]);

  const startCategoryAudit = (category: ThreatCategory) => {
    const unlock = getThreatCategoryUnlockState(category, stats.clearedIds, guidedMode);
    const targetCat = unlock.unlocked ? category : firstUnlockedCategory;
    const meta = THREAT_CATEGORIES.find((c) => c.id === targetCat);
    const list = SECURITY_CHALLENGES.filter((c) => c.category === targetCat);
    startSession(list, `${meta?.label ?? targetCat.toUpperCase()} Audit`);
  };

  const startSingleAudit = (challenge: SecurityChallenge) => {
    const unlock = getThreatCategoryUnlockState(challenge.category, stats.clearedIds, guidedMode);
    if (!unlock.unlocked) {
      startCategoryAudit(firstUnlockedCategory);
      return;
    }
    const meta = THREAT_CATEGORIES.find((c) => c.id === challenge.category);
    startSession([challenge], `${meta?.shortLabel ?? ''} Spot Audit`);
  };

  const handleSelectOption = (displayIdx: number) => {
    if (!currentItem || selectedDisplayIdx !== null) return;
    const origIdx = currentItem.optionOrder[displayIdx];
    const isCorrect = origIdx === currentItem.challenge.correctIndex;

    setSelectedDisplayIdx(displayIdx);
    setResults((prev) => [...prev, { challengeId: currentItem.challenge.id, correct: isCorrect }]);

    if (isCorrect) {
      setMiniBurstKey((k) => k + 1);
      setStats((prev) => {
        if (prev.clearedIds.includes(currentItem.challenge.id)) return prev;
        const next: SecurityAuditStats = {
          ...prev,
          clearedIds: [...prev.clearedIds, currentItem.challenge.id],
        };
        saveSecurityAuditStats(next);
        return next;
      });
    }
  };

  const handleNext = () => {
    if (currentIdx + 1 < sessionItems.length) {
      const nextIdx = currentIdx + 1;
      const nextItem = sessionItems[nextIdx];
      const nextAlreadyCleared = clearedSet.has(nextItem.challenge.id);
      const nextPreselected = nextAlreadyCleared
        ? nextItem.optionOrder.indexOf(nextItem.challenge.correctIndex)
        : null;

      setDirection(1);
      setCurrentIdx(nextIdx);
      setSelectedDisplayIdx(nextPreselected !== null && nextPreselected >= 0 ? nextPreselected : null);
      if (nextAlreadyCleared) {
        setResults((prev) =>
          prev.some((r) => r.challengeId === nextItem.challenge.id)
            ? prev
            : [...prev, { challengeId: nextItem.challenge.id, correct: true }]
        );
      }
      setShowPayload(false);
      setCopiedPrompt(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // Complete audit round and persist best percentage + completed rounds
    const total = sessionItems.length;
    const correctCount = results.filter((r) => r.correct).length;
    const pct = total > 0 ? Math.round((correctCount / total) * 100) : 0;

    setStats((prev) => {
      const next: SecurityAuditStats = {
        ...prev,
        bestPct: Math.max(prev.bestPct, pct),
        roundsCompleted: prev.roundsCompleted + 1,
      };
      saveSecurityAuditStats(next);
      return next;
    });
    setReplayBurstKey((k) => k + 1);
    setStage('complete');
    window.scrollTo({ top: 0, behavior: 'smooth' });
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

  const filteredHubChallenges = useMemo(() => {
    if (hubFilter === 'all') return SECURITY_CHALLENGES;
    return SECURITY_CHALLENGES.filter((c) => c.category === hubFilter);
  }, [hubFilter]);

  const correctSoFar = results.filter((r) => r.correct).length;

  // ==================== STAGE 0A: LIVE ZERO-DAY SIMULATION ====================
  if (stage === 'simulation') {
    return (
      <ZeroDaySimulation
        initialScenarioId={activeSimScenarioId}
        clearedIds={stats.zeroDayClearedIds}
        onScenarioSecured={handleScenarioSecured}
        onExit={() => setStage('hub')}
        onContextChange={onContextChange}
      />
    );
  }

  // ==================== STAGE 0B: API GATEWAY & ZERO TRUST AUTH ====================
  if (stage === 'zerotrust') {
    return (
      <ZeroTrustGatewayModule
        completed={stats.zeroTrustCompleted}
        onComplete={handleZeroTrustComplete}
        onExit={() => setStage('hub')}
        onContextChange={onContextChange}
      />
    );
  }

  // ==================== STAGE 0C: DDOS & TRAFFIC SPIKE NGINX/WAF SIM ====================
  if (stage === 'ddos') {
    return (
      <DdosWafSimulation
        clearedIds={stats.ddosClearedIds}
        onWaveMitigated={handleDdosWaveMitigated}
        onExit={() => setStage('hub')}
        onContextChange={onContextChange}
      />
    );
  }

  // ==================== STAGE 0D: WEBHOOK SECURITY & HMAC SHA-256 LAB ====================
  if (stage === 'webhook') {
    return (
      <WebhookSignatureLab
        completed={stats.webhookLabCompleted}
        onComplete={handleWebhookLabComplete}
        onExit={() => setStage('hub')}
        onContextChange={onContextChange}
      />
    );
  }

  // ==================== STAGE 0E: REDIS TOKEN BUCKET & BOT MITIGATION LAB ====================
  if (stage === 'redis-tokens') {
    return (
      <RedisTokenChallengeLab
        completed={stats.redisLabCompleted}
        onComplete={handleRedisLabComplete}
        onExit={() => setStage('hub')}
        onContextChange={onContextChange}
      />
    );
  }

  // ==================== STAGE 1: SECURITY HUB ====================
  if (stage === 'hub') {
    const zeroTrustGate = getSecurityStageUnlockState('zerotrust', stats, guidedMode);
    const redisGate = getSecurityStageUnlockState('redis-tokens', stats, guidedMode);
    const webhookGate = getSecurityStageUnlockState('webhook', stats, guidedMode);
    const ddosGate = getSecurityStageUnlockState('ddos', stats, guidedMode);
    const zeroDayGate = getSecurityStageUnlockState('simulation', stats, guidedMode);

    const openNextUnlockedLab = () => {
      if (!zeroTrustGate.unlocked) {
        startFullAudit();
        return;
      }
      if (!stats.zeroTrustCompleted) {
        setStage('zerotrust');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (redisGate.unlocked && !stats.redisLabCompleted) {
        setStage('redis-tokens');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (webhookGate.unlocked && !stats.webhookLabCompleted) {
        setStage('webhook');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (ddosGate.unlocked) {
        setStage('ddos');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      startFullAudit();
    };

    return (
      <div className="max-w-5xl mx-auto px-5 lg:px-8 py-7 space-y-8">
        {/* Executive Studio Dark Security Hero */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING_CARD}
          className="relative overflow-hidden rounded-2xl border border-slate-800 dark:border-[var(--line-strong)] bg-gradient-to-br from-[#0f172a] via-[#132033] to-[#112735] text-white p-6 lg:p-7 shadow-[0_14px_38px_-18px_rgba(15,23,42,0.55)]"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 right-8 w-72 h-44 rounded-full bg-emerald-400/15 blur-3xl animate-ambient-drift"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 left-8 w-64 h-44 rounded-full bg-[#e54d2e]/15 blur-3xl animate-ambient-drift-rev"
          />

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-300 tabular-nums">
                <span className="inline-flex items-center gap-1.5 text-emerald-300 font-semibold">
                  <ShieldCheck className="w-4 h-4" />
                  Interactive Security Audit Lab
                </span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span>XSS → CSRF → SQLi → Zero Trust → Redis → Webhook → DDoS</span>
                {stats.roundsCompleted > 0 && (
                  <>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span className="text-slate-200">Best score: {stats.bestPct}%</span>
                  </>
                )}
              </div>

              <h1 className="text-2xl lg:text-[28px] font-bold text-white leading-tight tracking-tight">
                Security Hardening &amp; Threat Mitigation
              </h1>
              <p className="text-sm text-slate-300 max-w-xl leading-relaxed">
                Start with core code vulnerability drills, then unlock each hands-on lab in order:
                Zero Trust gateways, Redis token buckets, HMAC webhooks, DDoS defense, and live Zero-Day response.
              </p>

              {/* Clearance Progress Bar */}
              <div className="pt-1.5 max-w-md">
                <div className="flex items-center justify-between text-xs font-medium text-slate-300 mb-1.5 tabular-nums">
                  <span>
                    Security clearance ({clearedCount} of {totalChallenges} threats mitigated)
                  </span>
                  <span className="font-code text-emerald-400 font-semibold">
                    {overallClearancePct}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(overallClearancePct, clearedCount > 0 ? 4 : 0)}%` }}
                    transition={SPRING_CARD}
                    className="h-full rounded-full progress-fill-live"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-5 shrink-0">
              <motion.div whileHover={{ scale: 1.07 }} transition={SPRING_BOUNCY}>
                <ClearanceRing pct={overallClearancePct} size={72} />
              </motion.div>

              <div className="flex flex-col gap-2">
                <motion.button
                  type="button"
                  whileHover={{ y: -2, scale: 1.02 }}
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_SNAPPY}
                  onClick={startFullAudit}
                  className="btn-primary text-sm px-5 py-2.5 whitespace-nowrap"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {clearedCount === 0 ? 'Start Step 1 Threat Audit' : 'Continue Threat Audit'}
                </motion.button>
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => (zeroDayGate.unlocked ? handleLaunchSimulation() : openNextUnlockedLab())}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    zeroDayGate.unlocked
                      ? 'border-white/20 bg-white/10 hover:bg-white/15 text-white'
                      : 'border-white/15 bg-white/5 hover:bg-white/10 text-slate-300'
                  }`}
                >
                  {zeroDayGate.unlocked ? (
                    <Activity className="w-3.5 h-3.5 text-emerald-300" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  {zeroDayGate.unlocked ? 'Start Zero-Day Simulation' : 'Zero-Day Capstone (Locked)'}
                </motion.button>
                {onBackToHome && (
                  <button
                    type="button"
                    onClick={onBackToHome}
                    className="text-xs text-slate-300 hover:text-white transition-colors cursor-pointer text-center"
                  >
                    Back to Learning Paths
                  </button>
                )}
              </div>
            </div>
          </div>
        </motion.section>

        {/* Progressive Hands-On Labs Sequence (Step 1 -> Step 4) */}
        <section className="space-y-3.5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[var(--ink)] tracking-tight">
                Hands-on defense labs (progressive order)
              </h2>
              <p className="text-xs text-[var(--dim)] mt-0.5">
                {guidedMode
                  ? 'Clear 3 Threat Audit drills to unlock Lab 1 (Zero Trust), then complete each lab to unlock the next.'
                  : 'Free explore active — all defense labs and simulations are open.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setGuidedMode(!guidedMode)}
              className="btn-flat text-xs px-3 py-1.5 whitespace-nowrap"
            >
              {guidedMode ? (
                <>
                  <Unlock className="w-3.5 h-3.5 text-[var(--muted)]" />
                  Switch to Free Explore
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 text-[var(--pri)]" />
                  Enable Guided Lock
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Lab 1: API Gateway & Zero Trust Auth */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={SPRING_CARD}
              whileHover={{ y: zeroTrustGate.unlocked ? -3 : -1 }}
              className={`surface-card surface-card-interactive rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                !zeroTrustGate.unlocked
                  ? 'opacity-70 hover:opacity-95'
                  : stats.zeroTrustCompleted
                    ? 'border-[var(--green)]/45'
                    : 'border-sky-500/35'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)] tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-sky-600 dark:text-sky-400">
                    <KeyRound className="w-3.5 h-3.5" />
                    Lab 1 · Zero Trust Auth
                  </span>
                  {!zeroTrustGate.unlocked ? (
                    <span className="inline-flex items-center gap-1 font-code text-[11px] text-[var(--muted)]">
                      <Lock className="w-3 h-3" />
                      {zeroTrustGate.progressLabel}
                    </span>
                  ) : stats.zeroTrustCompleted ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--green-dark)]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Mastered
                    </span>
                  ) : (
                    <span>4 exercises</span>
                  )}
                </div>

                <h2 className="text-base font-bold text-[var(--ink)] tracking-tight">
                  API Gateway &amp; Zero Trust Auth
                </h2>
                <p className="text-xs text-[var(--dim)] leading-relaxed">
                  {zeroTrustGate.unlocked ? (
                    <>
                      Inspect JWTs for tampering and <code className="font-code">alg:none</code>{' '}
                      forgeries, configure OAuth2 scopes, and compare rate-limiting proxy patterns.
                    </>
                  ) : (
                    zeroTrustGate.reason
                  )}
                </p>
              </div>

              <div className="pt-2 border-t border-[var(--line-subtle)] flex items-center justify-between gap-2">
                <span className="text-[11px] font-code text-[var(--muted)] truncate">
                  JWT · OAuth2 · Proxy
                </span>
                <motion.button
                  type="button"
                  whileHover={{ x: 2 }}
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => {
                    if (!zeroTrustGate.unlocked) {
                      startFullAudit();
                      return;
                    }
                    setStage('zerotrust');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`${
                    zeroTrustGate.unlocked ? 'btn-primary' : 'btn-flat'
                  } text-xs px-3 py-1.5 whitespace-nowrap shrink-0`}
                >
                  {zeroTrustGate.unlocked ? (
                    stats.zeroTrustCompleted ? 'Review lab' : 'Open lab'
                  ) : (
                    <>
                      <Lock className="w-3 h-3 text-[var(--muted)]" />
                      Start Threat Audit
                    </>
                  )}
                  <ArrowRight className="w-3.5 h-3.5" />
                </motion.button>
              </div>
            </motion.div>

            {/* Lab 2: Rate Limiting & Bot Mitigation with Redis Tokens */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...SPRING_CARD, delay: 0.03 }}
              whileHover={{ y: redisGate.unlocked ? -3 : -1 }}
              className={`surface-card surface-card-interactive rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                !redisGate.unlocked
                  ? 'opacity-70 hover:opacity-95'
                  : stats.redisLabCompleted
                    ? 'border-[var(--green)]/45'
                    : 'border-amber-500/35'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)] tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-600 dark:text-amber-400">
                    <Gauge className="w-3.5 h-3.5" />
                    Lab 2 · Redis Token Bucket
                  </span>
                  {!redisGate.unlocked ? (
                    <span className="inline-flex items-center gap-1 font-code text-[11px] text-[var(--muted)]">
                      <Lock className="w-3 h-3" />
                      Locked
                    </span>
                  ) : stats.redisLabCompleted ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--green-dark)]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Hardened
                    </span>
                  ) : (
                    <span className="font-semibold text-[var(--pri-text)]">Ready</span>
                  )}
                </div>

                <h2 className="text-base font-bold text-[var(--ink)] tracking-tight">
                  Rate Limiting &amp; Bot Mitigation with Redis Tokens
                </h2>
                <p className="text-xs text-[var(--dim)] leading-relaxed">
                  {redisGate.unlocked ? (
                    <>
                      Tune Redis token bucket capacity and refill rates, switch to atomic Lua{' '}
                      <code className="font-code">EVAL</code> + <code className="font-code">EXPIRE</code>{' '}
                      TTLs, and block credential-stuffing bots with one-time verification tokens.
                    </>
                  ) : (
                    redisGate.reason
                  )}
                </p>
              </div>

              <div className="pt-2 border-t border-[var(--line-subtle)] flex items-center justify-between gap-2">
                <span className="text-[11px] font-code text-[var(--muted)] truncate">
                  Redis Lua · Token Bucket · SET NX
                </span>
                <motion.button
                  type="button"
                  whileHover={{ x: 2 }}
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => {
                    if (!redisGate.unlocked) {
                      openNextUnlockedLab();
                      return;
                    }
                    setStage('redis-tokens');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`${
                    redisGate.unlocked ? 'btn-primary' : 'btn-flat'
                  } text-xs px-3 py-1.5 whitespace-nowrap shrink-0`}
                >
                  {redisGate.unlocked ? (
                    stats.redisLabCompleted ? 'Review lab' : 'Launch challenge'
                  ) : (
                    <>
                      <Lock className="w-3 h-3 text-[var(--muted)]" />
                      {redisGate.actionLabel || 'Complete Lab 1'}
                    </>
                  )}
                  <ArrowRight className="w-3.5 h-3.5" />
                </motion.button>
              </div>
            </motion.div>

            {/* Lab 3: Webhook HMAC SHA-256 Verification */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...SPRING_CARD, delay: 0.06 }}
              whileHover={{ y: webhookGate.unlocked ? -3 : -1 }}
              className={`surface-card surface-card-interactive rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                !webhookGate.unlocked
                  ? 'opacity-70 hover:opacity-95'
                  : stats.webhookLabCompleted
                    ? 'border-[var(--green)]/45'
                    : ''
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)] tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
                    <Webhook className="w-3.5 h-3.5" />
                    Lab 3 · Webhook Crypto
                  </span>
                  {!webhookGate.unlocked ? (
                    <span className="inline-flex items-center gap-1 font-code text-[11px] text-[var(--muted)]">
                      <Lock className="w-3 h-3" />
                      Locked
                    </span>
                  ) : stats.webhookLabCompleted ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--green-dark)]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Mastered
                    </span>
                  ) : (
                    <span>5 live events</span>
                  )}
                </div>

                <h2 className="text-base font-bold text-[var(--ink)] tracking-tight">
                  Webhook HMAC SHA-256 Verification
                </h2>
                <p className="text-xs text-[var(--dim)] leading-relaxed">
                  {webhookGate.unlocked
                    ? 'Validate live HMAC SHA-256 webhook signatures, tamper with raw payloads to watch digests break, and block stale & duplicate replay attacks.'
                    : webhookGate.reason}
                </p>
              </div>

              <div className="pt-2 border-t border-[var(--line-subtle)] flex items-center justify-between gap-2">
                <span className="text-[11px] font-code text-[var(--muted)] truncate">
                  HMAC SHA-256 · Replay
                </span>
                <motion.button
                  type="button"
                  whileHover={{ x: 2 }}
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => {
                    if (!webhookGate.unlocked) {
                      openNextUnlockedLab();
                      return;
                    }
                    setStage('webhook');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`${
                    webhookGate.unlocked ? 'btn-primary' : 'btn-flat'
                  } text-xs px-3 py-1.5 whitespace-nowrap shrink-0`}
                >
                  {webhookGate.unlocked ? (
                    stats.webhookLabCompleted ? 'Review webhooks' : 'Verify webhooks'
                  ) : (
                    <>
                      <Lock className="w-3 h-3 text-[var(--muted)]" />
                      Complete Lab 2
                    </>
                  )}
                  <ArrowRight className="w-3.5 h-3.5" />
                </motion.button>
              </div>
            </motion.div>

            {/* Lab 4: DDoS Defense & Config Export */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...SPRING_CARD, delay: 0.09 }}
              whileHover={{ y: ddosGate.unlocked ? -3 : -1 }}
              className={`surface-card surface-card-interactive rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                !ddosGate.unlocked
                  ? 'opacity-70 hover:opacity-95'
                  : stats.ddosClearedIds.length === DDOS_WAVES.length
                    ? 'border-[var(--green)]/45'
                    : ''
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)] tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--pri-text)]">
                    <Flame className="w-3.5 h-3.5" />
                    Lab 4 · Edge Defense Sim
                  </span>
                  {!ddosGate.unlocked ? (
                    <span className="inline-flex items-center gap-1 font-code text-[11px] text-[var(--muted)]">
                      <Lock className="w-3 h-3" />
                      Locked
                    </span>
                  ) : (
                    <span className="font-code font-semibold text-[var(--green-dark)]">
                      {stats.ddosClearedIds.length}/{DDOS_WAVES.length} waves
                    </span>
                  )}
                </div>

                <h2 className="text-base font-bold text-[var(--ink)] tracking-tight">
                  DDoS Defense &amp; Config Export
                </h2>
                <p className="text-xs text-[var(--dim)] leading-relaxed">
                  {ddosGate.unlocked ? (
                    <>
                      Defend live traffic spikes by tuning Nginx <code className="font-code">limit_req</code>{' '}
                      and OWASP WAF rules, then copy or download your generated <code className="font-code">.conf</code> files.
                    </>
                  ) : (
                    ddosGate.reason
                  )}
                </p>
              </div>

              <div className="pt-2 border-t border-[var(--line-subtle)] flex items-center justify-between gap-2">
                <span className="text-[11px] font-code text-[var(--muted)] truncate">
                  Nginx · WAF · .conf Export
                </span>
                <motion.button
                  type="button"
                  whileHover={{ x: 2 }}
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => {
                    if (!ddosGate.unlocked) {
                      openNextUnlockedLab();
                      return;
                    }
                    setStage('ddos');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`${
                    ddosGate.unlocked ? 'btn-primary' : 'btn-flat'
                  } text-xs px-3 py-1.5 whitespace-nowrap shrink-0`}
                >
                  {ddosGate.unlocked ? (
                    'Launch sim'
                  ) : (
                    <>
                      <Lock className="w-3 h-3 text-[var(--muted)]" />
                      Complete Lab 3
                    </>
                  )}
                  <ArrowRight className="w-3.5 h-3.5" />
                </motion.button>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Capstone Step 5: Real-Time API Zero-Day Threat Simulation Exercise */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING_CARD}
          className={`surface-card rounded-2xl p-5 lg:p-6 space-y-5 ${
            !zeroDayGate.unlocked ? 'opacity-80' : ''
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)] tabular-nums">
                <span className="font-semibold text-[var(--pri-text)] inline-flex items-center gap-1">
                  {!zeroDayGate.unlocked && <Lock className="w-3 h-3" />}
                  Capstone Lab 5 · Real-time threat simulation
                </span>
                <span aria-hidden="true">·</span>
                <span>Intercept · Contain · Patch</span>
                <span aria-hidden="true">·</span>
                <span className="font-code text-[var(--green-dark)] font-semibold">
                  {zeroDayGate.unlocked
                    ? `${stats.zeroDayClearedIds.length}/${ZERO_DAY_SCENARIOS.length} neutralized`
                    : zeroDayGate.progressLabel}
                </span>
              </div>
              <h2 className="text-lg font-bold text-[var(--ink)] tracking-tight">
                Live API Zero-Day Incident Response
              </h2>
              <p className="text-xs sm:text-[13px] text-[var(--dim)] max-w-2xl leading-relaxed">
                {zeroDayGate.unlocked
                  ? 'Watch live HTTP requests hit an AI-built backend, spot and intercept the zero-day exploit in real time, deploy a gateway containment rule, and ship the hardened code hotfix.'
                  : zeroDayGate.reason}
              </p>
            </div>

            <motion.button
              type="button"
              whileHover={{ y: -1.5, scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              transition={SPRING_SNAPPY}
              onClick={() => (zeroDayGate.unlocked ? handleLaunchSimulation() : openNextUnlockedLab())}
              className={`${
                zeroDayGate.unlocked ? 'btn-primary' : 'btn-flat'
              } text-xs sm:text-[13px] px-4 py-2.5 whitespace-nowrap shrink-0`}
            >
              {zeroDayGate.unlocked ? (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Start simulation
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 text-[var(--muted)]" />
                  Continue earlier labs
                </>
              )}
            </motion.button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {ZERO_DAY_SCENARIOS.map((sc, idx) => {
              const isSolved = zeroDayClearedSet.has(sc.id);
              const locked = !zeroDayGate.unlocked;
              return (
                <motion.button
                  key={sc.id}
                  type="button"
                  whileHover={{ y: locked ? -1 : -3 }}
                  whileTap={{ scale: 0.985 }}
                  transition={SPRING_SNAPPY}
                  onClick={() =>
                    locked ? openNextUnlockedLab() : handleLaunchSimulation(sc.id)
                  }
                  className={`rounded-xl border p-4 text-left transition-colors cursor-pointer flex flex-col justify-between gap-3 bg-[var(--surface-2)]/70 hover:bg-[var(--surface-hover)] ${
                    locked
                      ? 'border-[var(--line)] opacity-75'
                      : isSolved
                        ? 'border-[var(--green)]/45'
                        : 'border-[var(--line)]'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--muted)] tabular-nums">
                      <span>
                        0{idx + 1}. {sc.difficulty}
                      </span>
                      {locked ? (
                        <span className="inline-flex items-center gap-1 font-medium text-[var(--muted)]">
                          <Lock className="w-3 h-3" />
                          Locked
                        </span>
                      ) : isSolved ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-[var(--green-dark)]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Patched
                        </span>
                      ) : (
                        <span className="font-code text-[var(--pri-text)] font-semibold">
                          Live drill
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-[var(--ink)] leading-snug">
                      {sc.title}
                    </h3>
                    <div className="font-code text-[11px] text-[var(--dim)] truncate">
                      {sc.endpoint}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[var(--line-subtle)] flex items-center justify-between text-xs font-semibold text-[var(--ink)]">
                    <span>
                      {locked ? 'Complete prerequisite labs' : isSolved ? 'Replay incident' : 'Respond now'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[var(--pri)]" />
                  </div>
                </motion.button>
              );
            })}
          </div>
        </motion.section>

        {/* 4 Sequential Threat Category Cards (XSS -> CSRF -> SQLi -> Redis Tokens) */}
        <section className="space-y-3.5">
          <div>
            <h2 className="text-base font-bold text-[var(--ink)] tracking-tight">
              Audit by threat vector (sequential order)
            </h2>
            <p className="text-xs text-[var(--dim)] mt-0.5">
              {guidedMode
                ? 'Master 2 challenges in each vector to unlock the next: XSS → CSRF → SQLi → Redis Tokens.'
                : 'Drill one attack class at a time or launch the full mixed audit above.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {THREAT_CATEGORIES.map((cat, idx) => {
              const list = SECURITY_CHALLENGES.filter((c) => c.category === cat.id);
              const clearedInCat = list.filter((c) => clearedSet.has(c.id)).length;
              const catPct = list.length ? Math.round((clearedInCat / list.length) * 100) : 0;
              const CatIcon = CATEGORY_ICONS[cat.id];
              const allDone = clearedInCat === list.length && list.length > 0;
              const catGate = getThreatCategoryUnlockState(cat.id, stats.clearedIds, guidedMode);
              const isCatLocked = !catGate.unlocked;

              return (
                <motion.div
                  key={cat.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...SPRING_CARD, delay: idx * 0.06 }}
                  whileHover={{ y: isCatLocked ? -1 : -4 }}
                  className={`surface-card surface-card-interactive rounded-xl p-5 flex flex-col justify-between gap-4 ${
                    isCatLocked
                      ? 'opacity-70 hover:opacity-95'
                      : allDone
                        ? 'border-[var(--green)]/45'
                        : ''
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-md border ${CATEGORY_BADGE_STYLES[cat.id]}`}
                      >
                        <CatIcon className="w-3.5 h-3.5" />
                        {idx + 1}. {cat.shortLabel}
                      </span>
                      {isCatLocked ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-code text-[var(--muted)]">
                          <Lock className="w-3 h-3" />
                          Locked
                        </span>
                      ) : (
                        <span className="text-xs font-code font-semibold tabular-nums text-[var(--green-dark)]">
                          {clearedInCat}/{list.length} cleared
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="text-base font-bold text-[var(--ink)] tracking-tight">
                        {cat.label}
                      </h3>
                      <p className="text-xs font-medium text-[var(--dim)] mt-0.5">
                        {isCatLocked ? catGate.progressLabel : cat.tagline}
                      </p>
                    </div>

                    <p className="text-xs text-[var(--muted)] leading-relaxed">
                      {isCatLocked ? catGate.reason : cat.description}
                    </p>
                  </div>

                  <div className="space-y-3 pt-1">
                    <div className="h-1.5 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${catPct}%` }}
                        transition={{ ...SPRING_CARD, delay: 0.1 + idx * 0.06 }}
                        className="h-full rounded-full progress-fill-live"
                      />
                    </div>

                    <motion.button
                      type="button"
                      whileHover={{ x: 2 }}
                      whileTap={{ scale: 0.97 }}
                      transition={SPRING_SNAPPY}
                      onClick={() => startCategoryAudit(cat.id)}
                      className="btn-flat w-full justify-between text-xs py-2 px-3"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {isCatLocked && <Lock className="w-3 h-3 text-[var(--muted)]" />}
                        {isCatLocked
                          ? `Continue ${CATEGORY_SHORT_LABELS[firstUnlockedCategory]}`
                          : allDone
                            ? `Re-audit ${cat.shortLabel}`
                            : `Audit ${cat.shortLabel}`}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--pri)]" />
                    </motion.button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* Filterable Challenge Catalog */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[var(--ink)] tracking-tight">
                All {totalChallenges} audit challenges
              </h2>
              <p className="text-xs text-[var(--dim)] mt-0.5">
                Pick any unlocked vulnerability to inspect its attacker payload and hardened fix.
              </p>
            </div>

            {/* Spring Gliding Filter Switch */}
            <div
              role="tablist"
              aria-label="Filter security challenges"
              className="inline-flex flex-wrap items-center p-1 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] gap-1"
            >
              {[
                { id: 'all' as const, label: `All (${SECURITY_CHALLENGES.length})` },
                ...THREAT_CATEGORIES.map((cat) => ({
                  id: cat.id,
                  label: `${cat.shortLabel} (${
                    SECURITY_CHALLENGES.filter((c) => c.category === cat.id).length
                  })`,
                })),
              ].map((tab) => {
                const active = hubFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setHubFilter(tab.id)}
                    className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active ? 'text-[var(--ink)]' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="secHubFilterPill"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 rounded-lg bg-[var(--surface)] border border-[var(--line)] shadow-xs"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <motion.div layout className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <AnimatePresence mode="popLayout">
              {filteredHubChallenges.map((ch, idx) => {
                const isCleared = clearedSet.has(ch.id);
                const CatIcon = CATEGORY_ICONS[ch.category];
                const chGate = getThreatCategoryUnlockState(ch.category, stats.clearedIds, guidedMode);
                const isLocked = !chGate.unlocked && !isCleared;

                return (
                  <motion.button
                    key={ch.id}
                    layout
                    type="button"
                    initial={{ opacity: 0, scale: 0.96, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ ...SPRING_CARD, delay: Math.min(idx * 0.025, 0.16) }}
                    whileHover={{ y: isLocked ? -1 : -3 }}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => startSingleAudit(ch)}
                    title={isLocked ? chGate.reason : ch.title}
                    className={`surface-card surface-card-interactive group rounded-xl p-4 text-left cursor-pointer flex flex-col justify-between gap-3.5 ${
                      isLocked
                        ? 'opacity-65 hover:opacity-90'
                        : isCleared
                          ? 'border-[var(--green)]/45'
                          : ''
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded border ${CATEGORY_BADGE_STYLES[ch.category]}`}
                          >
                            <CatIcon className="w-3 h-3" />
                            {CATEGORY_SHORT_LABELS[ch.category]}
                          </span>
                          <span
                            className={`text-[10.5px] font-medium px-2 py-0.5 rounded border ${DIFFICULTY_STYLES[ch.difficulty]}`}
                          >
                            {ch.difficulty}
                          </span>
                        </div>

                        {isCleared ? (
                          <span className="w-6 h-6 rounded-md bg-[var(--green-soft)] text-[var(--green-dark)] border border-[var(--green)]/30 flex items-center justify-center shrink-0">
                            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                          </span>
                        ) : isLocked ? (
                          <span className="w-6 h-6 rounded-md bg-[var(--surface-subtle)] text-[var(--muted)] border border-[var(--line)] flex items-center justify-center shrink-0">
                            <Lock className="w-3 h-3" />
                          </span>
                        ) : (
                          <span className="w-6 h-6 rounded-md bg-[var(--pri-soft)] text-[var(--pri-text)] border border-[var(--pri)]/30 flex items-center justify-center shrink-0">
                            <Play className="w-3 h-3 fill-current" />
                          </span>
                        )}
                      </div>

                      <h3 className="text-[14.5px] font-semibold text-[var(--ink)] leading-snug group-hover:text-[var(--pri-text)] transition-colors">
                        {ch.title}
                      </h3>

                      <p className="text-xs text-[var(--dim)] leading-relaxed line-clamp-2">
                        {isLocked ? chGate.reason : ch.aiContext}
                      </p>
                    </div>

                    <div className="pt-2.5 border-t border-[var(--line-subtle)] flex items-center justify-between text-xs font-semibold">
                      <span
                        className={`inline-flex items-center gap-1.5 transition-colors ${
                          isLocked
                            ? 'text-[var(--muted)]'
                            : 'text-[var(--ink)] group-hover:text-[var(--pri-text)]'
                        }`}
                      >
                        {isLocked ? (
                          <>
                            <Lock className="w-3 h-3" />
                            Unlock via {CATEGORY_SHORT_LABELS[firstUnlockedCategory]}
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3 fill-current" />
                            {isCleared ? 'Review audit' : 'Launch audit'}
                          </>
                        )}
                      </span>
                      <span className="font-code text-[11px] text-[var(--muted)]">
                        {ch.codeLang}
                      </span>
                    </div>
                  </motion.button>
                );
              })}
            </AnimatePresence>
          </motion.div>
        </section>
      </div>
    );
  }

  // ==================== STAGE 3: CELEBRATORY AUDIT COMPLETE ====================
  if (stage === 'complete') {
    const total = sessionItems.length;
    const correctCount = results.filter((r) => r.correct).length;
    const pct = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const missedIds = new Set(results.filter((r) => !r.correct).map((r) => r.challengeId));
    const missedChallenges = sessionItems
      .map((item) => item.challenge)
      .filter((ch) => missedIds.has(ch.id));

    const headline =
      pct === 100
        ? 'Zero Loopholes — Production Hardened!'
        : pct >= 75
          ? 'Strong Security Instincts!'
          : 'Audit Complete — Great Practice!';

    const subtitle =
      pct === 100
        ? `You mitigated every single vulnerability in ${sessionLabel}. You are ready to spot and block these exploits in AI-generated code.`
        : `You mitigated ${correctCount} of ${total} threats in ${sessionLabel}. Review any missed defenses below or run a quick retry to lock them in.`;

    return (
      <div className="max-w-3xl mx-auto px-5 lg:px-8 py-9 space-y-6">
        <motion.section
          initial={{ opacity: 0, scale: 0.95, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={SPRING_BOUNCY}
          className="surface-card relative overflow-hidden rounded-2xl p-7 lg:p-9 text-center space-y-6"
        >
          {/* Celebratory Multi-Wave Particle Burst Layer */}
          {!reduceMotion && <AuditCelebrationBurst burstKey={replayBurstKey} perfect={pct === 100} />}

          {/* Interactive Spring Shield Emblem (Click to Replay Particle Burst!) */}
          <div className="relative z-10 flex flex-col items-center">
            <motion.button
              type="button"
              onClick={() => setReplayBurstKey((k) => k + 1)}
              whileHover={{ scale: 1.09, rotate: [0, -4, 4, 0] }}
              whileTap={{ scale: 0.92 }}
              transition={SPRING_BOUNCY}
              title="Tap to celebrate again!"
              aria-label="Replay celebratory particle burst"
              className="relative w-20 h-20 rounded-2xl bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 text-white shadow-[0_14px_34px_-10px_rgba(16,185,129,0.65)] flex items-center justify-center cursor-pointer"
            >
              {/* Dual Expanding Shockwave Halo Rings */}
              {!reduceMotion && (
                <>
                  <motion.span
                    key={`halo-a-${replayBurstKey}`}
                    initial={{ scale: 0.85, opacity: 0.7 }}
                    animate={{ scale: 2.1, opacity: 0 }}
                    transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-emerald-400"
                  />
                  <motion.span
                    key={`halo-b-${replayBurstKey}`}
                    initial={{ scale: 0.9, opacity: 0.55 }}
                    animate={{ scale: 2.55, opacity: 0 }}
                    transition={{ duration: 1.15, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-[#e54d2e]"
                  />
                </>
              )}

              {/* Animated Drawing SVG Shield Checkmark */}
              <svg
                width="44"
                height="44"
                viewBox="0 0 44 44"
                fill="none"
                aria-hidden="true"
                className="relative z-10"
              >
                <motion.path
                  key={`shield-${replayBurstKey}`}
                  d="M22 4L7 10.5V21C7 30.8 13.4 38.2 22 40.5C30.6 38.2 37 30.8 37 21V10.5L22 4Z"
                  stroke="rgba(255,255,255,0.92)"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="rgba(255,255,255,0.12)"
                  initial={reduceMotion ? false : { pathLength: 0, opacity: 0.4 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                />
                <motion.path
                  key={`check-${replayBurstKey}`}
                  d="M15.5 22.5L20 27L29 17.5"
                  stroke="#ffffff"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={reduceMotion ? false : { pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ delay: 0.25, duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
                />
              </svg>
            </motion.button>

            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...SPRING_CARD, delay: 0.12 }}
              className="mt-4 space-y-1.5 max-w-lg"
            >
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--green-dark)] bg-[var(--green-soft)] border border-[var(--green)]/30 px-2.5 py-0.5 rounded-md">
                <Sparkles className="w-3.5 h-3.5" />
                {sessionLabel} Complete
              </div>
              <h1 className="text-2xl lg:text-[28px] font-bold text-[var(--ink)] tracking-tight">
                {headline}
              </h1>
              <p className="text-sm text-[var(--dim)] leading-relaxed">{subtitle}</p>
            </motion.div>
          </div>

          {/* Staggered Spring Metric Tiles */}
          <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            {[
              { label: 'Audit score', value: `${pct}%`, accent: 'text-[var(--green-dark)]' },
              { label: 'Mitigated', value: `${correctCount}/${total}`, accent: 'text-[var(--ink)]' },
              {
                label: 'Total mastery',
                value: `${clearedCount}/${totalChallenges}`,
                accent: 'text-[var(--pri-text)]',
              },
              { label: 'Best score', value: `${stats.bestPct}%`, accent: 'text-sky-600 dark:text-sky-400' },
            ].map((tile, idx) => (
              <motion.div
                key={tile.label}
                initial={{ opacity: 0, y: 12, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ ...SPRING_BOUNCY, delay: 0.16 + idx * 0.06 }}
                className="rounded-xl bg-[var(--surface-2)] border border-[var(--line)] px-3 py-3 text-center tabular-nums"
              >
                <div className={`text-xl font-bold font-code ${tile.accent}`}>{tile.value}</div>
                <div className="text-[11px] text-[var(--muted)] mt-0.5">{tile.label}</div>
              </motion.div>
            ))}
          </div>

          {/* Action Buttons */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...SPRING_CARD, delay: 0.3 }}
            className="relative z-10 flex flex-wrap items-center justify-center gap-3 pt-2"
          >
            {missedChallenges.length > 0 && (
              <motion.button
                type="button"
                whileHover={{ y: -1.5, scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                transition={SPRING_SNAPPY}
                onClick={() => startSession(missedChallenges, 'Missed Threats Retry')}
                className="btn-primary text-sm px-5 py-2.5"
              >
                <RotateCcw className="w-4 h-4" />
                Retry {missedChallenges.length} missed{' '}
                {missedChallenges.length === 1 ? 'threat' : 'threats'}
              </motion.button>
            )}

            <motion.button
              type="button"
              whileHover={{ y: -1.5, scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              transition={SPRING_SNAPPY}
              onClick={() =>
                startSession(
                  sessionItems.map((i) => i.challenge),
                  sessionLabel
                )
              }
              className={missedChallenges.length === 0 ? 'btn-primary text-sm px-5 py-2.5' : 'btn-flat text-sm px-4 py-2.5'}
            >
              <ShieldCheck className="w-4 h-4" />
              Run audit again
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ y: -1.5 }}
              whileTap={{ scale: 0.97 }}
              transition={SPRING_SNAPPY}
              onClick={() => setStage('hub')}
              className="btn-flat text-sm px-4 py-2.5"
            >
              <ArrowLeft className="w-4 h-4" />
              Security Hub
            </motion.button>
          </motion.div>
        </motion.section>

        {/* Session Breakdown List */}
        <section className="surface-card rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-[var(--ink)] tracking-tight">
            Audit breakdown ({sessionItems.length})
          </h2>
          <div className="divide-y divide-[var(--line-subtle)]">
            {sessionItems.map((item, idx) => {
              const res = results[idx];
              const ok = Boolean(res?.correct);
              return (
                <motion.div
                  key={item.challenge.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ ...SPRING_CARD, delay: 0.05 * idx }}
                  className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {ok ? (
                      <CheckCircle2 className="w-4 h-4 text-[var(--green)] shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-[var(--danger)] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--ink)] truncate">
                        {item.challenge.title}
                      </div>
                      <div className="text-xs text-[var(--muted)] truncate">
                        {item.challenge.aiPromptTip}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded border shrink-0 ${CATEGORY_BADGE_STYLES[item.challenge.category]}`}
                  >
                    {CATEGORY_SHORT_LABELS[item.challenge.category]}
                  </span>
                </motion.div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  // ==================== STAGE 2: ACTIVE SECURITY AUDIT CHALLENGE ====================
  if (!currentItem || !currentChallenge) {
    return null;
  }

  const totalSteps = sessionItems.length;
  const progressPct = Math.round(
    ((currentIdx + (selectedDisplayIdx !== null ? 1 : 0)) / totalSteps) * 100
  );
  const answered = selectedDisplayIdx !== null;
  const chosenOrigIdx = answered ? currentItem.optionOrder[selectedDisplayIdx] : null;
  const isCorrect = answered && chosenOrigIdx === currentChallenge.correctIndex;
  const CatIcon = CATEGORY_ICONS[currentChallenge.category];

  return (
    <div className="max-w-4xl mx-auto px-5 lg:px-8 py-6 space-y-5">
      {/* Audit Header + Spring Progress Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setStage('hub')}
          className="btn-flat text-xs px-3 py-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Exit audit
        </button>

        <div className="flex-1 min-w-[180px] max-w-md flex items-center gap-3">
          <div className="flex-1 h-2 rounded-full bg-[var(--surface-subtle)] border border-[var(--line)] overflow-hidden">
            <motion.div
              animate={{ width: `${Math.max(progressPct, 5)}%` }}
              transition={SPRING_CARD}
              className="h-full rounded-full progress-fill-live"
            />
          </div>
          <span className="text-xs font-code font-semibold text-[var(--dim)] tabular-nums shrink-0">
            {currentIdx + 1} / {totalSteps}
          </span>
        </div>

        {/* Spring-Popping Score Badge */}
        <motion.div
          key={`score-${correctSoFar}`}
          initial={{ scale: 1.2 }}
          animate={{ scale: 1 }}
          transition={SPRING_BOUNCY}
          className="inline-flex items-center gap-1.5 text-xs font-semibold font-code px-3 py-1.5 rounded-lg bg-[var(--green-soft)] text-[var(--green-dark)] border border-[var(--green)]/30 tabular-nums"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          {correctSoFar} mitigated
        </motion.div>
      </div>

      {/* Directional Spring Challenge Card */}
      <AnimatePresence mode="wait" custom={direction}>
        <motion.div
          key={currentChallenge.id}
          initial={{ opacity: 0, x: direction * 28, scale: 0.985 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: direction * -28, scale: 0.985 }}
          transition={SPRING_CARD}
          className="space-y-5"
        >
          {/* Challenge Overview & Vulnerable Code Panel */}
          <div className="surface-card rounded-2xl overflow-hidden">
            <div className="p-5 lg:p-6 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-md border ${CATEGORY_BADGE_STYLES[currentChallenge.category]}`}
                  >
                    <CatIcon className="w-3.5 h-3.5" />
                    {CATEGORY_SHORT_LABELS[currentChallenge.category]} Audit
                  </span>
                  <span
                    className={`text-xs font-medium px-2 py-0.5 rounded-md border ${DIFFICULTY_STYLES[currentChallenge.difficulty]}`}
                  >
                    {currentChallenge.difficulty}
                  </span>
                  {clearedSet.has(currentChallenge.id) && (
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--green-dark)]">
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Cleared · Reviewing saved answer
                      </span>
                      {selectedDisplayIdx !== null && (
                        <button
                          type="button"
                          onClick={() => setSelectedDisplayIdx(null)}
                          className="text-[11px] font-semibold text-[var(--dim)] hover:text-[var(--ink)] underline cursor-pointer"
                        >
                          Try fresh
                        </button>
                      )}
                    </span>
                  )}
                </div>

                <span className="text-xs font-medium text-[var(--muted)]">{sessionLabel}</span>
              </div>

              <div>
                <h1 className="text-xl lg:text-2xl font-bold text-[var(--ink)] tracking-tight leading-snug">
                  {currentChallenge.title}
                </h1>
                <p className="text-sm text-[var(--dim)] mt-1 leading-relaxed">
                  {currentChallenge.aiContext}
                </p>
              </div>

              {/* Vulnerable Code Block (Strictly Safe React Text) */}
              <div className="rounded-xl overflow-hidden border border-[var(--code-border)] bg-[var(--code-bg)]">
                <div className="px-3.5 py-2 border-b border-[var(--code-border)] bg-[var(--surface-2)] flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-rose-600 dark:text-rose-400">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    AI-generated snippet under review
                  </span>
                  <span className="font-code text-[11px] uppercase text-[var(--muted)]">
                    {currentChallenge.codeLang}
                  </span>
                </div>
                <pre className="p-4 text-[13px] leading-relaxed font-code text-[var(--ink)] overflow-x-auto m-0">
                  <code>{currentChallenge.vulnerableCode}</code>
                </pre>
              </div>

              {/* Spring-Collapsible Attacker Payload Inspector */}
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowPayload((v) => !v)}
                  aria-expanded={showPayload}
                  className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/[0.08] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Bug className="w-3.5 h-3.5 shrink-0" />
                    {showPayload
                      ? 'Hide attacker payload simulation'
                      : 'Inspect how an attacker exploits this snippet'}
                  </span>
                  <motion.span
                    animate={{ rotate: showPayload ? 180 : 0 }}
                    transition={SPRING_SNAPPY}
                    className="inline-flex"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </motion.span>
                </button>

                <AnimatePresence initial={false}>
                  {showPayload && (
                    <motion.div
                      key="payload-drawer"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={SPRING_CARD}
                      className="overflow-hidden"
                    >
                      <div className="px-4 pb-4 pt-2 border-t border-amber-500/20 space-y-2.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                          Example malicious payload
                        </div>
                        <pre className="p-3 rounded-lg bg-[var(--console-bg)] text-[var(--console-ink)] font-code text-xs overflow-x-auto m-0">
                          <code>{currentChallenge.attackerPayload}</code>
                        </pre>
                        <p className="text-xs text-[var(--dim)] leading-relaxed">
                          <strong className="font-semibold text-[var(--ink)]">Impact: </strong>
                          <InlineCodeText text={currentChallenge.attackerImpact} />
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* Mitigation Question & Shuffled Answer Choices */}
          <div className="surface-card rounded-2xl p-5 lg:p-6 space-y-4">
            <h2 className="text-[15.5px] font-bold text-[var(--ink)] leading-snug">
              <InlineCodeText text={currentChallenge.question} />
            </h2>

            <div className="space-y-2.5">
              {currentItem.optionOrder.map((origIdx, displayIdx) => {
                const label = currentChallenge.options[origIdx];
                const isSelected = selectedDisplayIdx === displayIdx;
                const isRightOption = origIdx === currentChallenge.correctIndex;

                let stateClasses =
                  'bg-[var(--surface)] border-[var(--line)] hover:border-[var(--sky)] hover:bg-[var(--surface-hover)]';
                if (answered) {
                  if (isRightOption) {
                    stateClasses =
                      'bg-[var(--green-soft)] border-[var(--green)] text-[var(--ink)] animate-success-glow';
                  } else if (isSelected && !isRightOption) {
                    stateClasses =
                      'bg-[var(--danger-soft)] border-[var(--danger)] text-[var(--ink)] animate-shake';
                  } else {
                    stateClasses = 'bg-[var(--surface-2)] border-[var(--line-subtle)] opacity-60';
                  }
                }

                return (
                  <motion.button
                    key={`${currentChallenge.id}-opt-${origIdx}`}
                    type="button"
                    disabled={answered}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ ...SPRING_CARD, delay: displayIdx * 0.045 }}
                    whileHover={answered ? undefined : { x: 4 }}
                    whileTap={answered ? undefined : { scale: 0.985 }}
                    onClick={() => handleSelectOption(displayIdx)}
                    className={`w-full rounded-xl border p-3.5 text-left transition-colors flex items-start gap-3 ${
                      answered ? 'cursor-default' : 'cursor-pointer'
                    } ${stateClasses}`}
                  >
                    <span
                      className={`w-6 h-6 rounded-md text-xs font-code font-bold flex items-center justify-center shrink-0 mt-0.5 border ${
                        answered && isRightOption
                          ? 'bg-[var(--green)] text-white border-[var(--green)]'
                          : answered && isSelected && !isRightOption
                            ? 'bg-[var(--danger)] text-white border-[var(--danger)]'
                            : 'bg-[var(--surface-subtle)] text-[var(--dim)] border-[var(--line)]'
                      }`}
                    >
                      {answered && isRightOption ? (
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      ) : answered && isSelected && !isRightOption ? (
                        <XCircle className="w-3.5 h-3.5" />
                      ) : (
                        OPTION_LETTERS[displayIdx]
                      )}
                    </span>
                    <span className="text-[13.5px] leading-relaxed text-[var(--ink)] flex-1">
                      <InlineCodeText text={label} />
                    </span>
                  </motion.button>
                );
              })}
            </div>

            {/* Post-Answer Feedback, Mini Particle Burst, Hardened Code & AI Prompt Tip */}
            <AnimatePresence>
              {answered && (
                <motion.div
                  key="audit-feedback"
                  initial={{ opacity: 0, y: 14, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={SPRING_BOUNCY}
                  aria-live="polite"
                  className="relative pt-2 space-y-4"
                >
                  {/* Per-Challenge Celebratory Particle Burst on Correct Mitigation */}
                  {isCorrect && !reduceMotion && <MitigationMiniBurst burstKey={miniBurstKey} />}

                  <div
                    className={`rounded-xl border p-4 space-y-1.5 ${
                      isCorrect
                        ? 'bg-[var(--green-soft)] border-[var(--green)]/45'
                        : 'bg-[var(--danger-soft)] border-[var(--danger)]/45'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-sm text-[var(--ink)]">
                      {isCorrect ? (
                        <>
                          <ShieldCheck className="w-4 h-4 text-[var(--green-dark)] shrink-0" />
                          <span>Threat Mitigated!</span>
                        </>
                      ) : (
                        <>
                          <ShieldAlert className="w-4 h-4 text-[var(--danger)] shrink-0" />
                          <span>Not quite — here is why the loophole stayed open</span>
                        </>
                      )}
                    </div>
                    <p className="text-xs sm:text-[13px] text-[var(--dim)] leading-relaxed">
                      <InlineCodeText text={currentChallenge.explanation} />
                    </p>
                  </div>

                  {/* Hardened Code Solution */}
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ ...SPRING_CARD, delay: 0.08 }}
                    className="rounded-xl overflow-hidden border border-[var(--green)]/35 bg-[var(--code-bg)]"
                  >
                    <div className="px-3.5 py-2 border-b border-[var(--green)]/25 bg-[var(--green-soft)] flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--green-dark)]">
                        <Shield className="w-3.5 h-3.5" />
                        Hardened implementation
                      </span>
                      <span className="font-code text-[11px] uppercase text-[var(--green-dark)]">
                        {currentChallenge.codeLang}
                      </span>
                    </div>
                    <pre className="p-4 text-[13px] leading-relaxed font-code text-[var(--ink)] overflow-x-auto m-0">
                      <code>{currentChallenge.hardenedCode}</code>
                    </pre>
                  </motion.div>

                  {/* Pinpoint Prompt for AI */}
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ ...SPRING_CARD, delay: 0.14 }}
                    className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--pri-text)] uppercase tracking-wide">
                        <Terminal className="w-3.5 h-3.5" />
                        Pinpoint prompt to tell AI
                      </div>
                      <p className="text-xs sm:text-[13px] text-[var(--ink)] font-medium leading-relaxed">
                        “{currentChallenge.aiPromptTip}”
                      </p>
                    </div>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.92 }}
                      transition={SPRING_SNAPPY}
                      onClick={() => void handleCopyPrompt(currentChallenge.aiPromptTip)}
                      className="btn-flat text-xs px-3 py-1.5 shrink-0"
                    >
                      {copiedPrompt ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[var(--green)]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy prompt
                        </>
                      )}
                    </motion.button>
                  </motion.div>

                  <div className="flex justify-end pt-1">
                    <motion.button
                      type="button"
                      whileHover={{ y: -1.5, scale: 1.02 }}
                      whileTap={{ scale: 0.96 }}
                      transition={SPRING_SNAPPY}
                      onClick={handleNext}
                      className="btn-primary text-sm px-5 py-2.5"
                    >
                      {currentIdx + 1 < totalSteps ? (
                        <>
                          Next threat
                          <ArrowRight className="w-4 h-4" />
                        </>
                      ) : (
                        <>
                          Complete audit
                          <Sparkles className="w-4 h-4" />
                        </>
                      )}
                    </motion.button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/* ==================== VISUAL CELEBRATION COMPONENTS ==================== */

const MINI_PARTICLES = Array.from({ length: 22 }, (_, i) => {
  const angle = (i / 22) * Math.PI * 2 + (i % 2 === 0 ? 0.14 : -0.1);
  const dist = 54 + (i % 4) * 28;
  const colors = ['#10b981', '#e54d2e', '#38bdf8', '#f59e0b', '#34d399'];
  return {
    id: i,
    tx: Math.cos(angle) * dist,
    ty: Math.sin(angle) * dist - 18,
    rot: (i % 2 === 0 ? 1 : -1) * (120 + (i % 5) * 45),
    size: i % 3 === 0 ? 8 : 6,
    isRect: i % 2 === 0,
    color: colors[i % colors.length],
    delay: (i % 4) * 0.025,
  };
});

const MINI_TOKENS = [
  { text: 'PATCHED', x: -78, y: -44, delay: 0.04 },
  { text: 'SAFE', x: 76, y: -48, delay: 0.09 },
  { text: 'BLOCKED', x: -42, y: -64, delay: 0.13 },
  { text: '✓', x: 38, y: -60, delay: 0.06 },
];

function MitigationMiniBurst({ burstKey }: { burstKey: number }) {
  return (
    <div
      key={burstKey}
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-8 z-20 -translate-x-1/2"
    >
      {/* Crisp Emerald Shockwave Ring */}
      <motion.span
        initial={{ scale: 0.2, opacity: 0.85 }}
        animate={{ scale: 3.1, opacity: 0 }}
        transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        className="absolute -left-5 -top-5 w-10 h-10 rounded-full border-2 border-emerald-400"
      />

      {MINI_PARTICLES.map((p) => (
        <motion.span
          key={p.id}
          initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
          animate={{
            x: p.tx,
            y: [0, p.ty, p.ty + 26],
            scale: [0, 1.25, 0.2],
            opacity: [1, 1, 0],
            rotate: p.rot,
          }}
          transition={{
            duration: 0.78,
            delay: p.delay,
            ease: [0.16, 1, 0.3, 1],
          }}
          style={{
            width: p.isRect ? p.size * 1.4 : p.size,
            height: p.size,
            backgroundColor: p.color,
            borderRadius: p.isRect ? 2 : 999,
          }}
          className="absolute -left-1 -top-1 block"
        />
      ))}

      {MINI_TOKENS.map((tok) => (
        <motion.span
          key={tok.text}
          initial={{ x: 0, y: 0, scale: 0.6, opacity: 0 }}
          animate={{ x: tok.x, y: tok.y, scale: [0.7, 1.08, 0.96], opacity: [0, 1, 0] }}
          transition={{ duration: 0.92, delay: tok.delay, ease: [0.16, 1, 0.3, 1] }}
          className="absolute -translate-x-1/2 font-code text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--green)]/40 text-[var(--green-dark)] shadow-xs whitespace-nowrap"
        >
          {tok.text}
        </motion.span>
      ))}
    </div>
  );
}

const GRAND_SHARDS = Array.from({ length: 36 }, (_, i) => {
  const angle = (i / 36) * Math.PI * 2 + (i % 3) * 0.08;
  const dist = 95 + (i % 5) * 42;
  const colors = ['#10b981', '#e54d2e', '#38bdf8', '#f59e0b', '#34d399', '#818cf8'];
  return {
    id: i,
    tx: Math.cos(angle) * dist,
    ty: Math.sin(angle) * dist - 28,
    rot: (i % 2 === 0 ? 1 : -1) * (160 + (i % 6) * 55),
    w: i % 3 === 0 ? 10 : 7,
    h: i % 3 === 0 ? 5 : 7,
    circle: i % 3 === 1,
    color: colors[i % colors.length],
    delay: (i % 2 === 0 ? 0 : 0.14) + (i % 5) * 0.02,
  };
});

const GRAND_BADGES = [
  { text: 'XSS ✓', x: -158, y: -74, delay: 0.08 },
  { text: 'CSRF ✓', x: 158, y: -70, delay: 0.12 },
  { text: 'SQLi ✓', x: -132, y: 24, delay: 0.18 },
  { text: 'PATCHED', x: 138, y: 26, delay: 0.16 },
  { text: 'SAFE', x: -78, y: -102, delay: 0.22 },
  { text: 'LOCKED', x: 82, y: -104, delay: 0.25 },
  { text: '403', x: -190, y: -22, delay: 0.28 },
  { text: '?', x: 192, y: -20, delay: 0.2 },
];

function AuditCelebrationBurst({ burstKey, perfect }: { burstKey: number; perfect: boolean }) {
  return (
    <div
      key={burstKey}
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-[76px] z-0 -translate-x-1/2"
    >
      {GRAND_SHARDS.map((p) => (
        <motion.span
          key={p.id}
          initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
          animate={{
            x: p.tx * (perfect ? 1.12 : 0.96),
            y: [0, p.ty, p.ty + 54],
            scale: [0, 1.3, 0.3],
            opacity: [1, 1, 0],
            rotate: p.rot,
          }}
          transition={{
            duration: 1.25,
            delay: p.delay,
            ease: [0.16, 1, 0.3, 1],
          }}
          style={{
            width: p.w,
            height: p.h,
            backgroundColor: p.color,
            borderRadius: p.circle ? 999 : 2,
          }}
          className="absolute -left-1 -top-1 block"
        />
      ))}

      {GRAND_BADGES.map((badge) => (
        <motion.span
          key={badge.text}
          initial={{ x: 0, y: 0, scale: 0.4, opacity: 0 }}
          animate={{
            x: badge.x,
            y: [0, badge.y, badge.y - 12],
            scale: [0.5, 1.08, 0.96],
            opacity: [0, 1, 1, 0],
          }}
          transition={{
            duration: 1.55,
            delay: badge.delay,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="hidden sm:inline-block absolute -translate-x-1/2 font-code text-[11px] font-bold px-2 py-0.5 rounded-md bg-[var(--surface)] border border-[var(--line-strong)] text-[var(--ink)] shadow-sm whitespace-nowrap"
        >
          {badge.text}
        </motion.span>
      ))}
    </div>
  );
}

function ClearanceRing({ pct, size = 72 }: { pct: number; size?: number }) {
  const stroke = 5.5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (Math.min(100, Math.max(0, pct)) / 100) * circ;

  return (
    <div
      className="relative hidden sm:flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#34d399"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          initial={{ strokeDashoffset: circ }}
          animate={{ strokeDashoffset: offset }}
          transition={{ type: 'spring', stiffness: 120, damping: 20 }}
        />
      </svg>
      <span className="absolute text-xs font-code font-semibold tabular-nums text-white">
        {pct}%
      </span>
    </div>
  );
}
