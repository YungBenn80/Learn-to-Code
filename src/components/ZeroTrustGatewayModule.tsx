import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  Copy,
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
  XCircle,
} from 'lucide-react';
import { useProgress } from '../context/ProgressContext';
import { GatewayTrafficChart } from './GatewayTrafficChart';
import type { ActiveTutorContext } from './LessonPlayer';

const SPRING_SNAPPY = { type: 'spring' as const, stiffness: 420, damping: 26, mass: 0.75 };
const SPRING_BOUNCY = { type: 'spring' as const, stiffness: 340, damping: 18, mass: 0.8 };
const SPRING_CARD = { type: 'spring' as const, stiffness: 320, damping: 28, mass: 0.85 };

type LabTab = 'jwt' | 'oauth' | 'proxy' | 'check';

/* ==================== 1. JWT INSPECTOR SCENARIOS ==================== */

interface JwtScenario {
  id: string;
  label: string;
  summary: string;
  headerJson: string;
  payloadJson: string;
  signaturePreview: string;
  checks: {
    label: string;
    passed: boolean;
    detail: string;
  }[];
  verdict: 'valid' | 'rejected';
  verdictReason: string;
}

const JWT_SCENARIOS: JwtScenario[] = [
  {
    id: 'valid',
    label: 'Valid signed token',
    summary: 'Issued by your auth server with RS256 and unexpired claims.',
    headerJson: JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'key_2026_01' }, null, 2),
    payloadJson: JSON.stringify(
      {
        sub: 'usr_4821',
        iss: 'https://auth.myapp.com',
        aud: 'api.myapp.com',
        scope: 'projects:read projects:write',
        exp: 1893456000,
      },
      null,
      2
    ),
    signaturePreview: 'RSASHA256(header + "." + payload, privateKey) => 9fA2...kQ8x',
    checks: [
      { label: 'Algorithm allowlist', passed: true, detail: 'RS256 matches server allowlist (alg: "none" rejected).' },
      { label: 'Signature verification', passed: true, detail: 'Signature matches public JWKS key key_2026_01.' },
      { label: 'Expiration & audience', passed: true, detail: 'exp is in the future; iss and aud match api.myapp.com.' },
      { label: 'Zero Trust claim check', passed: true, detail: 'Server trusts sub and scope only after verification.' },
    ],
    verdict: 'valid',
    verdictReason: '200 OK — Gateway forwards verified user ID usr_4821 to the upstream service.',
  },
  {
    id: 'tampered',
    label: 'Tampered admin payload',
    summary: 'Attacker Base64-decoded the payload in DevTools and changed role to "admin".',
    headerJson: JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'key_2026_01' }, null, 2),
    payloadJson: JSON.stringify(
      {
        sub: 'usr_4821',
        role: 'superadmin',
        scope: 'projects:read billing:admin',
        exp: 1893456000,
      },
      null,
      2
    ),
    signaturePreview: 'Original signature 9fA2...kQ8x (does NOT match edited payload!)',
    checks: [
      { label: 'Algorithm allowlist', passed: true, detail: 'Header specifies RS256.' },
      {
        label: 'Signature verification',
        passed: false,
        detail: 'Hash mismatch! Editing even one character of the Base64 payload invalidates the signature.',
      },
      { label: 'Expiration & audience', passed: false, detail: 'Skipped — never trust claims from an unverified token.' },
      { label: 'Zero Trust claim check', passed: false, detail: 'Request rejected at API Gateway before reaching backend.' },
    ],
    verdict: 'rejected',
    verdictReason: '401 Unauthorized — JWTs are readable (Base64), NOT secret; signature verification catches tampering.',
  },
  {
    id: 'alg-none',
    label: 'Unsigned alg: "none" forgery',
    summary: 'Attacker stripped the signature and set header alg to "none" to trick naive JWT libraries.',
    headerJson: JSON.stringify({ alg: 'none', typ: 'JWT' }, null, 2),
    payloadJson: JSON.stringify(
      {
        sub: 'usr_admin_01',
        role: 'admin',
        exp: 1999999999,
      },
      null,
      2
    ),
    signaturePreview: '(empty signature)',
    checks: [
      {
        label: 'Algorithm allowlist',
        passed: false,
        detail: 'Blocked immediately! Gateway enforces algorithms: ["RS256"] and rejects "none".',
      },
      { label: 'Signature verification', passed: false, detail: 'No cryptographic signature provided.' },
      { label: 'Expiration & audience', passed: false, detail: 'Untrusted payload ignored.' },
      { label: 'Zero Trust claim check', passed: false, detail: 'Never use jwt.decode() for auth — always use jwt.verify().' },
    ],
    verdict: 'rejected',
    verdictReason: '401 Unauthorized — Always pin expected algorithms (e.g. RS256/HS256) in jwt.verify().',
  },
  {
    id: 'expired',
    label: 'Expired access token',
    summary: 'Stolen token replayed 4 hours after its 15-minute expiration window closed.',
    headerJson: JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'key_2026_01' }, null, 2),
    payloadJson: JSON.stringify(
      {
        sub: 'usr_4821',
        iss: 'https://auth.myapp.com',
        aud: 'api.myapp.com',
        exp: 1700000000,
      },
      null,
      2
    ),
    signaturePreview: 'Valid signature, but exp timestamp is in the past.',
    checks: [
      { label: 'Algorithm allowlist', passed: true, detail: 'RS256 allowed.' },
      { label: 'Signature verification', passed: true, detail: 'Cryptographic signature is authentic.' },
      {
        label: 'Expiration & audience',
        passed: false,
        detail: 'TokenExpiredError: short-lived access tokens (5–15 min) shrink the blast radius of theft.',
      },
      { label: 'Zero Trust claim check', passed: false, detail: 'Client must obtain a fresh token via rotated refresh flow.' },
    ],
    verdict: 'rejected',
    verdictReason: '401 Token Expired — Short access-token lifetimes limit damage if a token ever leaks.',
  },
];

/* ==================== 2. OAUTH2 SCOPES LAB ==================== */

interface ScopeDef {
  id: string;
  label: string;
  risk: 'Low' | 'Medium' | 'High';
  description: string;
}

