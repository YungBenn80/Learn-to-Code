import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Gauge,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useProgress } from '../context/ProgressContext';
import type { ActiveTutorContext } from './LessonPlayer';

const SPRING_SNAPPY = { type: 'spring' as const, stiffness: 420, damping: 26, mass: 0.75 };
const SPRING_BOUNCY = { type: 'spring' as const, stiffness: 340, damping: 16, mass: 0.85 };
const SPRING_CARD = { type: 'spring' as const, stiffness: 320, damping: 28, mass: 0.85 };

type KeyScope = 'raw-xff' | 'trusted-ip' | 'ip-and-email';

interface RedisDefenseConfig {
  capacity: number; // 2..20 tokens
  refillPerSec: number; // 0.2..3.0 tokens/sec
  keyScope: KeyScope;
  atomicLua: boolean;
  ttlEnabled: boolean;
  botTokenVerify: boolean;
}

const WEAK_DEFAULT_CONFIG: RedisDefenseConfig = {
  capacity: 20,
  refillPerSec: 2.5,
  keyScope: 'raw-xff',
  atomicLua: false,
  ttlEnabled: false,
  botTokenVerify: false,
};

const HARDENED_FALLBACK_CONFIG: RedisDefenseConfig = {
  capacity: 8,
  refillPerSec: 0.5,
  keyScope: 'ip-and-email',
  atomicLua: true,
  ttlEnabled: true,
  botTokenVerify: true,
};

const REDIS_LAB_STORAGE_KEY = 'learn_to_code_redis_lab_v1';

interface TrafficTestReport {
  humanAllowedPct: number;
  botBlockedPct: number;
  raceLeaks: number;
  memorySafe: boolean;
  passed: boolean;
  humanTokensRemaining: number;
  botTokensRemaining: number;
  redisKeyExample: string;
  commandsLog: { cmd: string; result: string; tone: 'ok' | 'warn' | 'block' }[];
  diagnostics: { label: string; ok: boolean; detail: string }[];
}

