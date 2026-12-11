import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Lock,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Webhook,
  XCircle,
} from 'lucide-react';
import { useProgress } from '../context/ProgressContext';
import type { ActiveTutorContext } from './LessonPlayer';

const SPRING_SNAPPY = { type: 'spring' as const, stiffness: 420, damping: 26, mass: 0.75 };
const SPRING_BOUNCY = { type: 'spring' as const, stiffness: 340, damping: 18, mass: 0.8 };
const SPRING_CARD = { type: 'spring' as const, stiffness: 320, damping: 28, mass: 0.85 };

const DEMO_SIGNING_SECRET = 'whsec_demo_sandbox_key_do_not_use_in_prod_9f84a2';
const ATTACKER_WRONG_SECRET = 'whsec_guessed_attacker_key_0000';

/** Computes a real cryptographic HMAC SHA-256 hex digest in the browser via Web Crypto */
async function computeHmacSha256Hex(secret: string, message: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const enc = new TextEncoder();
    const key = await window.crypto.subtle.importKey(
      'raw',
      enc.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const sigBuf = await window.crypto.subtle.sign('HMAC', key, enc.encode(message));
    return Array.from(new Uint8Array(sigBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback only if Web Crypto is unavailable
  let h = 2166136261;
  const combined = `${secret}:${message}`;
  for (let i = 0; i < combined.length; i++) {
    h ^= combined.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(64, 'a');
}

interface WebhookCaseDef {
  id: string;
  label: string;
  eventId: string;
  eventType: string;
  /** Seconds ago relative to "now" */
  ageSeconds: number;
  /** Raw JSON body sent over the wire */
  wireBody: string;
  /** Body that was actually signed (differs in tamper case!) */
  signedBody: string;
  /** Secret used to sign the incoming header */
  signedWithSecret: string;
  /** Whether eventId was already processed earlier */
  alreadyProcessed: boolean;
  expectedDecision: 'accept' | 'reject';
  expectedReason: string;
  explanation: string;
}

const WEBHOOK_CASES: WebhookCaseDef[] = [
  {
    id: 'wh-valid',
    label: '01. Valid payment event',
    eventId: 'evt_pay_90142',
    eventType: 'payment.succeeded',
    ageSeconds: 18,
    wireBody: JSON.stringify(
      { id: 'evt_pay_90142', type: 'payment.succeeded', amountCents: 4900, accountId: 'acc_42' },
      null,
      2
    ),
    signedBody: JSON.stringify(
      { id: 'evt_pay_90142', type: 'payment.succeeded', amountCents: 4900, accountId: 'acc_42' },
      null,
      2
    ),
    signedWithSecret: DEMO_SIGNING_SECRET,
    alreadyProcessed: false,
    expectedDecision: 'accept',
    expectedReason: '200 Accepted — Authentic HMAC, fresh timestamp, unseen event ID',
    explanation:
      'All three Zero Trust webhook checks pass: the HMAC SHA-256 over `${timestamp}.${rawBody}` matches via constant-time comparison, age (18s) is inside the 300s tolerance window, and event ID evt_pay_90142 has never been processed before.',
  },
  {
    id: 'wh-tampered',
    label: '02. Tampered amount body',
    eventId: 'evt_pay_90143',
    eventType: 'payment.succeeded',
    ageSeconds: 22,
    wireBody: JSON.stringify(
      { id: 'evt_pay_90143', type: 'payment.succeeded', amountCents: 999900, accountId: 'acc_42' },
      null,
      2
    ),
    signedBody: JSON.stringify(
      { id: 'evt_pay_90143', type: 'payment.succeeded', amountCents: 4900, accountId: 'acc_42' },
      null,
      2
    ),
    signedWithSecret: DEMO_SIGNING_SECRET,
    alreadyProcessed: false,
    expectedDecision: 'reject',
    expectedReason: '401 Rejected — Body altered in transit (HMAC SHA-256 mismatch)',
    explanation:
      'Someone modified amountCents from 4900 to 999900 after signing! Because HMAC SHA-256 hashes the exact raw bytes, changing even a single digit produces a completely different digest.',
  },
  {
    id: 'wh-stale-replay',
    label: '03. Stale timestamp replay',
    eventId: 'evt_pay_88410',
    eventType: 'credits.grant',
    ageSeconds: 1140, // 19 minutes old!
    wireBody: JSON.stringify(
      { id: 'evt_pay_88410', type: 'credits.grant', credits: 500, accountId: 'acc_42' },
      null,
      2
    ),
    signedBody: JSON.stringify(
      { id: 'evt_pay_88410', type: 'credits.grant', credits: 500, accountId: 'acc_42' },
      null,
      2
    ),
    signedWithSecret: DEMO_SIGNING_SECRET,
    alreadyProcessed: false,
    expectedDecision: 'reject',
    expectedReason: '400 Rejected — Timestamp too old (19 min > 5 min replay window)',
    explanation:
      'Even though the cryptographic signature is 100% authentic, an attacker captured this old request and replayed it 19 minutes later! Binding the timestamp into the HMAC and rejecting stale timestamps stops time-shifted replay attacks.',
  },
  {
    id: 'wh-duplicate-replay',
    label: '04. Duplicate ID replay',
    eventId: 'evt_pay_90142',
    eventType: 'payment.succeeded',
    ageSeconds: 31,
    wireBody: JSON.stringify(
      { id: 'evt_pay_90142', type: 'payment.succeeded', amountCents: 4900, accountId: 'acc_42' },
      null,
      2
    ),
    signedBody: JSON.stringify(
      { id: 'evt_pay_90142', type: 'payment.succeeded', amountCents: 4900, accountId: 'acc_42' },
      null,
      2
    ),
    signedWithSecret: DEMO_SIGNING_SECRET,
    alreadyProcessed: true,
    expectedDecision: 'reject',
    expectedReason: '409 Rejected — Duplicate event ID already processed (Idempotency guard)',
    explanation:
      'Within the 5-minute window, an attacker (or flaky retry) replayed the exact valid request evt_pay_90142! Recording processed event IDs in Redis/DB with a TTL prevents double-crediting accounts.',
  },
  {
    id: 'wh-forged-secret',
    label: '05. Forged sender secret',
    eventId: 'evt_pay_90199',
    eventType: 'subscription.upgraded',
    ageSeconds: 9,
    wireBody: JSON.stringify(
      { id: 'evt_pay_90199', type: 'subscription.upgraded', plan: 'enterprise', accountId: 'acc_99' },
      null,
      2
    ),
    signedBody: JSON.stringify(
      { id: 'evt_pay_90199', type: 'subscription.upgraded', plan: 'enterprise', accountId: 'acc_99' },
      null,
      2
    ),
    signedWithSecret: ATTACKER_WRONG_SECRET,
    alreadyProcessed: false,
    expectedDecision: 'reject',
    expectedReason: '401 Rejected — Forged signature created with wrong secret',
    explanation:
      'An attacker sent a fake "subscription.upgraded" webhook directly to your endpoint and signed it with a guessed key. Without the real shared webhook secret, the HMAC digest cannot match.',
  },
];

const HARDENED_WEBHOOK_CODE = `import crypto from "node:crypto";

// Use express.raw({ type: "application/json" }) so req.body is the exact raw bytes!
app.post("/api/webhooks/billing", express.raw({ type: "application/json" }), async (req, res) => {
  const ts = Number(req.headers["x-webhook-timestamp"]);
  const sig = String(req.headers["x-webhook-signature"] || "");
  const eventId = String(req.headers["x-webhook-event-id"] || "");

  // 1. Reject missing or stale timestamps (> 5 min tolerance)
  if (!Number.isFinite(ts) || Math.abs(Math.floor(Date.now() / 1000) - ts) > 300) {
    return res.status(400).json({ error: "Stale webhook timestamp" });
  }

  // 2. Compute HMAC SHA-256 over \`\${ts}.\${rawBody}\` using server env secret
  const rawBody = req.body.toString("utf8");
  const expected = crypto
    .createHmac("sha256", process.env.WEBHOOK_SECRET!)
    .update(\`\${ts}.\${rawBody}\`)
    .digest("hex");

  // 3. Constant-time comparison prevents timing side-channel leaks
  const expectedBuf = Buffer.from(expected, "hex");
  const receivedBuf = Buffer.from(sig.replace(/^v1=/, ""), "hex");
  if (expectedBuf.length !== receivedBuf.length || !crypto.timingSafeEqual(expectedBuf, receivedBuf)) {
    return res.status(401).json({ error: "Invalid webhook signature" });
  }

  // 4. Atomic idempotency check in Redis (SET NX EX) blocks in-window replays
  const fresh = await redis.set(\`wh:seen:\${eventId}\`, "1", "EX", 600, "NX");
  if (!fresh) return res.status(409).json({ error: "Duplicate event replayed" });

  await processVerifiedEvent(JSON.parse(rawBody));
  res.json({ received: true });
});`;

const AI_WEBHOOK_PROMPT =
  'Harden our webhook handler: read raw request bytes via express.raw(), verify HMAC SHA-256 over `${timestamp}.${rawBody}` using crypto.timingSafeEqual, enforce a 300s timestamp tolerance window, and deduplicate event IDs with Redis SET NX EX to stop replay attacks.';

interface WebhookSignatureLabProps {
  completed: boolean;
  onComplete: () => void;
  onExit: () => void;
  onContextChange?: (ctx: ActiveTutorContext) => void;
}

export function WebhookSignatureLab({
  completed,
  onComplete,
  onExit,
  onContextChange,
}: WebhookSignatureLabProps) {
  const { reduceMotion } = useProgress();
  const [selectedCaseId, setSelectedCaseId] = useState<string>(WEBHOOK_CASES[0].id);
  const [baseEpoch] = useState<number>(() => Math.floor(Date.now() / 1000));

  // Interactive editable body so learners can tamper and watch the HMAC break live!
  const currentCase = useMemo(
    () => WEBHOOK_CASES.find((c) => c.id === selectedCaseId) ?? WEBHOOK_CASES[0],
    [selectedCaseId]
  );

  const [editableBody, setEditableBody] = useState<string>(currentCase.wireBody);
  const [toleranceSec, setToleranceSec] = useState<number>(300);
  const [checkHmac, setCheckHmac] = useState<boolean>(true);
  const [checkTimestamp, setCheckTimestamp] = useState<boolean>(true);
  const [checkNonceCache, setCheckNonceCache] = useState<boolean>(true);

  const [receivedSig, setReceivedSig] = useState<string>('');
  const [expectedSig, setExpectedSig] = useState<string>('');

  // Learner verification progress across the 5 cases (persisted so solved verdicts stay visible on review)
  const [solvedIds, setSolvedIds] = useState<string[]>(() => {
    const valid = new Set(WEBHOOK_CASES.map((c) => c.id));
    let saved: string[] = [];
    try {
      const raw = localStorage.getItem('learn_to_code_webhook_solved_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          saved = parsed.filter((id): id is string => typeof id === 'string' && valid.has(id));
        }
      }
    } catch {
      // ignore storage errors
    }
    if (completed) return WEBHOOK_CASES.map((c) => c.id);
    return saved;
  });
  const [decisionFeedback, setDecisionFeedback] = useState<{
    ok: boolean;
    title: string;
    detail: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [copiedPrompt, setCopiedPrompt] = useState<boolean>(false);
  const [burstKey, setBurstKey] = useState<number>(0);

  // Sync editable body & pre-show solved verdict whenever switching case
  useEffect(() => {
    setEditableBody(currentCase.wireBody);
    if (solvedIds.includes(currentCase.id)) {
      setDecisionFeedback({
        ok: true,
        title:
          currentCase.expectedDecision === 'accept'
            ? 'Solved · Safely Accepted (200 OK)'
            : 'Solved · Attack Blocked',
        detail: currentCase.explanation,
      });
    } else {
      setDecisionFeedback(null);
    }
  }, [currentCase, solvedIds]);

  const headerTimestamp = baseEpoch - currentCase.ageSeconds;

  // Recompute real HMAC SHA-256 digests whenever case or editable body changes
  useEffect(() => {
    let active = true;
    const run = async () => {
      const incoming = await computeHmacSha256Hex(
        currentCase.signedWithSecret,
        `${headerTimestamp}.${currentCase.signedBody}`
      );
      const serverComputed = await computeHmacSha256Hex(
        DEMO_SIGNING_SECRET,
        `${headerTimestamp}.${editableBody}`
      );
      if (active) {
        setReceivedSig(incoming);
        setExpectedSig(serverComputed);
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [currentCase, editableBody, headerTimestamp]);

  const hmacMatches = Boolean(receivedSig) && receivedSig === expectedSig;
  const timestampFresh = currentCase.ageSeconds <= toleranceSec;
  const eventUnique = !currentCase.alreadyProcessed;

  // Compute what the server *actually* does given the learner's active guard toggles
  const serverWouldAccept =
    (!checkHmac || hmacMatches) &&
    (!checkTimestamp || timestampFresh) &&
    (!checkNonceCache || eventUnique);

  useEffect(() => {
    if (!onContextChange) return;
    onContextChange({
      lessonTitle: `Webhook Security Lab · ${currentCase.label}`,
      courseName: 'Security Audit Lab',
      stepType: 'webhook-hmac-lab',
      stepPrompt: `Validating HMAC SHA-256 and replay protection for ${currentCase.eventId} (age ${currentCase.ageSeconds}s).`,
      userCode: editableBody,
      lastError: `HMAC match: ${hmacMatches}, Fresh: ${timestampFresh}, Unique ID: ${eventUnique}`,
    });
  }, [currentCase, editableBody, hmacMatches, timestampFresh, eventUnique, onContextChange]);

  const handleLearnerVerdict = (verdict: 'accept' | 'reject') => {
    // Also check if user manually edited the valid case body (if so, tampering makes it reject!)
    const effectiveExpected: 'accept' | 'reject' =
      currentCase.id === 'wh-valid' && editableBody !== currentCase.wireBody
        ? 'reject'
        : currentCase.expectedDecision;

    const isRight = verdict === effectiveExpected;

    if (isRight) {
      setDecisionFeedback({
        ok: true,
        title:
          effectiveExpected === 'accept'
            ? 'Correct — Webhook Safely Accepted!'
            : 'Correct — Attack Blocked!',
        detail:
          currentCase.id === 'wh-valid' && editableBody !== currentCase.wireBody
            ? 'Nice catch! Because you edited the raw JSON body in the playground, the HMAC SHA-256 signature no longer matched and had to be rejected.'
            : currentCase.explanation,
      });

      setSolvedIds((prev) => {
        if (prev.includes(currentCase.id)) return prev;
        const next = [...prev, currentCase.id];
        try {
          localStorage.setItem('learn_to_code_webhook_solved_v1', JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
        if (next.length === WEBHOOK_CASES.length) {
          setBurstKey((k) => k + 1);
          onComplete();
        }
        return next;
      });
    } else {
      setDecisionFeedback({
        ok: false,
        title:
          verdict === 'accept'
            ? 'Dangerous — You accepted a malicious or replayed webhook!'
            : 'False positive — That webhook was legitimate!',
        detail: currentCase.explanation,
      });
    }
  };

  const handleCopy = async (text: string, kind: 'code' | 'prompt') => {
    try {
      await navigator.clipboard.writeText(text);
      if (kind === 'code') {
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 1800);
      } else {
        setCopiedPrompt(true);
        window.setTimeout(() => setCopiedPrompt(false), 1800);
      }
    } catch {
      // ignore clipboard errors
    }
  };

  const allSolved = solvedIds.length === WEBHOOK_CASES.length;

  return (
    <div className="max-w-6xl mx-auto px-5 lg:px-8 py-6 space-y-5">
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
          <span className="font-semibold text-[var(--ink)]">Webhook Signature Lab</span>
          <span aria-hidden="true">·</span>
          <span>HMAC SHA-256 · Replay Protection</span>
          <span aria-hidden="true">·</span>
          <span className="font-code font-semibold text-[var(--green-dark)]">
            {solvedIds.length}/{WEBHOOK_CASES.length} verified
          </span>
        </div>
      </div>

      {/* Header + 5 Incoming Webhook Cases */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SPRING_CARD}
        className="surface-card relative overflow-hidden rounded-2xl p-5 lg:p-6 space-y-5"
      >
        {!reduceMotion && burstKey > 0 && <WebhookCelebrationBurst burstKey={burstKey} />}

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
                <Webhook className="w-3.5 h-3.5" />
                Cryptographic Verification Sandbox
              </span>
              <span aria-hidden="true">·</span>
              <span>Live Web Crypto HMAC SHA-256</span>
              {(completed || allSolved) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--green-dark)]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Lab Mastered
                  </span>
                </>
              )}
            </div>
            <h1 className="text-xl lg:text-2xl font-bold text-[var(--ink)] tracking-tight">
              Webhook Security &amp; Signature Verification
            </h1>
            <p className="text-sm text-[var(--dim)] max-w-2xl leading-relaxed">
              Inspect 5 incoming billing webhooks, compare live HMAC SHA-256 digests, test tampering
              the raw body yourself, and decide whether to accept or block replay &amp; forgery attempts.
            </p>
          </div>
        </div>

        {/* 5 Case Selector Tabs */}
        <div
          role="tablist"
          aria-label="Webhook verification scenarios"
          className="relative z-10 flex flex-wrap items-center gap-2"
        >
          {WEBHOOK_CASES.map((c) => {
            const active = c.id === currentCase.id;
            const solved = solvedIds.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCaseId(c.id)}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-[var(--pri-soft)]/55 border-[var(--pri)] text-[var(--ink)]'
                    : solved
                      ? 'bg-[var(--green-soft)]/60 border-[var(--green)]/40 text-[var(--ink)]'
                      : 'bg-[var(--surface-2)] border-[var(--line)] text-[var(--dim)] hover:border-[var(--sky)] hover:text-[var(--ink)]'
                }`}
              >
                {solved && <Check className="w-3.5 h-3.5 text-[var(--green-dark)] stroke-[2.75]" />}
                {c.label}
              </button>
            );
          })}
        </div>
      </motion.section>

      {/* Main Two-Zone Verification Sandbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT ZONE (7 cols): Incoming Headers, Editable Raw Body & Live HMAC Comparator */}
        <section className="lg:col-span-7 surface-card rounded-2xl p-5 lg:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[var(--ink)]">
                Incoming HTTP Webhook Request
              </h2>
              <p className="text-xs text-[var(--dim)] mt-0.5">
                Try editing a single character in the raw JSON body below to watch the real HMAC SHA-256 digest break instantly.
              </p>
            </div>
            {editableBody !== currentCase.wireBody && (
              <button
                type="button"
                onClick={() => setEditableBody(currentCase.wireBody)}
                className="btn-flat text-xs px-2.5 py-1.5"
              >
                <RotateCcw className="w-3 h-3" />
                Restore original body
              </button>
            )}
          </div>

          {/* Signed Headers */}
          <div className="rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] p-3.5 font-code text-xs space-y-1.5 overflow-x-auto">
            <div className="font-bold text-[var(--ink)]">POST /api/webhooks/billing HTTP/1.1</div>
            <div className="text-[var(--dim)]">
              <span className="text-[var(--muted)]">X-Webhook-Event-Id:</span>{' '}
              <span className="text-[var(--ink)]">{currentCase.eventId}</span>{' '}
              {currentCase.alreadyProcessed && (
                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                  (seen in Redis cache 31s ago!)
                </span>
              )}
            </div>
            <div className="text-[var(--dim)]">
              <span className="text-[var(--muted)]">X-Webhook-Timestamp:</span>{' '}
              <span className="text-[var(--ink)]">{headerTimestamp}</span>{' '}
              <span
                className={
                  timestampFresh
                    ? 'text-[var(--green-dark)]'
                    : 'text-[var(--danger)] font-semibold'
                }
              >
                ({currentCase.ageSeconds}s ago)
              </span>
            </div>
            <div className="text-[var(--dim)] break-all">
              <span className="text-[var(--muted)]">X-Webhook-Signature:</span>{' '}
              <span className="text-[var(--ink)]">
                t={headerTimestamp},v1={receivedSig || 'computing...'}
              </span>
            </div>
          </div>

          {/* Interactive Raw Payload Editor */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="webhook-raw-body" className="font-semibold text-[var(--ink)]">
                Raw Request Body (signed as <code className="font-code">{`${headerTimestamp}.\${rawBody}`}</code>)
              </label>
              <span className="font-code text-[11px] text-[var(--muted)]">
                {editableBody.length} bytes
              </span>
            </div>
            <textarea
              id="webhook-raw-body"
              value={editableBody}
              onChange={(e) => setEditableBody(e.target.value)}
              rows={6}
              spellCheck={false}
              className="w-full rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] p-3.5 font-code text-xs text-[var(--ink)] focus:outline-none focus:border-[var(--sky)] leading-relaxed resize-y"
            />
          </div>

          {/* Live Cryptographic HMAC SHA-256 Digest Comparison */}
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[var(--ink)] inline-flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[var(--pri)]" />
                Live HMAC SHA-256 Comparison
              </span>
              <span
                className={`font-code font-semibold inline-flex items-center gap-1 ${
                  hmacMatches ? 'text-[var(--green-dark)]' : 'text-[var(--danger)]'
                }`}
              >
                {hmacMatches ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Digests match
                  </>
                ) : (
                  <>
                    <XCircle className="w-3.5 h-3.5" />
                    Digest mismatch
                  </>
                )}
              </span>
            </div>

            <div className="space-y-2 font-code text-[11px] break-all">
              <div>
                <div className="text-[var(--muted)] mb-0.5">Received header (v1):</div>
                <div className="p-2 rounded-lg bg-[var(--surface)] border border-[var(--line)] text-[var(--ink)]">
                  {receivedSig || 'computing...'}
                </div>
              </div>
              <div>
                <div className="text-[var(--muted)] mb-0.5">
                  Server recomputed HMAC(secret, &quot;{headerTimestamp}.&lt;rawBody&gt;&quot;):
                </div>
                <div
                  className={`p-2 rounded-lg border ${
                    hmacMatches
                      ? 'bg-[var(--green-soft)] border-[var(--green)]/40 text-[var(--green-dark)]'
                      : 'bg-[var(--danger-soft)] border-[var(--danger)]/40 text-[var(--danger)]'
                  }`}
                >
                  {expectedSig || 'computing...'}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT ZONE (5 cols): Server Guard Pipeline + Learner Decision */}
        <section className="lg:col-span-5 space-y-5">
          <div className="surface-card rounded-2xl p-5 space-y-4">
            <div className="space-y-0.5">
              <h2 className="text-sm font-bold text-[var(--ink)]">
                Server Verification Checks
              </h2>
              <p className="text-xs text-[var(--dim)]">
                Toggle defenses to see how skipping any single layer opens a replay or forgery hole.
              </p>
            </div>

            {/* 3 Defense Check Rows */}
            <div className="space-y-2">
              <GuardStatusToggle
                icon={Lock}
                label="HMAC SHA-256 signature check"
                statusText={hmacMatches ? 'Passed' : 'Failed (Mismatch)'}
                passed={hmacMatches}
                enabled={checkHmac}
                onToggle={() => setCheckHmac((v) => !v)}
              />
              <GuardStatusToggle
                icon={Clock}
                label={`Timestamp freshness (≤ ${toleranceSec}s)`}
                statusText={
                  timestampFresh
                    ? `Fresh (${currentCase.ageSeconds}s)`
                    : `Expired (${currentCase.ageSeconds}s)`
                }
                passed={timestampFresh}
                enabled={checkTimestamp}
                onToggle={() => setCheckTimestamp((v) => !v)}
              />
              <GuardStatusToggle
                icon={RefreshCw}
                label="Event ID replay cache (Redis NX)"
                statusText={eventUnique ? 'Unseen ID' : 'Duplicate Replay'}
                passed={eventUnique}
                enabled={checkNonceCache}
                onToggle={() => setCheckNonceCache((v) => !v)}
              />
            </div>

            {/* Replay Tolerance Window Slider */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <label htmlFor="wh-tolerance-slider" className="font-semibold text-[var(--ink)]">
                  Replay tolerance window
                </label>
                <span className="font-code font-bold text-[var(--pri-text)]">
                  {toleranceSec}s ({Math.round(toleranceSec / 60)} min)
                </span>
              </div>
              <input
                id="wh-tolerance-slider"
                type="range"
                min={60}
                max={600}
                step={60}
                value={toleranceSec}
                onChange={(e) => setToleranceSec(Number(e.target.value))}
                className="w-full accent-[var(--pri)] cursor-pointer"
              />
            </div>

            {/* Live Server Preview Outcome */}
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 ${
                serverWouldAccept
                  ? 'bg-[var(--green-soft)]/70 border-[var(--green)]/40 text-[var(--ink)]'
                  : 'bg-[var(--danger-soft)]/70 border-[var(--danger)]/40 text-[var(--ink)]'
              }`}
            >
              <span className="font-semibold">With current guards, server returns:</span>
              <span
                className={`font-code font-bold ${
                  serverWouldAccept ? 'text-[var(--green-dark)]' : 'text-[var(--danger)]'
                }`}
              >
                {serverWouldAccept ? '200 ACCEPT' : '401/409 REJECT'}
              </span>
            </div>

            {/* Learner Audit Verdict Buttons */}
            <div className="pt-2 border-t border-[var(--line-subtle)] space-y-2.5">
              <div className="text-xs font-semibold text-[var(--ink)]">
                Your verdict for {currentCase.label}:
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <motion.button
                  type="button"
                  whileHover={{ y: -1.5 }}
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => handleLearnerVerdict('accept')}
                  className="btn-flat justify-center text-xs py-2.5 border-[var(--green)]/45 hover:bg-[var(--green-soft)] text-[var(--ink)]"
                >
                  <ShieldCheck className="w-4 h-4 text-[var(--green-dark)]" />
                  Accept (200)
                </motion.button>
                <motion.button
                  type="button"
                  whileHover={{ y: -1.5 }}
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => handleLearnerVerdict('reject')}
                  className="btn-primary justify-center text-xs py-2.5"
                >
                  <ShieldAlert className="w-4 h-4" />
                  Reject &amp; Block
                </motion.button>
              </div>
            </div>

            <AnimatePresence mode="wait">
              {decisionFeedback && (
                <motion.div
                  key={decisionFeedback.title}
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={SPRING_BOUNCY}
                  className={`rounded-xl border p-3.5 text-xs space-y-1 leading-relaxed ${
                    decisionFeedback.ok
                      ? 'bg-[var(--green-soft)] border-[var(--green)]/45 text-[var(--ink)]'
                      : 'bg-[var(--danger-soft)] border-[var(--danger)]/45 text-[var(--ink)] animate-shake'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5">
                    {decisionFeedback.ok ? (
                      <CheckCircle2 className="w-4 h-4 text-[var(--green-dark)] shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-[var(--danger)] shrink-0" />
                    )}
                    {decisionFeedback.title}
                  </div>
                  <p className="text-[var(--dim)] m-0">{decisionFeedback.detail}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {allSolved && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={SPRING_BOUNCY}
              className="rounded-2xl border border-[var(--green)]/45 bg-[var(--green-soft)] p-4 space-y-2"
            >
              <div className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--green-dark)]">
                <Sparkles className="w-4 h-4" />
                All 5 Webhook Scenarios Mastered!
              </div>
              <p className="text-xs text-[var(--dim)] leading-relaxed m-0">
                You now know how to defend payment &amp; automation webhooks against payload
                tampering, forged secrets, stale replays, and duplicate event IDs.
              </p>
            </motion.div>
          )}
        </section>
      </div>

      {/* Reference Hardened Implementation + Copyable AI Prompt */}
      <section className="surface-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-[var(--line)] bg-[var(--surface-2)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-[var(--ink)] inline-flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-[var(--green-dark)]" />
            Production-hardened HMAC SHA-256 webhook handler (Node / Express)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy(HARDENED_WEBHOOK_CODE, 'code')}
              className="btn-flat text-[11px] px-2.5 py-1"
            >
              {copiedCode ? (
                <>
                  <Check className="w-3 h-3 text-[var(--green)]" />
                  Copied code
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  Copy handler
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleCopy(AI_WEBHOOK_PROMPT, 'prompt')}
              className="btn-flat text-[11px] px-2.5 py-1"
            >
              {copiedPrompt ? (
                <>
                  <Check className="w-3 h-3 text-[var(--green)]" />
                  Copied prompt
                </>
              ) : (
                <>
                  <Terminal className="w-3 h-3" />
                  Copy AI prompt
                </>
              )}
            </button>
          </div>
        </div>
        <pre className="p-4 text-xs font-code text-[var(--ink)] bg-[var(--code-bg)] overflow-x-auto m-0 leading-relaxed">
          <code>{HARDENED_WEBHOOK_CODE}</code>
        </pre>
      </section>
    </div>
  );
}

function GuardStatusToggle({
  icon: Icon,
  label,
  statusText,
  passed,
  enabled,
  onToggle,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  statusText: string;
  passed: boolean;
  enabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      onClick={onToggle}
      className={`w-full rounded-xl border p-3 text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
        !enabled
          ? 'bg-[var(--surface-2)] border-[var(--line)] opacity-70'
          : passed
            ? 'bg-[var(--green-soft)]/65 border-[var(--green)]/40'
            : 'bg-[var(--danger-soft)]/65 border-[var(--danger)]/40'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Icon
          className={`w-4 h-4 shrink-0 ${
            !enabled
              ? 'text-[var(--muted)]'
              : passed
                ? 'text-[var(--green-dark)]'
                : 'text-[var(--danger)]'
          }`}
        />
        <div className="min-w-0">
          <div className="text-xs font-semibold text-[var(--ink)] truncate">{label}</div>
          <div
            className={`text-[11px] font-code font-semibold ${
              !enabled
                ? 'text-[var(--muted)]'
                : passed
                  ? 'text-[var(--green-dark)]'
                  : 'text-[var(--danger)]'
            }`}
          >
            {enabled ? statusText : 'Guard disabled'}
          </div>
        </div>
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
}

const WH_SHARDS = Array.from({ length: 26 }, (_, i) => {
  const angle = (i / 26) * Math.PI * 2;
  const dist = 70 + (i % 4) * 30;
  const colors = ['#10b981', '#e54d2e', '#38bdf8', '#f59e0b'];
  return {
    id: i,
    tx: Math.cos(angle) * dist,
    ty: Math.sin(angle) * dist - 18,
    rot: (i % 2 === 0 ? 1 : -1) * 150,
    color: colors[i % colors.length],
    delay: (i % 4) * 0.025,
  };
});

function WebhookCelebrationBurst({ burstKey }: { burstKey: number }) {
  return (
    <div
      key={burstKey}
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-12 z-20 -translate-x-1/2"
    >
      {WH_SHARDS.map((p) => (
        <motion.span
          key={p.id}
          initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
          animate={{
            x: p.tx,
            y: [0, p.ty, p.ty + 30],
            scale: [0, 1.2, 0.2],
            opacity: [1, 1, 0],
            rotate: p.rot,
          }}
          transition={{ duration: 0.95, delay: p.delay, ease: [0.16, 1, 0.3, 1] }}
          style={{ backgroundColor: p.color }}
          className="absolute w-2 h-2 rounded-sm"
        />
      ))}
    </div>
  );
}