const OAUTH_SCOPES: ScopeDef[] = [
  { id: 'profile:read', label: 'profile:read', risk: 'Low', description: 'Read display name & avatar' },
  { id: 'projects:read', label: 'projects:read', risk: 'Low', description: 'List and view user projects' },
  { id: 'projects:write', label: 'projects:write', risk: 'Medium', description: 'Create and edit project files' },
  { id: 'billing:admin', label: 'billing:admin', risk: 'High', description: 'Change plans, issue refunds, delete org' },
];

const OAUTH_ENDPOINTS = [
  { method: 'GET', path: '/api/v1/me', requiredScope: 'profile:read', purpose: 'Show signed-in user badge' },
  { method: 'GET', path: '/api/v1/projects', requiredScope: 'projects:read', purpose: 'Render dashboard project list' },
  { method: 'POST', path: '/api/v1/projects', requiredScope: 'projects:write', purpose: 'Create a new project' },
  { method: 'DELETE', path: '/api/v1/billing/org', requiredScope: 'billing:admin', purpose: 'Cancel subscription & wipe org' },
];

/* ==================== 3. RATE-LIMITING PROXY PATTERNS ==================== */

type ProxyPatternId = 'fixed' | 'sliding' | 'bucket';

interface ProxyPatternMeta {
  id: ProxyPatternId;
  name: string;
  summary: string;
  pros: string;
  weakness: string;
  burstBehavior: {
    allowed: number;
    rejected: number;
    note: string;
  };
  steadyBehavior: {
    allowed: number;
    rejected: number;
    note: string;
  };
  gatewaySnippet: string;
}

const PROXY_PATTERNS: ProxyPatternMeta[] = [
  {
    id: 'fixed',
    name: 'Fixed Window Counter',
    summary: 'Counts requests inside discrete clock minutes (e.g. 12:00:00–12:00:59) with a hard cap of 5.',
    pros: 'Simple single Redis INCR key per minute.',
    weakness: 'Boundary spike bug: an attacker sends 5 requests at 12:00:59 and 5 more at 12:01:00 — doubling your limit in 2 seconds!',
    burstBehavior: {
      allowed: 10,
      rejected: 0,
      note: 'Boundary exploit! 5 hits at :59 + 5 hits at :00 slipped 10 requests past a 5/min cap.',
    },
    steadyBehavior: {
      allowed: 5,
      rejected: 1,
      note: 'Steady traffic stays within the 5/min cap until the next clock boundary.',
    },
    gatewaySnippet: `// Fixed Window (vulnerable to edge spikes)\nconst bucket = Math.floor(Date.now() / 60000);\nconst count = await redis.incr(\`rl:\${ip}:\${bucket}\`);\nif (count === 1) await redis.expire(\`rl:\${ip}:\${bucket}\`, 60);`,
  },
  {
    id: 'sliding',
    name: 'Sliding Window Counter',
    summary: 'Weights the previous and current windows (or tracks exact timestamps in a Redis sorted set) over a rolling 60s span.',
    pros: 'Eliminates the boundary spike loophole completely.',
    weakness: 'Slightly more Redis work per request than fixed counters.',
    burstBehavior: {
      allowed: 5,
      rejected: 5,
      note: 'Rolling 60s window caught the boundary spike — 5 allowed, 5 blocked with 429.',
    },
    steadyBehavior: {
      allowed: 5,
      rejected: 1,
      note: 'Enforces exact 5 requests per rolling 60 seconds with zero edge loophole.',
    },
    gatewaySnippet: `// Sliding Window Log in Redis Sorted Set\nconst now = Date.now();\nawait redis.zremrangebyscore(key, 0, now - 60000);\nconst count = await redis.zcard(key);\nif (count >= 5) return res.status(429).end();`,
  },
  {
    id: 'bucket',
    name: 'Token Bucket Proxy',
    summary: 'Starts with a small burst capacity (e.g. 5 tokens) and smoothly refills at a steady rate (1 token / 12s).',
    pros: 'Allows legitimate browser page-load bursts while smoothly throttling sustained bot floods.',
    weakness: 'Requires an atomic Redis Lua script so concurrent requests cannot race.',
    burstBehavior: {
      allowed: 5,
      rejected: 5,
      note: 'Initial 5 burst tokens absorbed cleanly; next 5 rapid bot hits returned 429 + Retry-After.',
    },
    steadyBehavior: {
      allowed: 6,
      rejected: 0,
      note: 'Steady human traffic lets tokens refill naturally — zero false positives!',
    },
    gatewaySnippet: `// Token Bucket at API Gateway (Nginx or Redis Lua)\nlimit_req_zone $binary_remote_addr zone=api:10m rate=5r/m;\nlimit_req zone=api burst=5 nodelay;\nlimit_req_status 429;`,
  },
];

/* ==================== 4. QUICK ZERO TRUST MASTERY CHECK ==================== */

interface ZeroTrustQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

const ZERO_TRUST_QUESTIONS: ZeroTrustQuestion[] = [
  {
    id: 'zt-q1',
    question:
      'AI wrote `const user = jwt.decode(token)` in your Express middleware to check `user.role === "admin"`. Why is that a critical Zero Trust failure?',
    options: [
      '`jwt.decode()` only Base64-decodes the token WITHOUT verifying the cryptographic signature, so anyone can forge `role: "admin"`',
      '`jwt.decode()` is too slow for Node.js',
      '`jwt.decode()` only works on HTTP GET requests',
      'JWT payloads are encrypted by default so `decode()` returns undefined',
    ],
    correctIndex: 0,
    explanation:
      'JWT payloads are plain Base64URL text — anyone can edit them. Always call `jwt.verify(token, secretOrPublicKey, { algorithms: ["RS256"] })` at the gateway or middleware before trusting a single claim.',
  },
  {
    id: 'zt-q2',
    question:
      'A third-party reporting dashboard only needs to display a user’s project list. Which OAuth2 scope follows Zero Trust least privilege?',
    options: [
      'Request only `projects:read` and enforce that scope server-side on every API route',
      'Request `projects:read projects:write billing:admin` so you never have to update scopes later',
      'Skip scopes completely and pass the user’s database password',
      'Check scopes only inside the React frontend sidebar',
    ],
    correctIndex: 0,
    explanation:
      'Least privilege limits blast radius: if a reporting integration is compromised, a `projects:read` token cannot modify files or touch billing.',
  },
  {
    id: 'zt-q3',
    question:
      'Why do production API Gateways prefer Token Bucket or Sliding Window rate limiting over a basic Fixed Window counter?',
    options: [
      'Fixed Window allows a 2x burst right across a minute boundary (e.g. 12:00:59 + 12:01:00), whereas Token Bucket & Sliding Window prevent boundary spikes',
      'Fixed Window cannot return HTTP 429 status codes',
      'Token Bucket disables HTTPS encryption for faster speed',
      'Sliding Window stores all traffic permanently in browser cookies',
    ],
    correctIndex: 0,
    explanation:
      'Fixed Window counters reset abruptly on the clock boundary, letting attackers double their request burst in two seconds. Token Bucket and Sliding Window enforce smooth, spike-proof limits.',
  },
];