function evaluateRedisConfig(cfg: RedisDefenseConfig): TrafficTestReport {
  // 1. Legitimate human traffic (burst of 4 requests in 2 seconds)
  const humanNeed = 4;
  const humanAllowed = Math.min(humanNeed, Math.floor(cfg.capacity + cfg.refillPerSec * 2));
  const humanAllowedPct = Math.round((humanAllowed / humanNeed) * 100);
  const humanTokensRemaining = Math.max(0, Math.min(cfg.capacity, Math.round(cfg.capacity - humanNeed + cfg.refillPerSec)));

  // 2. Bot credential stuffing & scraper simulation (40 rapid requests across rotating IPs + 10 concurrent race hits)
  let botBlocked = 0;
  const totalBots = 40;
  let raceLeaks = 0;

  if (cfg.keyScope === 'raw-xff') {
    // Rotating X-Forwarded-For creates a brand-new bucket on every request!
    botBlocked = cfg.botTokenVerify ? 22 : 0;
  } else if (cfg.keyScope === 'trusted-ip') {
    // Distributed botnet rotates 6 real proxy IPs against the same victim email
    const leakedViaRotation = Math.min(totalBots, 6 * Math.min(cfg.capacity, 8));
    botBlocked = Math.max(0, totalBots - leakedViaRotation);
    if (cfg.botTokenVerify) botBlocked = Math.min(totalBots, botBlocked + 18);
  } else {
    // Scoped by trusted IP + normalized email -> all 40 attempts hit the victim account's bucket
    const allowedByBucket = Math.min(totalBots, Math.ceil(cfg.capacity + cfg.refillPerSec * 2));
    botBlocked = Math.max(0, totalBots - allowedByBucket);
    if (cfg.botTokenVerify) {
      // Server-side verified bot challenge token rejects automated curl/headless bots immediately
      botBlocked = Math.min(totalBots, Math.max(botBlocked, totalBots - 1));
    }
  }

  // Concurrent race condition (10 parallel POST requests hitting at the exact same millisecond)
  if (!cfg.atomicLua) {
    raceLeaks = Math.max(4, Math.min(9, cfg.capacity));
    botBlocked = Math.max(0, botBlocked - raceLeaks);
  }

  // Overly generous capacity/refill still lets too many bots slip through if bot check is off
  if (cfg.capacity > 12 && !cfg.botTokenVerify) {
    botBlocked = Math.min(botBlocked, 26);
  }

  const botBlockedPct = Math.min(100, Math.max(0, Math.round((botBlocked / totalBots) * 100)));
  const botTokensRemaining = cfg.keyScope === 'raw-xff' ? cfg.capacity - 1 : 0;

  const redisKeyExample =
    cfg.keyScope === 'raw-xff'
      ? 'rl:login:10.0.42.199 (spoofed XFF!)'
      : cfg.keyScope === 'trusted-ip'
        ? 'rl:login:198.51.100.14'
        : 'rl:login:198.51.100.14:victim@shop.dev';

  const diagnostics: TrafficTestReport['diagnostics'] = [
    {
      label: 'Human traffic served (100%)',
      ok: humanAllowedPct === 100,
      detail:
        humanAllowedPct === 100
          ? `Bucket capacity (${cfg.capacity}) absorbs a normal 4-request human burst cleanly.`
          : 'Bucket capacity is too small (< 4) and falsely throttled a normal human login flow.',
    },
    {
      label: 'Bot & credential-stuffing blocked (≥95%)',
      ok: botBlockedPct >= 95,
      detail:
        botBlockedPct >= 95
          ? 'Scoped Redis keys + tight token budget + server-verified bot challenge neutralized the bot wave.'
          : cfg.keyScope !== 'ip-and-email'
            ? 'Bots bypassed your rate limit by rotating headers/IPs. Scope keys by Trusted req.ip + Normalized Email.'
            : !cfg.botTokenVerify
              ? 'Tighten capacity (≤10) and enable server-side Bot Challenge Token verification to block automated scripts.'
              : 'Lower bucket capacity (≤10) or refill rate (≤1.0/s) so automated bursts drain immediately.',
    },
    {
      label: 'Zero concurrent race leaks (Atomic Lua)',
      ok: raceLeaks === 0,
      detail:
        raceLeaks === 0
          ? 'Redis EVAL Lua script refills and decrements tokens atomically in a single step.'
          : `${raceLeaks} parallel bot requests slipped through between separate GET and SET calls — switch to Atomic Lua.`,
    },
    {
      label: 'Redis memory bounded (EXPIRE TTL)',
      ok: cfg.ttlEnabled,
      detail:
        cfg.ttlEnabled
          ? 'EXPIRE 300 auto-evicts idle rate-limit hashes so Redis memory stays flat.'
          : 'Missing EXPIRE TTL: millions of one-off bot IP keys will stay in Redis RAM forever.',
    },
  ];

  const commandsLog: TrafficTestReport['commandsLog'] = [
    cfg.atomicLua
      ? {
          cmd: `EVALSHA <token_bucket_sha> 1 "${redisKeyExample}" ${cfg.capacity} ${cfg.refillPerSec} 1765429100`,
          result: '1 (allowed — atomic refill + decrement)',
          tone: 'ok',
        }
      : {
          cmd: `GET "${redisKeyExample}"  -->  SET "${redisKeyExample}" ${Math.max(0, cfg.capacity - 1)}`,
          result: `RACE LEAK (${raceLeaks} parallel hits read same count!)`,
          tone: 'warn',
        },
    cfg.ttlEnabled
      ? {
          cmd: `EXPIRE "${redisKeyExample}" 300`,
          result: '1 (TTL 300s attached)',
          tone: 'ok',
        }
      : {
          cmd: `TTL "${redisKeyExample}"`,
          result: '-1 (NO EXPIRATION — memory leak risk)',
          tone: 'warn',
        },
    cfg.botTokenVerify
      ? {
          cmd: `SET "bot:used:8f41c..." "1" EX 300 NX`,
          result: '403 Forbidden (bot missing valid signed challenge token)',
          tone: 'block',
        }
      : {
          cmd: `POST /api/auth/login (headless bot burst x40)`,
          result:
            botBlockedPct >= 95
              ? '429 Too Many Requests + Retry-After: 30'
              : `200 OK (${100 - botBlockedPct}% of bot attempts bypassed limit)`,
          tone: botBlockedPct >= 95 ? 'block' : 'warn',
        },
  ];

  const passed =
    humanAllowedPct === 100 &&
    botBlockedPct >= 95 &&
    raceLeaks === 0 &&
    cfg.ttlEnabled;

  return {
    humanAllowedPct,
    botBlockedPct,
    raceLeaks,
    memorySafe: cfg.ttlEnabled,
    passed,
    humanTokensRemaining,
    botTokensRemaining,
    redisKeyExample,
    commandsLog,
    diagnostics,
  };
}

function loadSavedRedisConfig(): RedisDefenseConfig | null {
  try {
    const raw = localStorage.getItem(REDIS_LAB_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RedisDefenseConfig>;
    if (typeof parsed.capacity === 'number' && typeof parsed.refillPerSec === 'number') {
      return {
        capacity: parsed.capacity,
        refillPerSec: parsed.refillPerSec,
        keyScope:
          parsed.keyScope === 'raw-xff' || parsed.keyScope === 'trusted-ip' || parsed.keyScope === 'ip-and-email'
            ? parsed.keyScope
            : 'ip-and-email',
        atomicLua: Boolean(parsed.atomicLua),
        ttlEnabled: Boolean(parsed.ttlEnabled),
        botTokenVerify: Boolean(parsed.botTokenVerify),
      };
    }
    return null;
  } catch {
    return null;
  }
}

interface RedisTokenChallengeLabProps {
  completed: boolean;
  onComplete: () => void;
  onExit: () => void;
  onContextChange?: (ctx: ActiveTutorContext) => void;
}

export function RedisTokenChallengeLab({
  completed,
  onComplete,
  onExit,
  onContextChange,
}: RedisTokenChallengeLabProps) {
  const { reduceMotion } = useProgress();
  const [cfg, setCfg] = useState<RedisDefenseConfig>(() => {
    const saved = loadSavedRedisConfig();
    if (saved) return saved;
    return completed ? HARDENED_FALLBACK_CONFIG : WEAK_DEFAULT_CONFIG;
  });
  const [hasTested, setHasTested] = useState<boolean>(completed);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [burstKey, setBurstKey] = useState<number>(0);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [copiedPrompt, setCopiedPrompt] = useState<boolean>(false);

  const report = useMemo(() => evaluateRedisConfig(cfg), [cfg]);

  const generatedSnippet = useMemo(() => {
    const keyExpr =
      cfg.keyScope === 'ip-and-email'
        ? '`rl:login:${req.ip}:${emailKey}`'
        : cfg.keyScope === 'trusted-ip'
          ? '`rl:login:${req.ip}`'
          : '`rl:login:${req.headers["x-forwarded-for"]}` // Unsafe: spoofable!';

    return `// Atomic Redis Token Bucket + Bot Challenge Guard
const LUA_TOKEN_BUCKET = \`
  local key = KEYS[1]
  local cap, refill, now = tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3])
  local d = redis.call("HMGET", key, "tokens", "ts")
  local tokens = math.min(cap, (tonumber(d[1]) or cap) + (now - (tonumber(d[2]) or now)) * refill)
  if tokens < 1 then return 0 end
  redis.call("HSET", key, "tokens", tokens - 1, "ts", now)
  ${cfg.ttlEnabled ? 'redis.call("EXPIRE", key, 300)' : '-- WARNING: missing EXPIRE TTL causes Redis memory leak!'}
  return 1
\`;

app.set("trust proxy", 1);
app.post("/api/auth/login", async (req, res) => {
  const emailKey = String(req.body.email || "").toLowerCase().trim();
  const allowed = await redis.eval(
    LUA_TOKEN_BUCKET, 1, ${keyExpr}, ${cfg.capacity}, ${cfg.refillPerSec}, Date.now() / 1000
  );
  if (!allowed) {
    return res.status(429).set("Retry-After", "30").json({ error: "Too many login attempts" });
  }
  ${
    cfg.botTokenVerify
      ? `const fresh = await redis.set(\`bot:used:\${sha256(req.body.botToken)}\`, "1", "EX", 300, "NX");
  if (!fresh || !(await verifyBotChallengeToken(req.body.botToken, req.ip))) {
    return res.status(403).json({ error: "Bot challenge verification failed" });
  }`
      : '// Tip: enable server-side bot challenge token verification'
  }
  return handleLogin(req, res);
});`;
  }, [cfg]);

  useEffect(() => {
    if (!onContextChange) return;
    onContextChange({
      lessonTitle: 'Security Audit · Redis Token Bucket & Bot Mitigation Lab',
      courseName: 'Security Audit Lab',
      stepType: 'redis-token-lab',
      stepPrompt: `Configuring Redis token bucket (cap=${cfg.capacity}, refill=${cfg.refillPerSec}/s, scope=${cfg.keyScope}, atomicLua=${cfg.atomicLua}, ttl=${cfg.ttlEnabled}, botToken=${cfg.botTokenVerify}).`,
      userCode: generatedSnippet,
      lastError: report.passed
        ? 'Defense passed all checks (100% humans served, >=95% bots blocked, 0 race leaks).'
        : report.diagnostics.filter((d) => !d.ok).map((d) => d.detail).join(' | '),
    });
  }, [cfg, generatedSnippet, onContextChange, report]);

  const handleRunTrafficTest = () => {
    setIsSimulating(true);
    window.setTimeout(() => {
      setIsSimulating(false);
      setHasTested(true);
      const nextReport = evaluateRedisConfig(cfg);
      if (nextReport.passed) {
        try {
          localStorage.setItem(REDIS_LAB_STORAGE_KEY, JSON.stringify(cfg));
        } catch {
          // ignore storage errors
        }
        setBurstKey((k) => k + 1);
        onComplete();
      }
    }, 320);
  };

  const handleResetWeak = () => {
    setCfg(WEAK_DEFAULT_CONFIG);
    setHasTested(false);
  };

  const handleCopy = (kind: 'code' | 'prompt') => {
    const text =
      kind === 'code'
        ? generatedSnippet
        : `Harden /api/auth/login with an atomic Redis Lua token bucket (capacity=${cfg.capacity}, refill=${cfg.refillPerSec}/s, EXPIRE 300s) keyed by trusted req.ip + normalized email, returning 429 with Retry-After, plus single-use server-verified bot challenge tokens stored via Redis SET NX EX.`;
    navigator.clipboard?.writeText(text).catch(() => {});
    if (kind === 'code') {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1600);
    } else {
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 1600);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-5 lg:px-8 py-7 space-y-6">
      {/* Top Navigation & Status */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onExit} className="btn-flat text-xs px-3 py-1.5">
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Security Hub
        </button>

        <div className="flex items-center gap-3 text-xs tabular-nums">
          {completed && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--green-dark)]">
              <CheckCircle2 className="w-4 h-4" />
              Challenge cleared · Reviewing saved Redis config
            </span>
          )}
          <button type="button" onClick={handleResetWeak} className="btn-flat text-xs px-3 py-1.5">
            <RotateCcw className="w-3.5 h-3.5" />
            Reset defaults
          </button>
        </div>
      </div>

      {/* Hero Header */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SPRING_CARD}
        className="surface-card rounded-2xl p-5 lg:p-6 space-y-2.5"
      >
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
            <Gauge className="w-3.5 h-3.5" />
            Interactive Redis Token Bucket Challenge
          </span>
          <span aria-hidden="true">·</span>
          <span>Rate Limiting &amp; Bot Mitigation</span>
          <span aria-hidden="true">·</span>
          <span>Goal: 100% humans served · ≥95% bots blocked · 0 race leaks</span>
        </div>
        <h1 className="text-xl lg:text-2xl font-bold text-[var(--ink)] tracking-tight">
          Defend `/api/auth/login` with Atomic Redis Tokens
        </h1>
        <p className="text-xs sm:text-[13px] text-[var(--dim)] max-w-3xl leading-relaxed">
          Tune the Redis token bucket parameters, key scoping, atomic Lua execution, key TTL, and server-verified bot challenge guard below — then run the live traffic attack to verify your configuration stops spoofed-IP bots and concurrent race conditions without locking out real users.
        </p>
      </motion.section>

      {/* Two-Zone Lab Split: Left Controls | Right Live Token Visualizer & Results */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left 6 Columns: Interactive Redis & Bot Defense Controls */}
        <section className="lg:col-span-6 surface-card rounded-2xl p-5 space-y-5">
          <div className="space-y-4">
            {/* Slider 1: Bucket Capacity */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <label htmlFor="redis-cap-slider" className="font-semibold text-[var(--ink)]">
                  Bucket capacity (burst tokens)
                </label>
                <span className="font-code font-bold text-[var(--pri-text)]">{cfg.capacity} tokens</span>
              </div>
              <input
                id="redis-cap-slider"
                type="range"
                min={2}
                max={20}
                step={1}
                value={cfg.capacity}
                onChange={(e) => setCfg((prev) => ({ ...prev, capacity: Number(e.target.value) }))}
                className="w-full accent-[var(--pri)] cursor-pointer"
              />
              <div className="flex justify-between text-[10.5px] text-[var(--muted)]">
                <span>2 (strict — risks human 429)</span>
                <span>6–10 (sweet spot)</span>
                <span>20 (too loose)</span>
              </div>
            </div>

            {/* Slider 2: Refill Rate */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <label htmlFor="redis-refill-slider" className="font-semibold text-[var(--ink)]">
                  Token refill rate
                </label>
                <span className="font-code font-bold text-[var(--sky-deep)]">
                  {cfg.refillPerSec.toFixed(1)} tokens/sec
                </span>
              </div>
              <input
                id="redis-refill-slider"
                type="range"
                min={0.2}
                max={3.0}
                step={0.1}
                value={cfg.refillPerSec}
                onChange={(e) =>
                  setCfg((prev) => ({ ...prev, refillPerSec: Number(Number(e.target.value).toFixed(1)) }))
                }
                className="w-full accent-[var(--sky)] cursor-pointer"
              />
            </div>

            {/* Key Scoping Strategy */}
            <div className="space-y-2 pt-1 border-t border-[var(--line-subtle)]">
              <div className="text-xs font-semibold text-[var(--ink)]">Redis bucket key scoping</div>
              <div className="grid grid-cols-1 gap-2">
                {([
                  {
                    id: 'raw-xff' as KeyScope,
                    title: 'Raw X-Forwarded-For header',
                    desc: 'Attacker rotates fake header strings to get a fresh bucket on every hit.',
                  },
                  {
                    id: 'trusted-ip' as KeyScope,
                    title: 'Trusted req.ip only',
                    desc: 'Stops header spoofing, but a multi-IP botnet can still stuff one user email.',
                  },
                  {
                    id: 'ip-and-email' as KeyScope,
                    title: 'Trusted req.ip + Normalized Email',
                    desc: 'Caps attempts per proxy-verified IP AND protects target accounts from distributed stuffing.',
                  },
                ]).map((opt) => {
                  const active = cfg.keyScope === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setCfg((prev) => ({ ...prev, keyScope: opt.id }))}
                      className={`rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--pri-soft)] border-[var(--pri)]/50'
                          : 'bg-[var(--surface-2)] border-[var(--line-subtle)] hover:border-[var(--line-strong)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--ink)]">{opt.title}</span>
                        {active && <Check className="w-3.5 h-3.5 text-[var(--pri-text)] shrink-0" />}
                      </div>
                      <p className="text-[11px] text-[var(--dim)] mt-0.5 leading-snug">{opt.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3 Security Guard Switches */}
            <div className="space-y-2 pt-1 border-t border-[var(--line-subtle)]">
              <div className="text-xs font-semibold text-[var(--ink)]">Hardening switches</div>

              <label className="flex items-start justify-between gap-3 rounded-xl border border-[var(--line-subtle)] bg-[var(--surface-2)] px-3.5 py-2.5 cursor-pointer">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-[var(--ink)]">
                    Atomic Redis Lua script (EVAL)
                  </div>
                  <div className="text-[11px] text-[var(--dim)]">
                    Eliminates parallel GET → SET race conditions when bots fire 10+ concurrent logins.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={cfg.atomicLua}
                  onChange={(e) => setCfg((prev) => ({ ...prev, atomicLua: e.target.checked }))}
                  className="mt-0.5 w-4 h-4 accent-[var(--pri)] cursor-pointer shrink-0"
                />
              </label>

              <label className="flex items-start justify-between gap-3 rounded-xl border border-[var(--line-subtle)] bg-[var(--surface-2)] px-3.5 py-2.5 cursor-pointer">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-[var(--ink)]">
                    Attach EXPIRE 300s TTL to keys
                  </div>
                  <div className="text-[11px] text-[var(--dim)]">
                    Automatically expires idle token buckets so bot floods cannot exhaust Redis RAM.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={cfg.ttlEnabled}
                  onChange={(e) => setCfg((prev) => ({ ...prev, ttlEnabled: e.target.checked }))}
                  className="mt-0.5 w-4 h-4 accent-[var(--pri)] cursor-pointer shrink-0"
                />
              </label>

              <label className="flex items-start justify-between gap-3 rounded-xl border border-[var(--line-subtle)] bg-[var(--surface-2)] px-3.5 py-2.5 cursor-pointer">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-[var(--ink)]">
                    Server-verified Bot Challenge Token + SET NX
                  </div>
                  <div className="text-[11px] text-[var(--dim)]">
                    Requires a one-time cryptographic bot token verified server-side and locked against replay in Redis.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={cfg.botTokenVerify}
                  onChange={(e) => setCfg((prev) => ({ ...prev, botTokenVerify: e.target.checked }))}
                  className="mt-0.5 w-4 h-4 accent-[var(--pri)] cursor-pointer shrink-0"
                />
              </label>
            </div>
          </div>

          <motion.button
            type="button"
            disabled={isSimulating}
            whileHover={{ y: -1.5, scale: 1.01 }}
            whileTap={{ scale: 0.97 }}
            transition={SPRING_SNAPPY}
            onClick={handleRunTrafficTest}
            className="btn-primary w-full py-2.5 text-sm"
          >
            <Play className="w-4 h-4 fill-current" />
            {isSimulating ? 'Simulating bot & human flood...' : 'Run Bot & Human Traffic Audit'}
          </motion.button>
        </section>

        {/* Right 6 Columns: Live Token Bucket Visualizer, Telemetry & Diagnostics */}
        <section className="lg:col-span-6 space-y-4">
          {/* Visual Token Bucket Gauges */}
          <div className="surface-card relative overflow-hidden rounded-2xl p-5 space-y-4">
            {!reduceMotion && burstKey > 0 && <RedisPassBurst key={burstKey} />}

            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-[var(--ink)] inline-flex items-center gap-1.5">
                <Database className="w-4 h-4 text-[var(--pri)]" />
                Live Redis Token Bucket State
              </div>
              <span className="font-code text-[11px] text-[var(--muted)] truncate max-w-[240px]">
                {report.redisKeyExample}
              </span>
            </div>

            {/* Animated Token Cells (Human vs Bot) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink)]">
                    <UserCheck className="w-3.5 h-3.5 text-[var(--green-dark)]" />
                    Human bucket
                  </span>
                  <span className="font-code font-bold text-[var(--green-dark)]">
                    {report.humanTokensRemaining}/{cfg.capacity}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1" aria-hidden="true">
                  {Array.from({ length: cfg.capacity }).map((_, i) => {
                    const filled = i < report.humanTokensRemaining;
                    return (
                      <motion.span
                        key={`h-${i}`}
                        layout
                        animate={{ scale: filled ? 1 : 0.78, opacity: filled ? 1 : 0.28 }}
                        transition={SPRING_BOUNCY}
                        className={`h-3.5 w-3.5 rounded-sm ${
                          filled ? 'bg-[var(--green)]' : 'bg-[var(--line-strong)]'
                        }`}
                      />
                    );
                  })}
                </div>
                <div className="text-[11px] text-[var(--dim)] tabular-nums">
                  Humans served: <strong className="text-[var(--ink)]">{report.humanAllowedPct}%</strong>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink)]">
                    <Bot className="w-3.5 h-3.5 text-[var(--pri)]" />
                    Bot flood bucket
                  </span>
                  <span className="font-code font-bold text-[var(--pri-text)]">
                    {report.botTokensRemaining}/{cfg.capacity}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1" aria-hidden="true">
                  {Array.from({ length: cfg.capacity }).map((_, i) => {
                    const filled = i < report.botTokensRemaining;
                    return (
                      <motion.span
                        key={`b-${i}`}
                        layout
                        animate={{ scale: filled ? 1 : 0.78, opacity: filled ? 1 : 0.28 }}
                        transition={SPRING_BOUNCY}
                        className={`h-3.5 w-3.5 rounded-sm ${
                          filled ? 'bg-amber-500' : 'bg-[var(--line-strong)]'
                        }`}
                      />
                    );
                  })}
                </div>
                <div className="text-[11px] text-[var(--dim)] tabular-nums">
                  Bots blocked: <strong className="text-[var(--ink)]">{report.botBlockedPct}%</strong> · Race leaks:{' '}
                  <strong className={report.raceLeaks > 0 ? 'text-[var(--danger)]' : 'text-[var(--green-dark)]'}>
                    {report.raceLeaks}
                  </strong>
                </div>
              </div>
            </div>

            {/* Redis Command Stream */}
            <div className="rounded-xl bg-[var(--console-bg)] border border-slate-800 p-3 space-y-1.5 font-code text-[11px]">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 flex items-center gap-1.5 pb-1 border-b border-slate-800">
                <Terminal className="w-3 h-3 text-emerald-400" />
                Simulated Redis Command Trace
              </div>
              {report.commandsLog.map((line, idx) => (
                <div key={idx} className="space-y-0.5">
                  <div className="text-slate-200 break-all">&gt; {line.cmd}</div>
                  <div
                    className={
                      line.tone === 'ok'
                        ? 'text-emerald-400'
                        : line.tone === 'block'
                          ? 'text-sky-300'
                          : 'text-amber-300'
                    }
                  >
                    =&gt; {line.result}
                  </div>
                </div>
              ))}
            </div>

            {/* Pass / Fail Audit Checklist */}
            <AnimatePresence mode="wait">
              {hasTested && (
                <motion.div
                  key={report.passed ? 'pass' : 'fail'}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={SPRING_CARD}
                  className={`rounded-xl border p-4 space-y-3 ${
                    report.passed
                      ? 'bg-[var(--green-soft)] border-[var(--green)]/45'
                      : 'bg-amber-500/8 border-amber-500/35'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
                    {report.passed ? (
                      <>
                        <ShieldCheck className="w-4 h-4 text-[var(--green-dark)] shrink-0" />
                        <span>Defense verified — Redis rate limiter &amp; bot guard locked!</span>
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />
                        <span>Loopholes detected — adjust controls and re-run audit</span>
                      </>
                    )}
                  </div>

                  <div className="space-y-2">
                    {report.diagnostics.map((d) => (
                      <div key={d.label} className="flex items-start gap-2 text-xs">
                        {d.ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[var(--green-dark)] shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 text-[var(--danger)] shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <span className="font-semibold text-[var(--ink)]">{d.label}: </span>
                          <span className="text-[var(--dim)]">{d.detail}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Copyable Production Redis Lua Snippet & AI Prompt */}
          <div className="surface-card rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--ink)]">
                Generated Redis Lua + Express Middleware
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy('code')}
                  className="btn-flat text-[11px] px-2.5 py-1"
                >
                  {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedCode ? 'Copied code' : 'Copy code'}
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy('prompt')}
                  className="btn-flat text-[11px] px-2.5 py-1"
                >
                  {copiedPrompt ? <Check className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                  {copiedPrompt ? 'Copied AI prompt' : 'Copy AI prompt'}
                </button>
              </div>
            </div>
            <pre className="m-0 rounded-xl bg-[var(--console-bg)] text-[var(--console-ink)] border border-slate-800 p-3.5 font-code text-[11px] leading-relaxed overflow-x-auto max-h-64">
              <code>{generatedSnippet}</code>
            </pre>
          </div>
        </section>
      </div>
    </div>
  );
}

const PASS_SHARDS = Array.from({ length: 24 }, (_, i) => {
  const angle = (i / 24) * Math.PI * 2;
  const dist = 70 + (i % 4) * 32;
  const colors = ['#10b981', '#f59e0b', '#38bdf8', '#e54d2e', '#34d399'];
  return {
    id: i,
    tx: Math.cos(angle) * dist,
    ty: Math.sin(angle) * dist - 14,
    rot: (i % 2 === 0 ? 1 : -1) * (140 + (i % 5) * 45),
    color: colors[i % colors.length],
    delay: (i % 4) * 0.03,
  };
});

function RedisPassBurst() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-24 z-10 -translate-x-1/2"
    >
      {PASS_SHARDS.map((p) => (
        <motion.span
          key={p.id}
          initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
          animate={{
            x: p.tx,
            y: [0, p.ty, p.ty + 36],
            scale: [0, 1.25, 0.2],
            opacity: [1, 1, 0],
            rotate: p.rot,
          }}
          transition={{ duration: 1.05, delay: p.delay, ease: [0.16, 1, 0.3, 1] }}
          style={{
            width: p.id % 2 === 0 ? 9 : 6,
            height: 6,
            backgroundColor: p.color,
            borderRadius: p.id % 3 === 0 ? 999 : 2,
          }}
          className="absolute -left-1 -top-1 block"
        />
      ))}
    </div>
  );
}