function shuffleIndices(n: number): number[] {
  const arr = Array.from({ length: n }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

interface ZeroTrustGatewayModuleProps {
  completed: boolean;
  onComplete: () => void;
  onExit: () => void;
  onContextChange?: (ctx: ActiveTutorContext) => void;
}

export function ZeroTrustGatewayModule({
  completed,
  onComplete,
  onExit,
  onContextChange,
}: ZeroTrustGatewayModuleProps) {
  const { reduceMotion } = useProgress();
  const [activeTab, setActiveTab] = useState<LabTab>('jwt');

  // JWT Lab state
  const [jwtScenarioId, setJwtScenarioId] = useState<string>('valid');
  const [jwtVerified, setJwtVerified] = useState<boolean>(false);

  // OAuth2 Scopes Lab state
  const [grantedScopes, setGrantedScopes] = useState<string[]>(['profile:read', 'projects:read']);

  // Proxy Pattern Lab state
  const [proxyPattern, setProxyPattern] = useState<ProxyPatternId>('bucket');
  const [proxyTestMode, setProxyTestMode] = useState<'idle' | 'burst' | 'steady'>('idle');
  const [proxyRunId, setProxyRunId] = useState<number>(0);

  // Mastery check state (persisted so completed answers stay pre-selected for review)
  const [questionOrders] = useState<number[][]>(() =>
    ZERO_TRUST_QUESTIONS.map((q) => shuffleIndices(q.options.length))
  );
  const [answers, setAnswers] = useState<Record<string, number>>(() => {
    const restored: Record<string, number> = {};
    try {
      const raw = localStorage.getItem('learn_to_code_zerotrust_answers_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        for (const q of ZERO_TRUST_QUESTIONS) {
          if (typeof parsed[q.id] === 'number') restored[q.id] = parsed[q.id] as number;
        }
      }
    } catch {
      // ignore storage errors
    }
    if (completed) {
      for (const q of ZERO_TRUST_QUESTIONS) {
        if (restored[q.id] === undefined) restored[q.id] = q.correctIndex;
      }
    }
    return restored;
  });
  const [copiedPrompt, setCopiedPrompt] = useState<boolean>(false);
  const [celebrateKey, setCelebrateKey] = useState<number>(0);

  const currentJwt = useMemo(
    () => JWT_SCENARIOS.find((s) => s.id === jwtScenarioId) ?? JWT_SCENARIOS[0],
    [jwtScenarioId]
  );

  const currentProxy = useMemo(
    () => PROXY_PATTERNS.find((p) => p.id === proxyPattern) ?? PROXY_PATTERNS[2],
    [proxyPattern]
  );

  useEffect(() => {
    if (!onContextChange) return;
    onContextChange({
      lessonTitle: 'API Gateway & Zero Trust Authentication',
      courseName: 'Security Audit Lab',
      stepType: 'zero-trust-lab',
      stepPrompt:
        activeTab === 'jwt'
          ? `Inspecting JWT verification scenario: ${currentJwt.label}`
          : activeTab === 'oauth'
            ? `Testing OAuth2 scopes (${grantedScopes.join(', ') || 'none'})`
            : activeTab === 'proxy'
              ? `Comparing rate-limiting proxy pattern: ${currentProxy.name}`
              : 'Completing Zero Trust Gateway mastery check',
    });
  }, [activeTab, currentJwt, grantedScopes, currentProxy, onContextChange]);

  const toggleScope = (scopeId: string) => {
    setGrantedScopes((prev) =>
      prev.includes(scopeId) ? prev.filter((s) => s !== scopeId) : [...prev, scopeId]
    );
  };

  const handleSelectAnswer = (q: ZeroTrustQuestion, origIdx: number) => {
    if (answers[q.id] !== undefined) return;
    const next = { ...answers, [q.id]: origIdx };
    setAnswers(next);
    try {
      localStorage.setItem('learn_to_code_zerotrust_answers_v1', JSON.stringify(next));
    } catch {
      // ignore storage errors
    }

    if (Object.keys(next).length === ZERO_TRUST_QUESTIONS.length) {
      const allCorrect = ZERO_TRUST_QUESTIONS.every((item) => next[item.id] === item.correctIndex);
      if (allCorrect) {
        setCelebrateKey((k) => k + 1);
        onComplete();
      }
    }
  };

  const answeredCount = Object.keys(answers).length;
  const correctCheckCount = ZERO_TRUST_QUESTIONS.filter(
    (q) => answers[q.id] === q.correctIndex
  ).length;
  const allCheckCorrect =
    answeredCount === ZERO_TRUST_QUESTIONS.length &&
    correctCheckCount === ZERO_TRUST_QUESTIONS.length;

  const aiZeroTrustPrompt =
    'Enforce Zero Trust at our API gateway: verify JWTs with jwt.verify() pinning RS256/HS256 (never jwt.decode or alg:none), validate exp/iss/aud, enforce minimal OAuth2 scopes per route, and apply a Token Bucket or Sliding Window rate limiter.';

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(aiZeroTrustPrompt);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      setCopiedPrompt(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-5 lg:px-8 py-6 space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onExit}
          className="btn-flat text-xs px-3 py-2 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Security Hub
        </button>

        <div className="flex items-center gap-2 text-xs text-[var(--muted)] tabular-nums">
          <span className="font-semibold text-[var(--ink)]">API Gateway &amp; Zero Trust</span>
          <span aria-hidden="true">·</span>
          <span>JWT · OAuth2 Scopes · Proxy Patterns</span>
          {completed && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--green-dark)]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Mastered
              </span>
            </>
          )}
        </div>
      </div>

      {/* Header & Interactive Module Switcher */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SPRING_CARD}
        className="surface-card rounded-2xl p-5 lg:p-6 space-y-5"
      >
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-sky-600 dark:text-sky-400">
            Zero Trust Principle · Never trust, always verify every request
          </div>
          <h1 className="text-2xl font-bold text-[var(--ink)] tracking-tight">
            API Gateway &amp; Zero Trust Authentication
          </h1>
          <p className="text-sm text-[var(--dim)] max-w-2xl leading-relaxed">
            Explore how an API Gateway verifies JSON Web Tokens, enforces least-privilege OAuth2
            scopes, and protects upstream services using rate-limiting proxy patterns.
          </p>
        </div>

        {/* 4-Tab Segmented Lab Switcher */}
        <div
          role="tablist"
          aria-label="Zero Trust module labs"
          className="inline-flex flex-wrap items-center p-1 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] gap-1"
        >
          {(
            [
              { id: 'jwt', label: '01. JWT Inspector', icon: KeyRound },
              { id: 'oauth', label: '02. OAuth2 Scopes', icon: Lock },
              { id: 'proxy', label: '03. Proxy & Telemetry', icon: Gauge },
              { id: 'check', label: `04. Mastery Check (${correctCheckCount}/3)`, icon: ShieldCheck },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`relative px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                  active ? 'text-[var(--ink)]' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="zeroTrustLabTab"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-lg bg-[var(--surface)] border border-[var(--line)] shadow-xs"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  <Icon className="w-3.5 h-3.5 text-[var(--pri)]" />
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </motion.section>

      {/* Lab Body */}
      <AnimatePresence mode="wait">
        {/* ==================== LAB 1: INTERACTIVE JWT INSPECTOR ==================== */}
        {activeTab === 'jwt' && (
          <motion.section
            key="lab-jwt"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={SPRING_CARD}
            className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
          >
            {/* Left: Token Anatomy & Scenario Picker */}
            <div className="lg:col-span-7 surface-card rounded-2xl p-5 lg:p-6 space-y-4">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-[var(--ink)]">
                  Inspect a JSON Web Token (Header . Payload . Signature)
                </h2>
                <p className="text-xs text-[var(--dim)] leading-relaxed">
                  Pick a real-world token below to see its three parts, then run the API Gateway
                  Zero Trust verifier on the right.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {JWT_SCENARIOS.map((sc) => {
                  const active = sc.id === currentJwt.id;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => {
                        setJwtScenarioId(sc.id);
                        setJwtVerified(false);
                      }}
                      className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--pri-soft)]/50 border-[var(--pri)]'
                          : 'bg-[var(--surface-2)] border-[var(--line)] hover:border-[var(--sky)]'
                      }`}
                    >
                      <div className="text-xs font-bold text-[var(--ink)]">{sc.label}</div>
                      <div className="text-[11px] text-[var(--dim)] mt-0.5 line-clamp-2">
                        {sc.summary}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* 3-Part JWT Anatomy */}
              <div className="space-y-3 pt-1">
                <div className="rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] overflow-hidden">
                  <div className="px-3.5 py-1.5 border-b border-[var(--code-border)] bg-[var(--surface-2)] flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-[var(--pri-text)]">1. Header (Algorithm &amp; Key ID)</span>
                    <span className="font-code text-[var(--muted)]">Base64URL</span>
                  </div>
                  <pre className="p-3 text-xs font-code text-[var(--ink)] overflow-x-auto m-0">
                    <code>{currentJwt.headerJson}</code>
                  </pre>
                </div>

                <div className="rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] overflow-hidden">
                  <div className="px-3.5 py-1.5 border-b border-[var(--code-border)] bg-[var(--surface-2)] flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-sky-600 dark:text-sky-400">
                      2. Payload (Claims — readable by anyone, never put passwords here!)
                    </span>
                    <span className="font-code text-[var(--muted)]">Base64URL</span>
                  </div>
                  <pre className="p-3 text-xs font-code text-[var(--ink)] overflow-x-auto m-0">
                    <code>{currentJwt.payloadJson}</code>
                  </pre>
                </div>

                <div className="rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] overflow-hidden">
                  <div className="px-3.5 py-1.5 border-b border-[var(--code-border)] bg-[var(--surface-2)] flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-[var(--green-dark)]">3. Cryptographic Signature</span>
                    <span className="font-code text-[var(--muted)]">Proves tamper-free integrity</span>
                  </div>
                  <pre className="p-3 text-xs font-code text-[var(--ink)] overflow-x-auto m-0">
                    <code>{currentJwt.signaturePreview}</code>
                  </pre>
                </div>
              </div>
            </div>

            {/* Right: API Gateway Verifier */}
            <div className="lg:col-span-5 surface-card rounded-2xl p-5 lg:p-6 space-y-4">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-[var(--ink)]">
                  API Gateway Zero Trust Verification
                </h2>
                <p className="text-xs text-[var(--dim)] leading-relaxed">
                  Click below to run the server-side verification pipeline on the selected token.
                </p>
              </div>

              <motion.button
                type="button"
                whileHover={{ y: -1.5, scale: 1.01 }}
                whileTap={{ scale: 0.97 }}
                transition={SPRING_SNAPPY}
                onClick={() => setJwtVerified(true)}
                className="btn-primary w-full justify-center text-xs sm:text-[13px] py-2.5"
              >
                <ShieldCheck className="w-4 h-4" />
                Verify token at API Gateway
              </motion.button>

              <div className="space-y-2.5">
                {currentJwt.checks.map((chk, idx) => (
                  <motion.div
                    key={`${currentJwt.id}-${chk.label}`}
                    initial={false}
                    animate={{
                      opacity: jwtVerified ? 1 : 0.6,
                      y: 0,
                    }}
                    transition={{ ...SPRING_CARD, delay: jwtVerified ? idx * 0.06 : 0 }}
                    className={`rounded-xl border p-3 flex items-start gap-2.5 text-xs ${
                      !jwtVerified
                        ? 'bg-[var(--surface-2)] border-[var(--line)]'
                        : chk.passed
                          ? 'bg-[var(--green-soft)] border-[var(--green)]/40'
                          : 'bg-[var(--danger-soft)] border-[var(--danger)]/40'
                    }`}
                  >
                    {!jwtVerified ? (
                      <Shield className="w-4 h-4 text-[var(--muted)] shrink-0 mt-0.5" />
                    ) : chk.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-[var(--green-dark)] shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-semibold text-[var(--ink)]">{chk.label}</div>
                      <div className="text-[var(--dim)] leading-relaxed">
                        {jwtVerified ? chk.detail : 'Waiting for gateway verification...'}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>

              <AnimatePresence>
                {jwtVerified && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.97, y: 6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={SPRING_BOUNCY}
                    className={`rounded-xl border p-3.5 text-xs font-semibold leading-relaxed flex items-start gap-2 ${
                      currentJwt.verdict === 'valid'
                        ? 'bg-[var(--green-soft)] border-[var(--green)]/45 text-[var(--green-dark)]'
                        : 'bg-[var(--danger-soft)] border-[var(--danger)]/45 text-[var(--danger)]'
                    }`}
                  >
                    {currentJwt.verdict === 'valid' ? (
                      <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span>{currentJwt.verdictReason}</span>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.section>
        )}

        {/* ==================== LAB 2: OAUTH2 SCOPES & LEAST PRIVILEGE ==================== */}
        {activeTab === 'oauth' && (
          <motion.section
            key="lab-oauth"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={SPRING_CARD}
            className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
          >
            {/* Left: Interactive Scope Grant Switches */}
            <div className="lg:col-span-5 surface-card rounded-2xl p-5 lg:p-6 space-y-4">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-[var(--ink)]">
                  Configure OAuth2 Token Scopes
                </h2>
                <p className="text-xs text-[var(--dim)] leading-relaxed">
                  Toggle the scopes granted to an access token and watch how the API Gateway permits
                  or blocks each downstream endpoint in real time.
                </p>
              </div>

              <div className="space-y-2.5">
                {OAUTH_SCOPES.map((sc) => {
                  const enabled = grantedScopes.includes(sc.id);
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      onClick={() => toggleScope(sc.id)}
                      className={`w-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                        enabled
                          ? sc.risk === 'High'
                            ? 'bg-amber-500/10 border-amber-500/45'
                            : 'bg-[var(--green-soft)]/70 border-[var(--green)]/45'
                          : 'bg-[var(--surface-2)] border-[var(--line)] hover:border-[var(--sky)]'
                      }`}
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-code font-bold text-[var(--ink)]">{sc.label}</span>
                          <span className="text-[11px] text-[var(--muted)]">· {sc.risk} privilege</span>
                        </div>
                        <div className="text-[11.5px] text-[var(--dim)]">{sc.description}</div>
                      </div>
                      <span
                        className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                          enabled ? 'bg-[var(--green)] justify-end' : 'bg-[var(--line-strong)] justify-start'
                        }`}
                      >
                        <motion.span
                          layout
                          transition={SPRING_SNAPPY}
                          className="w-4 h-4 rounded-full bg-white shadow-xs block"
                        />
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] p-3 font-code text-xs text-[var(--ink)]">
                <div className="text-[11px] text-[var(--muted)] mb-1">Issued JWT scope claim</div>
                <code>
                  {`"scope": "${grantedScopes.join(' ') || '(none)'}"`}
                </code>
              </div>
            </div>

            {/* Right: Live Endpoint Enforcement Matrix */}
            <div className="lg:col-span-7 surface-card rounded-2xl p-5 lg:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[var(--ink)]">
                    API Gateway Scope Enforcement
                  </h2>
                  <p className="text-xs text-[var(--dim)] mt-0.5">
                    Every route checks the verified token’s scopes before running business logic.
                  </p>
                </div>
                <span className="text-xs font-code text-[var(--muted)] tabular-nums">
                  {grantedScopes.length}/{OAUTH_SCOPES.length} scopes active
                </span>
              </div>

              <div className="divide-y divide-[var(--line-subtle)] border border-[var(--line)] rounded-xl overflow-hidden">
                {OAUTH_ENDPOINTS.map((ep) => {
                  const allowed = grantedScopes.includes(ep.requiredScope);
                  return (
                    <div
                      key={ep.path}
                      className="p-3.5 bg-[var(--surface)] flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-code text-xs font-bold text-[var(--ink)]">
                          {ep.method} {ep.path}
                        </div>
                        <div className="text-[11.5px] text-[var(--dim)]">
                          {ep.purpose} · requires{' '}
                          <code className="font-code text-[var(--ink)]">{ep.requiredScope}</code>
                        </div>
                      </div>

                      <motion.span
                        key={`${ep.path}-${allowed}`}
                        initial={{ scale: 0.92 }}
                        animate={{ scale: 1 }}
                        transition={SPRING_SNAPPY}
                        className={`inline-flex items-center gap-1.5 text-xs font-code font-semibold shrink-0 ${
                          allowed ? 'text-[var(--green-dark)]' : 'text-[var(--danger)]'
                        }`}
                      >
                        {allowed ? (
                          <>
                            <Unlock className="w-3.5 h-3.5" />
                            200 Allowed
                          </>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            403 Insufficient Scope
                          </>
                        )}
                      </motion.span>
                    </div>
                  );
                })}
              </div>

              {grantedScopes.includes('billing:admin') && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-[var(--ink)] leading-relaxed flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>Least-privilege warning:</strong> Only grant <code className="font-code">billing:admin</code>{' '}
                    to short-lived admin sessions — never to general user tokens or read-only integrations.
                  </span>
                </div>
              )}

              <div className="rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] p-3.5">
                <div className="text-[11px] font-semibold text-[var(--muted)] mb-1.5">
                  Server-side OAuth2 scope guard middleware
                </div>
                <pre className="text-xs font-code text-[var(--ink)] overflow-x-auto m-0 leading-relaxed">
                  <code>{`function requireScope(needed: string) {
  return (req, res, next) => {
    const scopes = String(req.auth?.scope || "").split(" ");
    if (!scopes.includes(needed)) {
      return res.status(403).json({ error: "insufficient_scope", needed });
    }
    next();
  };
}`}</code>
                </pre>
              </div>
            </div>
          </motion.section>
        )}

        {/* ==================== LAB 3: RATE-LIMITING PROXY PATTERNS ==================== */}
        {activeTab === 'proxy' && (
          <motion.section
            key="lab-proxy"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={SPRING_CARD}
            className="surface-card rounded-2xl p-5 lg:p-6 space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-[var(--ink)]">
                  Compare API Gateway Rate-Limiting Proxy Patterns
                </h2>
                <p className="text-xs text-[var(--dim)] max-w-2xl leading-relaxed">
                  Select an algorithm and send either a boundary burst or steady human traffic to
                  see how the proxy enforces a 5 req/min limit.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => {
                    setProxyTestMode('burst');
                    setProxyRunId((r) => r + 1);
                  }}
                  className="btn-primary text-xs px-3.5 py-2 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Send 10-req boundary burst
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => {
                    setProxyTestMode('steady');
                    setProxyRunId((r) => r + 1);
                  }}
                  className="btn-flat text-xs px-3.5 py-2 whitespace-nowrap"
                >
                  Send steady human traffic
                </motion.button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {PROXY_PATTERNS.map((pat) => {
                const active = pat.id === proxyPattern;
                return (
                  <button
                    key={pat.id}
                    type="button"
                    onClick={() => {
                      setProxyPattern(pat.id);
                      setProxyTestMode('idle');
                    }}
                    className={`rounded-xl border p-4 text-left transition-colors cursor-pointer space-y-1.5 ${
                      active
                        ? 'bg-[var(--pri-soft)]/45 border-[var(--pri)]'
                        : 'bg-[var(--surface-2)] border-[var(--line)] hover:border-[var(--sky)]'
                    }`}
                  >
                    <div className="text-sm font-bold text-[var(--ink)]">{pat.name}</div>
                    <p className="text-xs text-[var(--dim)] leading-relaxed">{pat.summary}</p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 space-y-3.5">
                <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--line)] p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--ink)]">
                      Simulation outcome · {currentProxy.name}
                    </span>
                    <span className="font-code text-[var(--muted)]">Limit: 5 req / min</span>
                  </div>

                  {proxyTestMode === 'idle' ? (
                    <p className="text-xs text-[var(--dim)] py-4 text-center">
                      Click “Send 10-req boundary burst” or “Send steady human traffic” above to visualize how{' '}
                      <strong className="text-[var(--ink)]">{currentProxy.name}</strong> handles requests.
                    </p>
                  ) : (
                    (() => {
                      const stats =
                        proxyTestMode === 'burst'
                          ? currentProxy.burstBehavior
                          : currentProxy.steadyBehavior;
                      const total = stats.allowed + stats.rejected;
                      const slots = Array.from({ length: total }, (_, idx) => idx < stats.allowed);
                      const edgeBug = proxyPattern === 'fixed' && proxyTestMode === 'burst';

                      return (
                        <div key={`${proxyPattern}-${proxyRunId}`} className="space-y-3">
                          <div className="flex flex-wrap gap-2">
                            {slots.map((ok, idx) => (
                              <motion.div
                                key={idx}
                                initial={reduceMotion ? false : { scale: 0.4, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ ...SPRING_BOUNCY, delay: idx * 0.045 }}
                                className={`px-2.5 py-1.5 rounded-lg border font-code text-[11px] font-semibold tabular-nums ${
                                  ok
                                    ? edgeBug && idx >= 5
                                      ? 'bg-amber-500/15 border-amber-500/45 text-amber-700 dark:text-amber-300'
                                      : 'bg-[var(--green-soft)] border-[var(--green)]/40 text-[var(--green-dark)]'
                                    : 'bg-[var(--danger-soft)] border-[var(--danger)]/40 text-[var(--danger)]'
                                }`}
                              >
                                #{idx + 1} {ok ? '200' : '429'}
                              </motion.div>
                            ))}
                          </div>
                          <div
                            className={`rounded-lg border px-3 py-2 text-xs leading-relaxed ${
                              edgeBug
                                ? 'bg-amber-500/10 border-amber-500/35 text-[var(--ink)]'
                                : 'bg-[var(--surface)] border-[var(--line)] text-[var(--ink)]'
                            }`}
                          >
                            {stats.note}
                          </div>
                        </div>
                      );
                    })()
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-[var(--green-soft)]/60 border border-[var(--green)]/30 p-3.5 space-y-1">
                    <div className="font-semibold text-[var(--green-dark)]">Strength</div>
                    <p className="text-[var(--dim)] leading-relaxed m-0">{currentProxy.pros}</p>
                  </div>
                  <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--line)] p-3.5 space-y-1">
                    <div className="font-semibold text-[var(--ink)]">Trade-off to watch</div>
                    <p className="text-[var(--dim)] leading-relaxed m-0">{currentProxy.weakness}</p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] overflow-hidden">
                <div className="px-3.5 py-2 border-b border-[var(--code-border)] bg-[var(--surface-2)] text-xs font-semibold text-[var(--ink)]">
                  Reference gateway implementation
                </div>
                <pre className="p-4 text-xs font-code text-[var(--ink)] overflow-x-auto m-0 leading-relaxed">
                  <code>{currentProxy.gatewaySnippet}</code>
                </pre>
              </div>
            </div>
          </motion.section>
        )}

        {/* ==================== LAB 4: ZERO TRUST MASTERY CHECK ==================== */}
        {activeTab === 'check' && (
          <motion.section
            key="lab-check"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={SPRING_CARD}
            className="surface-card relative overflow-hidden rounded-2xl p-5 lg:p-6 space-y-5"
          >
            {!reduceMotion && celebrateKey > 0 && <ZeroTrustBurst burstKey={celebrateKey} />}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[var(--ink)]">
                  Zero Trust &amp; API Gateway Mastery Check
                </h2>
                <p className="text-xs text-[var(--dim)] mt-0.5">
                  Answer all 3 scenarios to earn your Zero Trust Gateway badge.
                </p>
              </div>
              {answeredCount > 0 && (
                <button
                  type="button"
                  onClick={() => setAnswers({})}
                  className="btn-flat text-xs px-3 py-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset quiz
                </button>
              )}
            </div>

            <div className="space-y-5">
              {ZERO_TRUST_QUESTIONS.map((q, qIdx) => {
                const chosenOrig = answers[q.id];
                const isAnswered = chosenOrig !== undefined;
                const isRight = chosenOrig === q.correctIndex;
                const order = questionOrders[qIdx];

                return (
                  <div
                    key={q.id}
                    className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/60 p-4 space-y-3"
                  >
                    <div className="text-sm font-bold text-[var(--ink)] leading-snug">
                      0{qIdx + 1}. {q.question}
                    </div>
                    <div className="space-y-2">
                      {order.map((origIdx) => {
                        const picked = chosenOrig === origIdx;
                        const rightOpt = origIdx === q.correctIndex;
                        let cls =
                          'bg-[var(--surface)] border-[var(--line)] hover:border-[var(--sky)]';
                        if (isAnswered) {
                          if (rightOpt) {
                            cls = 'bg-[var(--green-soft)] border-[var(--green)]';
                          } else if (picked) {
                            cls = 'bg-[var(--danger-soft)] border-[var(--danger)] animate-shake';
                          } else {
                            cls = 'bg-[var(--surface)] border-[var(--line-subtle)] opacity-60';
                          }
                        }

                        return (
                          <button
                            key={origIdx}
                            type="button"
                            disabled={isAnswered}
                            onClick={() => handleSelectAnswer(q, origIdx)}
                            className={`w-full rounded-lg border p-3 text-left text-xs sm:text-[13px] text-[var(--ink)] transition-colors flex items-start gap-2.5 ${
                              isAnswered ? 'cursor-default' : 'cursor-pointer'
                            } ${cls}`}
                          >
                            {isAnswered && rightOpt ? (
                              <CheckCircle2 className="w-4 h-4 text-[var(--green-dark)] shrink-0 mt-0.5" />
                            ) : isAnswered && picked ? (
                              <XCircle className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5" />
                            ) : (
                              <span className="w-4 h-4 rounded-full border border-[var(--line-strong)] shrink-0 mt-0.5" />
                            )}
                            <span className="leading-relaxed">{q.options[origIdx]}</span>
                          </button>
                        );
                      })}
                    </div>

                    {isAnswered && (
                      <div
                        className={`text-xs rounded-lg border px-3 py-2 leading-relaxed ${
                          isRight
                            ? 'bg-[var(--green-soft)]/70 border-[var(--green)]/35 text-[var(--ink)]'
                            : 'bg-[var(--danger-soft)]/70 border-[var(--danger)]/35 text-[var(--ink)]'
                        }`}
                      >
                        {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {allCheckCorrect && (
              <motion.div
                key={`zt-badge-card-${celebrateKey}`}
                initial={reduceMotion ? false : { opacity: 0, scale: 0.88, y: 24 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 320, damping: 20, mass: 0.85 }}
                className="relative overflow-hidden rounded-2xl border border-sky-500/40 bg-gradient-to-br from-[var(--surface)] via-[var(--surface)] to-sky-500/12 p-5 lg:p-6 space-y-4"
              >
                {!reduceMotion && <ZeroTrustBadgeCardBurst burstKey={celebrateKey} />}

                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                  <div className="flex items-start gap-4 min-w-0">
                    {/* Spring-popping Zero Trust Milestone Badge Emblem */}
                    <div className="relative shrink-0">
                      {!reduceMotion && (
                        <>
                          <motion.span
                            key={`zt-halo-1-${celebrateKey}`}
                            aria-hidden="true"
                            initial={{ scale: 0.55, opacity: 0.8 }}
                            animate={{ scale: 1.9, opacity: 0 }}
                            transition={{ duration: 0.95, ease: [0.16, 1, 0.3, 1] }}
                            className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-sky-400"
                          />
                          <motion.span
                            key={`zt-halo-2-${celebrateKey}`}
                            aria-hidden="true"
                            initial={{ scale: 0.6, opacity: 0.65 }}
                            animate={{ scale: 2.25, opacity: 0 }}
                            transition={{ duration: 1.2, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
                            className="pointer-events-none absolute inset-0 rounded-2xl border border-emerald-400"
                          />
                        </>
                      )}

                      <motion.button
                        type="button"
                        onClick={() => setCelebrateKey((k) => k + 1)}
                        title="Replay Zero Trust badge celebration burst"
                        aria-label="Replay Zero Trust badge celebration burst"
                        initial={reduceMotion ? false : { scale: 0.35, rotate: -18 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: 'spring', stiffness: 400, damping: 15, delay: 0.08 }}
                        whileHover={{ scale: 1.08, rotate: 4 }}
                        whileTap={{ scale: 0.92, rotate: -3 }}
                        className="relative z-10 w-16 h-16 rounded-2xl border-2 border-sky-400/60 bg-sky-500/15 text-sky-600 dark:text-sky-300 flex items-center justify-center shadow-sm cursor-pointer"
                      >
                        <KeyRound className="w-7 h-7" />
                        <motion.span
                          initial={reduceMotion ? false : { scale: 0 }}
                          animate={{ scale: 1 }}
                          transition={{ type: 'spring', stiffness: 480, damping: 18, delay: 0.28 }}
                          className="absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-full bg-[var(--green)] text-white flex items-center justify-center border-2 border-[var(--surface)]"
                        >
                          <Check className="w-3 h-3 stroke-[3]" />
                        </motion.span>
                      </motion.button>
                    </div>

                    <motion.div
                      initial={reduceMotion ? false : { opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ type: 'spring', stiffness: 320, damping: 24, delay: 0.14 }}
                      className="space-y-1.5 min-w-0"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)] tabular-nums">
                        <span className="inline-flex items-center gap-1 font-semibold text-sky-600 dark:text-sky-400">
                          <Award className="w-3.5 h-3.5" />
                          Security Milestone Unlocked
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-code text-[var(--green-dark)] font-semibold">
                          3/3 verified
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-[var(--ink)] tracking-tight">
                        Zero Trust Architect Badge Earned
                      </h3>
                      <p className="text-xs text-[var(--dim)] leading-relaxed max-w-xl m-0">
                        You verified JWT signatures, enforced least-privilege OAuth2 scopes, and
                        analyzed gateway spike mitigation. Copy this supervisor prompt whenever AI
                        wires auth or rate limits:
                      </p>

                      {/* Staggered spring-popping milestone tokens */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {['RS256 Verified', 'Least-Privilege Scopes', '429 Spike Guard'].map(
                          (tok, tIdx) => (
                            <motion.span
                              key={tok}
                              initial={reduceMotion ? false : { opacity: 0, y: 8, scale: 0.85 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              transition={{
                                type: 'spring',
                                stiffness: 380,
                                damping: 20,
                                delay: 0.24 + tIdx * 0.08,
                              }}
                              className="text-[11px] font-code font-semibold text-[var(--ink)]"
                            >
                              {tIdx > 0 && (
                                <span aria-hidden="true" className="text-[var(--muted)] mr-2">
                                  ·
                                </span>
                              )}
                              {tok}
                            </motion.span>
                          )
                        )}
                      </div>
                    </motion.div>
                  </div>

                  <div className="flex flex-wrap sm:flex-col items-stretch gap-2 shrink-0">
                    <motion.button
                      type="button"
                      whileHover={{ y: -1.5, scale: 1.02 }}
                      whileTap={{ scale: 0.96 }}
                      transition={SPRING_SNAPPY}
                      onClick={() => void handleCopyPrompt()}
                      className="btn-primary text-xs px-3.5 py-2 whitespace-nowrap justify-center"
                    >
                      {copiedPrompt ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Copied AI prompt
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy Zero Trust prompt
                        </>
                      )}
                    </motion.button>
                    <motion.button
                      type="button"
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.96 }}
                      transition={SPRING_SNAPPY}
                      onClick={() => setCelebrateKey((k) => k + 1)}
                      className="btn-flat text-xs px-3 py-1.5 whitespace-nowrap justify-center"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                      Replay badge burst
                    </motion.button>
                  </div>
                </div>
              </motion.div>
            )}

            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3.5 flex items-center justify-between gap-3">
              <div className="text-xs text-[var(--dim)] min-w-0">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--pri-text)] mr-1.5">
                  <Terminal className="w-3.5 h-3.5" />
                  AI Supervisor Prompt:
                </span>
                “{aiZeroTrustPrompt}”
              </div>
              <button
                type="button"
                onClick={() => void handleCopyPrompt()}
                className="btn-flat text-xs px-2.5 py-1.5 shrink-0"
              >
                {copiedPrompt ? <Check className="w-3.5 h-3.5 text-[var(--green)]" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Interactive Recharts Historical Traffic Spike Mitigation & Blocked Requests Visualization */}
      <motion.section
        initial={reduceMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...SPRING_CARD, delay: 0.08 }}
      >
        <GatewayTrafficChart
          algorithm={proxyPattern}
          onSelectAlgorithm={(algo) => {
            setProxyPattern(algo);
            setProxyTestMode('idle');
          }}
        />
      </motion.section>
    </div>
  );
}

const ZT_PARTICLES = Array.from({ length: 32 }, (_, i) => {
  const angle = (i / 32) * Math.PI * 2 + (i % 3) * 0.06;
  const dist = 70 + (i % 5) * 32;
  const colors = ['#0284c7', '#38bdf8', '#10b981', '#e54d2e', '#f59e0b', '#34d399'];
  return {
    id: i,
    tx: Math.cos(angle) * dist,
    ty: Math.sin(angle) * dist - 22,
    rot: (i % 2 === 0 ? 1 : -1) * (150 + (i % 4) * 55),
    w: i % 3 === 0 ? 10 : i % 3 === 1 ? 7 : 6,
    h: i % 3 === 0 ? 5 : i % 3 === 1 ? 7 : 11,
    shape: i % 3 === 1 ? 'circle' : 'rect',
    color: colors[i % colors.length],
    delay: (i % 5) * 0.028,
  };
});

function ZeroTrustBurst({ burstKey }: { burstKey: number }) {
  return (
    <div
      key={burstKey}
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-16 z-20 -translate-x-1/2"
    >
      {ZT_PARTICLES.map((p) => (
        <motion.span
          key={p.id}
          initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
          animate={{
            x: p.tx,
            y: [0, p.ty, p.ty + 34],
            scale: [0, 1.25, 0.25],
            opacity: [1, 1, 0],
            rotate: p.rot,
          }}
          transition={{ duration: 1.05, delay: p.delay, ease: [0.16, 1, 0.3, 1] }}
          style={{
            backgroundColor: p.color,
            width: p.w,
            height: p.h,
            borderRadius: p.shape === 'circle' ? 999 : 2,
          }}
          className="absolute block"
        />
      ))}
    </div>
  );
}

function ZeroTrustBadgeCardBurst({ burstKey }: { burstKey: number }) {
  return (
    <div
      key={`card-burst-${burstKey}`}
      aria-hidden="true"
      className="pointer-events-none absolute left-14 top-12 z-20"
    >
      {ZT_PARTICLES.slice(0, 22).map((p) => (
        <motion.span
          key={p.id}
          initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
          animate={{
            x: p.tx * 0.9,
            y: [0, p.ty * 0.8, p.ty * 0.8 + 26],
            scale: [0, 1.15, 0.2],
            opacity: [1, 1, 0],
            rotate: p.rot,
          }}
          transition={{ duration: 0.95, delay: p.delay + 0.06, ease: [0.16, 1, 0.3, 1] }}
          style={{
            backgroundColor: p.color,
            width: p.w,
            height: p.h,
            borderRadius: p.shape === 'circle' ? 999 : 2,
          }}
          className="absolute block"
        />
      ))}
    </div>
  );
}
