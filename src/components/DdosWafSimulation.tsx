import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Flame,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { useProgress } from '../context/ProgressContext';
import type { ActiveTutorContext } from './LessonPlayer';

const SPRING_SNAPPY = { type: 'spring' as const, stiffness: 420, damping: 26, mass: 0.75 };
const SPRING_BOUNCY = { type: 'spring' as const, stiffness: 340, damping: 18, mass: 0.8 };
const SPRING_CARD = { type: 'spring' as const, stiffness: 320, damping: 28, mass: 0.85 };

export interface DdosWaveDef {
  id: string;
  title: string;
  shortLabel: string;
  difficulty: 'Essential' | 'Intermediate' | 'Advanced';
  summary: string;
  guidanceHint: string;
  legitBaseRps: number;
  attackBaseRps: number;
  /** Composition of the attack traffic (sums to 1.0) */
  mix: {
    volumetricFlood: number;
    sqliProbes: number;
    pathTraversal: number;
    xssProbes: number;
    headlessBots: number;
  };
  usesSpoofedXff: boolean;
  sampleAttackLogs: {
    method: 'GET' | 'POST';
    path: string;
    vector: 'flood' | 'sqli' | 'traversal' | 'xss' | 'bot';
  }[];
  aiPromptTip: string;
}

export const DDOS_WAVES: DdosWaveDef[] = [
  {
    id: 'ddos-l7-flood',
    title: 'Layer-7 HTTP Flood & Traffic Spike',
    shortLabel: '01. HTTP Flood',
    difficulty: 'Essential',
    summary:
      'A 1,650 req/s botnet is hammering /api/search and /api/login while 180 req/s of real shoppers browse your app.',
    guidanceHint:
      'Dial Nginx rate down into the 8–15 r/s sweet spot with burst 10–20 so shoppers pass, enable limit_conn, and switch on Bot & IP Reputation WAF rules.',
    legitBaseRps: 180,
    attackBaseRps: 1650,
    mix: {
      volumetricFlood: 0.65,
      sqliProbes: 0.0,
      pathTraversal: 0.0,
      xssProbes: 0.0,
      headlessBots: 0.35,
    },
    usesSpoofedXff: false,
    sampleAttackLogs: [
      { method: 'GET', path: '/api/v1/search?q=random_9921', vector: 'flood' },
      { method: 'POST', path: '/api/v1/auth/login', vector: 'bot' },
      { method: 'GET', path: '/api/v1/catalog?page=481', vector: 'flood' },
    ],
    aiPromptTip:
      'Configure Nginx with limit_req_zone ($binary_remote_addr, rate=10r/s, burst=15 nodelay, status 429) and limit_conn per IP, paired with edge bot reputation rules.',
  },
  {
    id: 'ddos-waf-scanner',
    title: 'SQLi, XSS & Path Traversal Bot Storm',
    shortLabel: '02. WAF Exploit Storm',
    difficulty: 'Intermediate',
    summary:
      'Distributed exploit scanners are spraying SQL injection, /.env traversal, and XSS payloads at moderate speed to evade basic rate limits.',
    guidanceHint:
      'Rate limits alone cannot catch slow exploit probes — enable SQLi Filter, Path Traversal Blocker, and XSS Sanitization in the WAF rule set alongside healthy Nginx limits.',
    legitBaseRps: 210,
    attackBaseRps: 940,
    mix: {
      volumetricFlood: 0.15,
      sqliProbes: 0.35,
      pathTraversal: 0.25,
      xssProbes: 0.25,
      headlessBots: 0.0,
    },
    usesSpoofedXff: false,
    sampleAttackLogs: [
      { method: 'GET', path: "/api/v1/products?id=1' UNION SELECT * FROM users--", vector: 'sqli' },
      { method: 'GET', path: '/../../.env', vector: 'traversal' },
      { method: 'GET', path: '/search?q=<script>fetch(evil)</script>', vector: 'xss' },
    ],
    aiPromptTip:
      'Enable OWASP Core Rule Set WAF rules blocking SQL injection, path traversal (../ and .env), and XSS payloads at the edge proxy before traffic reaches Express.',
  },
  {
    id: 'ddos-multi-vector',
    title: 'Multi-Vector DDoS + Spoofed Proxy Bypass',
    shortLabel: '03. Multi-Vector DDoS',
    difficulty: 'Advanced',
    summary:
      'A 2,400 req/s blended attack combines HTTP flooding, SQLi probes, headless bots, and forged X-Forwarded-For headers to evade per-IP zones.',
    guidanceHint:
      'Turn on Trust Edge Proxy Only (real_ip_header) so forged headers cannot bypass Nginx, set tight Nginx rate/burst + limit_conn, and activate the SQLi, Bot, and IP Reputation WAF rules.',
    legitBaseRps: 240,
    attackBaseRps: 2400,
    mix: {
      volumetricFlood: 0.42,
      sqliProbes: 0.2,
      pathTraversal: 0.1,
      xssProbes: 0.08,
      headlessBots: 0.2,
    },
    usesSpoofedXff: true,
    sampleAttackLogs: [
      { method: 'POST', path: '/api/v1/checkout (X-Forwarded-For: spoofed)', vector: 'flood' },
      { method: 'GET', path: "/api/v1/orders?sort=1;DROP TABLE users--", vector: 'sqli' },
      { method: 'GET', path: '/.git/config', vector: 'traversal' },
      { method: 'POST', path: '/api/v1/auth/login (Empty User-Agent)', vector: 'bot' },
    ],
    aiPromptTip:
      'Harden Nginx for multi-vector DDoS: configure set_real_ip_from only for your CDN/edge CIDR so forged X-Forwarded-For headers are ignored, apply limit_req (10r/s, burst=15) + limit_conn, and enable WAF SQLi/Traversal/XSS/Bot rules.',
  },
];

interface DefenseConfig {
  ratePerSec: number; // 1..50 r/s
  burst: number; // 0..40
  nodelay: boolean;
  limitConn: boolean;
  trustEdgeRealIp: boolean;
  wafSqli: boolean;
  wafTraversal: boolean;
  wafXss: boolean;
  wafBotUa: boolean;
  wafIpReputation: boolean;
}

const DEFAULT_WEAK_CONFIG: DefenseConfig = {
  ratePerSec: 45,
  burst: 35,
  nodelay: false,
  limitConn: false,
  trustEdgeRealIp: false,
  wafSqli: false,
  wafTraversal: false,
  wafXss: false,
  wafBotUa: false,
  wafIpReputation: false,
};

const HARDENED_REVIEW_CONFIG: DefenseConfig = {
  ratePerSec: 12,
  burst: 15,
  nodelay: true,
  limitConn: true,
  trustEdgeRealIp: true,
  wafSqli: true,
  wafTraversal: true,
  wafXss: true,
  wafBotUa: true,
  wafIpReputation: true,
};

const DDOS_SAVED_CONFIGS_KEY = 'learn_to_code_ddos_configs_v1';

function loadSavedWaveConfig(waveId: string): DefenseConfig | null {
  try {
    const raw = localStorage.getItem(DDOS_SAVED_CONFIGS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, DefenseConfig>;
    return parsed[waveId] ?? null;
  } catch {
    return null;
  }
}

function saveWaveConfig(waveId: string, config: DefenseConfig): void {
  try {
    const raw = localStorage.getItem(DDOS_SAVED_CONFIGS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, DefenseConfig>) : {};
    parsed[waveId] = config;
    localStorage.setItem(DDOS_SAVED_CONFIGS_KEY, JSON.stringify(parsed));
  } catch {
    // ignore storage errors
  }
}

interface TickSnapshot {
  tick: number;
  legitServedPct: number;
  maliciousBlockedPct: number;
  originCpuPct: number;
  totalRps: number;
  blockedRps: number;
  passedAttackRps: number;
}

interface AccessLogLine {
  id: number;
  time: string;
  method: string;
  path: string;
  status: number;
  rule: string;
  tone: 'ok' | 'blocked' | 'overload';
}

function nowTimeStr(): string {
  const d = new Date();
  return [d.getHours(), d.getMinutes(), d.getSeconds()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

function evaluateDefense(wave: DdosWaveDef, cfg: DefenseConfig, jitter: number): {
  legitServedPct: number;
  maliciousBlockedPct: number;
  originCpuPct: number;
  totalRps: number;
  blockedRps: number;
  passedAttackRps: number;
  diagnostic: string;
} {
  const legitRps = Math.round(wave.legitBaseRps * (0.94 + jitter * 0.12));
  const attackRps = Math.round(wave.attackBaseRps * (0.92 + jitter * 0.16));

  // Effective rate-limit strength (0..1) on volumetric flood & bots
  let rateEffectiveness = 0;
  if (cfg.ratePerSec <= 15) {
    rateEffectiveness = 0.72 + (15 - cfg.ratePerSec) * 0.014;
  } else if (cfg.ratePerSec <= 25) {
    rateEffectiveness = 0.35 + (25 - cfg.ratePerSec) * 0.035;
  } else {
    rateEffectiveness = Math.max(0.05, (50 - cfg.ratePerSec) * 0.012);
  }
  if (cfg.burst <= 20) rateEffectiveness += 0.08;
  if (cfg.limitConn) rateEffectiveness += 0.14;
  if (cfg.nodelay) rateEffectiveness += 0.03;
  rateEffectiveness = Math.min(0.96, rateEffectiveness);

  // If wave uses spoofed X-Forwarded-For and trustEdgeRealIp is OFF, per-IP Nginx rate limit is largely bypassed!
  const effectiveIpRate =
    wave.usesSpoofedXff && !cfg.trustEdgeRealIp ? rateEffectiveness * 0.28 : rateEffectiveness;

  // Compute blocked fraction per attack vector
  const floodBlocked = Math.min(
    0.99,
    effectiveIpRate * 0.78 + (cfg.wafIpReputation ? 0.24 : 0) + (cfg.wafBotUa ? 0.12 : 0)
  );
  const botBlocked = Math.min(
    0.99,
    (cfg.wafBotUa ? 0.72 : 0) + (cfg.wafIpReputation ? 0.2 : 0) + effectiveIpRate * 0.35
  );
  const sqliBlocked = Math.min(0.99, (cfg.wafSqli ? 0.96 : 0) + effectiveIpRate * 0.12);
  const traversalBlocked = Math.min(0.99, (cfg.wafTraversal ? 0.96 : 0) + effectiveIpRate * 0.12);
  const xssBlocked = Math.min(0.99, (cfg.wafXss ? 0.96 : 0) + effectiveIpRate * 0.12);

  const weightedBlockedFrac =
    wave.mix.volumetricFlood * floodBlocked +
    wave.mix.headlessBots * botBlocked +
    wave.mix.sqliProbes * sqliBlocked +
    wave.mix.pathTraversal * traversalBlocked +
    wave.mix.xssProbes * xssBlocked;

  const maliciousBlockedPct = Math.round(Math.min(100, Math.max(0, weightedBlockedFrac * 100)));
  const blockedRps = Math.round(attackRps * weightedBlockedFrac);
  const passedAttackRps = Math.max(0, attackRps - blockedRps);

  // Origin CPU calculation based on unblocked attack traffic + legit load
  const originCpuPct = Math.round(
    Math.min(
      100,
      Math.max(12, 16 + (legitRps / 35) + (passedAttackRps / 16) + (jitter - 0.5) * 4)
    )
  );

  // Legitimate user success rate: hurt if Nginx rate/burst is overly tight OR if origin CPU overloads (>82%)
  let legitPenalty = 0;
  if (cfg.ratePerSec < 6) {
    legitPenalty += (6 - cfg.ratePerSec) * 9;
  }
  if (cfg.burst < 6) {
    legitPenalty += (6 - cfg.burst) * 3.5;
  }
  if (originCpuPct > 80) {
    legitPenalty += (originCpuPct - 80) * 2.2;
  }
  const legitServedPct = Math.round(Math.min(100, Math.max(18, 100 - legitPenalty)));

  // Actionable plain-English diagnostic
  let diagnostic = 'Defense balanced — hold steady while traffic stabilizes.';
  if (cfg.ratePerSec < 6 || cfg.burst < 6) {
    diagnostic =
      'False positives detected: Nginx rate or burst is too tight for legitimate shoppers (aim for rate 8–15 r/s and burst 10–20).';
  } else if (wave.usesSpoofedXff && !cfg.trustEdgeRealIp) {
    diagnostic =
      'Spoofed X-Forwarded-For headers are bypassing per-IP limits — enable Trust Edge Proxy Only (real_ip_header).';
  } else if (wave.mix.sqliProbes > 0 && !cfg.wafSqli) {
    diagnostic = 'SQL injection scanner traffic is reaching the origin — enable the WAF SQLi Filter.';
  } else if (wave.mix.pathTraversal > 0 && !cfg.wafTraversal) {
    diagnostic = 'Path traversal probes (/.env, ../) are slipping through — enable the WAF Path Traversal Blocker.';
  } else if (wave.mix.xssProbes > 0 && !cfg.wafXss) {
    diagnostic = 'XSS attack probes are hitting the origin — enable the WAF XSS Sanitization rule.';
  } else if (wave.mix.headlessBots > 0 && !cfg.wafBotUa) {
    diagnostic = 'Headless bot signatures are flooding endpoints — enable WAF Bot & Empty User-Agent Challenge.';
  } else if (cfg.ratePerSec > 16 || !cfg.limitConn) {
    diagnostic =
      'Origin CPU is still elevated — tighten Nginx rate to 8–15 r/s, enable limit_conn, and activate IP Reputation blocking.';
  } else if (maliciousBlockedPct < 90) {
    diagnostic = 'Almost there — enable IP Reputation Blocklist or tighten burst slightly to push blocking above 90%.';
  }

  return {
    legitServedPct,
    maliciousBlockedPct,
    originCpuPct,
    totalRps: legitRps + attackRps,
    blockedRps,
    passedAttackRps,
    diagnostic,
  };
}

interface DdosWafSimulationProps {
  clearedIds: string[];
  onWaveMitigated: (waveId: string) => void;
  onExit: () => void;
  onContextChange?: (ctx: ActiveTutorContext) => void;
}

export function DdosWafSimulation({
  clearedIds,
  onWaveMitigated,
  onExit,
  onContextChange,
}: DdosWafSimulationProps) {
  const { reduceMotion } = useProgress();
  const [waveId, setWaveId] = useState<string>(DDOS_WAVES[0].id);
  const [cfg, setCfg] = useState<DefenseConfig>(DEFAULT_WEAK_CONFIG);
  const [running, setRunning] = useState<boolean>(true);
  const [history, setHistory] = useState<TickSnapshot[]>([]);
  const [logs, setLogs] = useState<AccessLogLine[]>([]);
  const [stableTicks, setStableTicks] = useState<number>(0);
  const [mitigated, setMitigated] = useState<boolean>(false);
  const [burstKey, setBurstKey] = useState<number>(0);
  const [copiedConfig, setCopiedConfig] = useState<boolean>(false);
  const [downloadedConfig, setDownloadedConfig] = useState<boolean>(false);
  const [exportFormat, setExportFormat] = useState<'nginx' | 'waf' | 'bundle'>('bundle');
  const [copiedPrompt, setCopiedPrompt] = useState<boolean>(false);

  const tickRef = useRef<number>(0);
  const logSeqRef = useRef<number>(1);
  const cfgRef = useRef<DefenseConfig>(cfg);
  cfgRef.current = cfg;

  const wave = useMemo(
    () => DDOS_WAVES.find((w) => w.id === waveId) ?? DDOS_WAVES[0],
    [waveId]
  );
  const clearedSet = useMemo(() => new Set(clearedIds), [clearedIds]);
  const clearedSetRef = useRef<Set<string>>(clearedSet);
  clearedSetRef.current = clearedSet;

  const resetWave = useCallback((targetWave: DdosWaveDef, forceWeak = false) => {
    tickRef.current = 0;
    const isReviewingCleared = !forceWeak && clearedSetRef.current.has(targetWave.id);
    const initialCfg = isReviewingCleared
      ? loadSavedWaveConfig(targetWave.id) ?? HARDENED_REVIEW_CONFIG
      : DEFAULT_WEAK_CONFIG;

    setCfg(initialCfg);
    setRunning(!isReviewingCleared);
    setStableTicks(isReviewingCleared ? 3 : 0);
    setMitigated(isReviewingCleared);
    setCopiedConfig(false);
    setCopiedPrompt(false);

    // Seed initial 8 telemetry points so the chart is immediately rich
    const seed: TickSnapshot[] = [];
    for (let i = 1; i <= 8; i++) {
      const ev = evaluateDefense(targetWave, initialCfg, (i % 5) / 5);
      seed.push({
        tick: i,
        legitServedPct: ev.legitServedPct,
        maliciousBlockedPct: ev.maliciousBlockedPct,
        originCpuPct: ev.originCpuPct,
        totalRps: ev.totalRps,
        blockedRps: ev.blockedRps,
        passedAttackRps: ev.passedAttackRps,
      });
    }
    tickRef.current = 8;
    setHistory(seed);
    setLogs(
      isReviewingCleared
        ? [
            {
              id: logSeqRef.current++,
              time: nowTimeStr(),
              method: targetWave.sampleAttackLogs[0].method,
              path: targetWave.sampleAttackLogs[0].path,
              status: 403,
              rule: 'Saved WAF + Nginx defense active',
              tone: 'blocked',
            },
            {
              id: logSeqRef.current++,
              time: nowTimeStr(),
              method: 'GET',
              path: '/api/v1/products?featured=true',
              status: 200,
              rule: 'Shopper served',
              tone: 'ok',
            },
          ]
        : [
            {
              id: logSeqRef.current++,
              time: nowTimeStr(),
              method: targetWave.sampleAttackLogs[0].method,
              path: targetWave.sampleAttackLogs[0].path,
              status: 503,
              rule: 'Origin overloaded',
              tone: 'overload',
            },
            {
              id: logSeqRef.current++,
              time: nowTimeStr(),
              method: 'GET',
              path: '/api/v1/products?featured=true',
              status: 200,
              rule: 'Legit traffic',
              tone: 'ok',
            },
          ]
    );
  }, []);

  useEffect(() => {
    resetWave(wave, false);
  }, [wave, resetWave]);

  // Real-time simulation loop
  useEffect(() => {
    if (!running || mitigated) return;

    const timer = window.setInterval(() => {
      tickRef.current += 1;
      const jitter = ((tickRef.current * 37) % 100) / 100;
      const currentCfg = cfgRef.current;
      const ev = evaluateDefense(wave, currentCfg, jitter);

      setHistory((prev) =>
        [
          ...prev,
          {
            tick: tickRef.current,
            legitServedPct: ev.legitServedPct,
            maliciousBlockedPct: ev.maliciousBlockedPct,
            originCpuPct: ev.originCpuPct,
            totalRps: ev.totalRps,
            blockedRps: ev.blockedRps,
            passedAttackRps: ev.passedAttackRps,
          },
        ].slice(-22)
      );

      // Append realistic Nginx / WAF access log entry
      const pickAttack = tickRef.current % 3 !== 0;
      if (pickAttack) {
        const sample =
          wave.sampleAttackLogs[tickRef.current % wave.sampleAttackLogs.length];
        const blockedByWaf =
          (sample.vector === 'sqli' && currentCfg.wafSqli) ||
          (sample.vector === 'traversal' && currentCfg.wafTraversal) ||
          (sample.vector === 'xss' && currentCfg.wafXss) ||
          (sample.vector === 'bot' && (currentCfg.wafBotUa || currentCfg.wafIpReputation));
        const blockedByNginx =
          ev.maliciousBlockedPct >= 65 &&
          (!wave.usesSpoofedXff || currentCfg.trustEdgeRealIp);

        const logEntry: AccessLogLine = blockedByWaf
          ? {
              id: logSeqRef.current++,
              time: nowTimeStr(),
              method: sample.method,
              path: sample.path,
              status: 403,
              rule: `WAF:${sample.vector.toUpperCase()}`,
              tone: 'blocked',
            }
          : blockedByNginx
            ? {
                id: logSeqRef.current++,
                time: nowTimeStr(),
                method: sample.method,
                path: sample.path,
                status: 429,
                rule: 'Nginx limit_req',
                tone: 'blocked',
              }
            : {
                id: logSeqRef.current++,
                time: nowTimeStr(),
                method: sample.method,
                path: sample.path,
                status: ev.originCpuPct > 84 ? 503 : 200,
                rule: ev.originCpuPct > 84 ? 'Origin overloaded' : 'Unblocked attack',
                tone: 'overload',
              };
        setLogs((prev) => [logEntry, ...prev].slice(0, 8));
      } else {
        const legitDropped = ev.legitServedPct < 88;
        setLogs((prev) =>
          [
            {
              id: logSeqRef.current++,
              time: nowTimeStr(),
              method: 'GET',
              path: '/api/v1/feed',
              status: legitDropped ? (currentCfg.ratePerSec < 6 ? 429 : 503) : 200,
              rule: legitDropped
                ? currentCfg.ratePerSec < 6
                  ? 'False positive (429)'
                  : 'Shopper hit 503'
                : 'Shopper served',
              tone: legitDropped ? ('overload' as const) : ('ok' as const),
            },
            ...prev,
          ].slice(0, 8)
        );
      }

      // Check defense stability goal: >=90% blocked, >=92% legit served, <55% CPU
      const meetsGoal =
        ev.maliciousBlockedPct >= 90 && ev.legitServedPct >= 92 && ev.originCpuPct < 55;

      setStableTicks((prev) => {
        const next = meetsGoal ? prev + 1 : 0;
        if (next >= 3) {
          saveWaveConfig(wave.id, currentCfg);
          setMitigated(true);
          setBurstKey((k) => k + 1);
          onWaveMitigated(wave.id);
        }
        return next;
      });
    }, 850);

    return () => window.clearInterval(timer);
  }, [running, mitigated, wave, onWaveMitigated]);

  const liveEval = useMemo(() => evaluateDefense(wave, cfg, 0.5), [wave, cfg]);

  // Generated real-world Nginx, ModSecurity WAF, and Combined Bundle snippets
  const generatedSnippets = useMemo(() => {
    const nginxLines: string[] = [
      '# Nginx Rate-Limiting & Proxy Hardening (nginx-rate-limit.conf)',
    ];
    if (cfg.trustEdgeRealIp) {
      nginxLines.push('# Trust ONLY your edge proxy / CDN CIDR — ignore forged X-Forwarded-For');
      nginxLines.push('set_real_ip_from 103.21.244.0/22;');
      nginxLines.push('real_ip_header CF-Connecting-IP;');
      nginxLines.push('real_ip_recursive on;');
      nginxLines.push('');
    }
    nginxLines.push(
      `limit_req_zone $binary_remote_addr zone=api_limit:10m rate=${cfg.ratePerSec}r/s;`
    );
    if (cfg.limitConn) {
      nginxLines.push('limit_conn_zone $binary_remote_addr zone=conn_per_ip:10m;');
    }
    nginxLines.push('limit_req_status 429;');
    nginxLines.push('limit_conn_status 429;');
    nginxLines.push('');
    nginxLines.push('location /api/ {');
    nginxLines.push(
      `  limit_req zone=api_limit burst=${cfg.burst}${cfg.nodelay ? ' nodelay' : ''};`
    );
    if (cfg.limitConn) {
      nginxLines.push('  limit_conn conn_per_ip 20;');
    }
    nginxLines.push('  add_header Retry-After 30 always;');
    nginxLines.push('  proxy_set_header X-Real-IP $remote_addr;');
    nginxLines.push('  proxy_pass http://app_upstream;');
    nginxLines.push('}');

    const wafLines: string[] = [
      '# Web Application Firewall Rules (ModSecurity / OWASP CRS - waf-rules.conf)',
      'SecRuleEngine On',
      '',
    ];
    if (cfg.wafSqli) {
      wafLines.push('# 1. Block SQL Injection & UNION payloads');
      wafLines.push(
        'SecRule ARGS|REQUEST_URI "@detectSQLi" "id:100101,phase:2,deny,status:403,log,msg:\'SQL Injection Detected\'"'
      );
      wafLines.push('');
    }
    if (cfg.wafTraversal) {
      wafLines.push('# 2. Block Path Traversal & Secret File Probes (../, .env, .git)');
      wafLines.push(
        'SecRule REQUEST_URI "@rx (\\.\\./|/\\.env|/\\.git|wp-admin)" "id:100102,phase:1,deny,status:403,log,msg:\'Path Traversal Blocked\'"'
      );
      wafLines.push('');
    }
    if (cfg.wafXss) {
      wafLines.push('# 3. Block Cross-Site Scripting (XSS) payloads');
      wafLines.push(
        'SecRule ARGS|REQUEST_BODY "@detectXSS" "id:100103,phase:2,deny,status:403,log,msg:\'XSS Payload Blocked\'"'
      );
      wafLines.push('');
    }
    if (cfg.wafBotUa) {
      wafLines.push('# 4. Challenge/Drop Empty User-Agent & Headless Bot Scrapers');
      wafLines.push(
        'SecRule REQUEST_HEADERS:User-Agent "@rx (^$|HeadlessChrome|sqlmap|python-httpx)" "id:100104,phase:1,deny,status:403,log,msg:\'Automated Bot Blocked\'"'
      );
      wafLines.push('');
    }
    if (cfg.wafIpReputation) {
      wafLines.push('# 5. Drop Known Botnet ASN & Bad-Reputation Flood IPs');
      wafLines.push(
        'SecRule REMOTE_ADDR "@ipMatchFromFile /etc/waf/botnet-denylist.txt" "id:100105,phase:1,deny,status:403,log,msg:\'Botnet IP Dropped\'"'
      );
      wafLines.push('');
    }
    if (
      !cfg.wafSqli &&
      !cfg.wafTraversal &&
      !cfg.wafXss &&
      !cfg.wafBotUa &&
      !cfg.wafIpReputation
    ) {
      wafLines.push('# WARNING: No WAF rules enabled yet. Toggle rules on the right to generate directives.');
    }

    const nginx = nginxLines.join('\n').trim();
    const waf = wafLines.join('\n').trim();
    const bundle = `${nginx}\n\n# ============================================================\n\n${waf}`;

    return {
      nginx: { filename: 'nginx-rate-limit.conf', content: nginx },
      waf: { filename: 'waf-rules.conf', content: waf },
      bundle: { filename: 'nginx-waf-security-bundle.conf', content: bundle },
    };
  }, [cfg]);

  const activeSnippet = generatedSnippets[exportFormat];

  useEffect(() => {
    if (!onContextChange) return;
    onContextChange({
      lessonTitle: `DDoS & WAF Simulation · ${wave.title}`,
      courseName: 'Security Audit Lab',
      stepType: 'ddos-waf-simulation',
      stepPrompt: liveEval.diagnostic,
      userCode: activeSnippet.content,
      lastError: `Origin CPU: ${liveEval.originCpuPct}%, Malicious blocked: ${liveEval.maliciousBlockedPct}%, Legit served: ${liveEval.legitServedPct}%`,
    });
  }, [wave, liveEval, activeSnippet.content, onContextChange]);

  const handleCopyConfig = async () => {
    try {
      await navigator.clipboard.writeText(activeSnippet.content);
      setCopiedConfig(true);
      window.setTimeout(() => setCopiedConfig(false), 1800);
    } catch {
      setCopiedConfig(false);
    }
  };

  const handleDownloadConfig = () => {
    try {
      const blob = new Blob([`${activeSnippet.content}\n`], {
        type: 'text/plain;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = activeSnippet.filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setDownloadedConfig(true);
      window.setTimeout(() => setDownloadedConfig(false), 1800);
    } catch {
      setDownloadedConfig(false);
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(wave.aiPromptTip);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      setCopiedPrompt(false);
    }
  };

  const nextWave =
    DDOS_WAVES.find((w) => w.id !== wave.id && !clearedSet.has(w.id)) ??
    DDOS_WAVES[(DDOS_WAVES.findIndex((w) => w.id === wave.id) + 1) % DDOS_WAVES.length];

  const healthLabel = mitigated
    ? { text: 'Protected', cls: 'text-[var(--green-dark)]', icon: ShieldCheck }
    : liveEval.originCpuPct >= 80
      ? { text: 'Overloaded', cls: 'text-[var(--danger)]', icon: Flame }
      : liveEval.originCpuPct >= 55
        ? { text: 'Under Stress', cls: 'text-amber-600 dark:text-amber-400', icon: AlertTriangle }
        : { text: 'Stabilizing', cls: 'text-sky-600 dark:text-sky-400', icon: Shield };
  const HealthIcon = healthLabel.icon;

  return (
    <div className="max-w-6xl mx-auto px-5 lg:px-8 py-6 space-y-5">
      {/* Top Bar */}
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

          <div
            role="tablist"
            aria-label="DDoS attack waves"
            className="inline-flex items-center p-1 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] gap-1 overflow-x-auto max-w-full"
          >
            {DDOS_WAVES.map((w) => {
              const active = w.id === wave.id;
              const solved = clearedSet.has(w.id);
              return (
                <button
                  key={w.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setWaveId(w.id)}
                  className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                    active ? 'text-[var(--ink)]' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="ddosWaveTab"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-lg bg-[var(--surface)] border border-[var(--line)] shadow-xs"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    {solved && <Check className="w-3 h-3 text-[var(--green-dark)] stroke-[2.75]" />}
                    {w.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!mitigated && (
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="btn-flat text-xs px-3 py-2 whitespace-nowrap"
            >
              {running ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  Pause attack
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Resume attack
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => resetWave(wave, true)}
            className="btn-flat text-xs px-3 py-2 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Incident Header & 4 Live Telemetry KPIs */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SPRING_CARD}
        className="surface-card relative overflow-hidden rounded-2xl p-5 lg:p-6 space-y-5"
      >
        {!reduceMotion && mitigated && <DdosCelebrationBurst burstKey={burstKey} />}

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)] tabular-nums">
              <span className={`inline-flex items-center gap-1.5 font-semibold ${healthLabel.cls}`}>
                <HealthIcon className="w-3.5 h-3.5" />
                {healthLabel.text}
              </span>
              <span aria-hidden="true">·</span>
              <span>{wave.difficulty}</span>
              <span aria-hidden="true">·</span>
              <span>Target: Blocked ≥ 90%, Shoppers ≥ 92%, CPU &lt; 55%</span>
            </div>

            <h1 className="text-xl lg:text-2xl font-bold text-[var(--ink)] tracking-tight">
              {wave.title}
            </h1>
            <p className="text-sm text-[var(--dim)] max-w-2xl leading-relaxed">{wave.summary}</p>
          </div>

          {!mitigated && stableTicks > 0 && (
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={SPRING_BOUNCY}
              className="rounded-xl border border-[var(--green)]/45 bg-[var(--green-soft)] px-4 py-2.5 text-xs font-semibold text-[var(--green-dark)] tabular-nums shrink-0"
            >
              Stabilizing defense ({stableTicks}/3)...
            </motion.div>
          )}
        </div>

        {/* 4 Live KPI Readouts */}
        <div className="relative z-10 grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
          <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--line)] p-3.5">
            <div className="text-[11px] text-[var(--muted)]">Origin CPU load</div>
            <div
              className={`text-xl font-code font-bold mt-0.5 ${
                liveEval.originCpuPct < 55
                  ? 'text-[var(--green-dark)]'
                  : liveEval.originCpuPct < 80
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-[var(--danger)]'
              }`}
            >
              {liveEval.originCpuPct}%
            </div>
            <div className="text-[11px] text-[var(--dim)] mt-0.5">Goal: &lt; 55%</div>
          </div>

          <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--line)] p-3.5">
            <div className="text-[11px] text-[var(--muted)]">Malicious blocked</div>
            <div
              className={`text-xl font-code font-bold mt-0.5 ${
                liveEval.maliciousBlockedPct >= 90
                  ? 'text-[var(--green-dark)]'
                  : 'text-[var(--danger)]'
              }`}
            >
              {liveEval.maliciousBlockedPct}%
            </div>
            <div className="text-[11px] text-[var(--dim)] mt-0.5">
              {liveEval.blockedRps} req/s dropped
            </div>
          </div>

          <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--line)] p-3.5">
            <div className="text-[11px] text-[var(--muted)]">Shoppers served (200)</div>
            <div
              className={`text-xl font-code font-bold mt-0.5 ${
                liveEval.legitServedPct >= 92
                  ? 'text-[var(--green-dark)]'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {liveEval.legitServedPct}%
            </div>
            <div className="text-[11px] text-[var(--dim)] mt-0.5">Goal: ≥ 92%</div>
          </div>

          <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--line)] p-3.5">
            <div className="text-[11px] text-[var(--muted)]">Incoming traffic</div>
            <div className="text-xl font-code font-bold text-[var(--ink)] mt-0.5">
              {liveEval.totalRps} <span className="text-xs font-normal text-[var(--muted)]">req/s</span>
            </div>
            <div className="text-[11px] text-[var(--dim)] mt-0.5">
              {liveEval.passedAttackRps} attack req/s leaking
            </div>
          </div>
        </div>

        {/* Live Diagnostic Banner or Mitigated Celebration Banner */}
        {mitigated ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={SPRING_BOUNCY}
            className="relative z-10 rounded-xl border border-[var(--green)]/45 bg-[var(--green-soft)] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--green-dark)]">
                <Sparkles className="w-4 h-4" />
                Traffic Spike Neutralized — Origin Protected!
              </div>
              <p className="text-xs text-[var(--dim)] leading-relaxed m-0">
                Your Nginx rate-limiting zone and WAF rule set blocked {liveEval.maliciousBlockedPct}%
                of malicious traffic while serving {liveEval.legitServedPct}% of genuine users at{' '}
                {liveEval.originCpuPct}% CPU.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <motion.button
                type="button"
                whileHover={{ y: -1.5 }}
                whileTap={{ scale: 0.97 }}
                transition={SPRING_SNAPPY}
                onClick={() => setWaveId(nextWave.id)}
                className="btn-primary text-xs px-4 py-2 whitespace-nowrap"
              >
                Next attack wave
                <ArrowRight className="w-3.5 h-3.5" />
              </motion.button>
              <button
                type="button"
                onClick={() => void handleCopyPrompt()}
                className="btn-flat text-xs px-3 py-2 whitespace-nowrap"
              >
                {copiedPrompt ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[var(--green)]" />
                    Copied AI prompt
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy AI prompt
                  </>
                )}
              </button>
            </div>
          </motion.div>
        ) : (
          <div className="relative z-10 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-3 text-xs text-[var(--ink)] flex items-start gap-2.5 leading-relaxed">
            <ShieldAlert className="w-4 h-4 text-[var(--pri)] shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold">Live telemetry hint: </strong>
              {liveEval.diagnostic}
            </div>
          </div>
        )}
      </motion.section>

      {/* Main Two-Zone Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT ZONE (6 cols): Live SVG Traffic Graph + Nginx/WAF Access Logs + Live nginx.conf */}
        <div className="lg:col-span-6 space-y-5">
          {/* Live SVG Traffic & CPU Chart */}
          <section className="surface-card rounded-2xl p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-[var(--pri)]" />
                <h2 className="text-sm font-bold text-[var(--ink)]">
                  Real-time defense telemetry
                </h2>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-[var(--muted)]">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-0.5 bg-[#10b981] inline-block" /> Blocked %
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-0.5 bg-[#0ea5e9] inline-block" /> Shoppers %
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-0.5 bg-[#dc2626] inline-block" /> Origin CPU %
                </span>
              </div>
            </div>

            <TelemetrySparkChart data={history} />
          </section>

          {/* Live Nginx / WAF Access Log */}
          <section className="surface-card rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--line)] bg-[var(--surface-2)] flex items-center justify-between text-xs">
              <span className="font-bold text-[var(--ink)] inline-flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-[var(--pri)]" />
                Live Nginx &amp; WAF edge log
              </span>
              <span className="font-code text-[var(--muted)]">
                {mitigated ? 'Attack mitigated' : running ? 'Live stream' : 'Paused'}
              </span>
            </div>
            <div className="divide-y divide-[var(--line-subtle)] font-code text-[11.5px]">
              {logs.map((line) => (
                <div
                  key={line.id}
                  className="px-4 py-2 flex items-center justify-between gap-3 bg-[var(--surface)]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[var(--muted)] tabular-nums shrink-0">{line.time}</span>
                    <span className="font-bold text-[var(--ink)] shrink-0">{line.method}</span>
                    <span className="text-[var(--dim)] truncate">{line.path}</span>
                  </div>
                  <span
                    className={`shrink-0 font-semibold tabular-nums ${
                      line.tone === 'blocked'
                        ? 'text-[var(--green-dark)]'
                        : line.tone === 'overload'
                          ? 'text-[var(--danger)]'
                          : 'text-sky-600 dark:text-sky-400'
                    }`}
                  >
                    {line.status} {line.rule}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Exportable Nginx & WAF Security Config Studio */}
          <section className="surface-card rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--line)] bg-[var(--surface-2)] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[var(--ink)] inline-flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-[var(--pri)]" />
                  Export security rules ({activeSnippet.filename})
                </span>
                <div className="flex items-center gap-1.5">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    transition={SPRING_SNAPPY}
                    onClick={() => void handleCopyConfig()}
                    className="btn-flat text-[11px] px-2.5 py-1 whitespace-nowrap"
                  >
                    {copiedConfig ? (
                      <>
                        <Check className="w-3 h-3 text-[var(--green)]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Copy snippet
                      </>
                    )}
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    transition={SPRING_SNAPPY}
                    onClick={handleDownloadConfig}
                    className="btn-primary text-[11px] px-2.5 py-1 whitespace-nowrap"
                  >
                    {downloadedConfig ? (
                      <>
                        <Check className="w-3 h-3" />
                        Downloaded
                      </>
                    ) : (
                      <>
                        <Download className="w-3 h-3" />
                        Download .conf
                      </>
                    )}
                  </motion.button>
                </div>
              </div>

              {/* Config Format Switcher */}
              <div
                role="tablist"
                aria-label="Configuration export format"
                className="inline-flex items-center p-0.5 rounded-lg bg-[var(--surface)] border border-[var(--line)] gap-0.5"
              >
                {(
                  [
                    { id: 'bundle', label: 'Combined Bundle' },
                    { id: 'nginx', label: 'nginx.conf' },
                    { id: 'waf', label: 'waf-rules.conf' },
                  ] as const
                ).map((fmt) => {
                  const active = exportFormat === fmt.id;
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setExportFormat(fmt.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[var(--surface-2)] text-[var(--ink)] shadow-xs'
                          : 'text-[var(--muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {fmt.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <pre className="p-4 text-xs font-code text-[var(--ink)] bg-[var(--code-bg)] overflow-x-auto m-0 leading-relaxed max-h-[300px]">
              <code>{activeSnippet.content}</code>
            </pre>
          </section>
        </div>

        {/* RIGHT ZONE (6 cols): Interactive Nginx Rate-Limiting & WAF Rule Configurator */}
        <div className="lg:col-span-6 space-y-5">
          {/* Nginx Rate-Limiting Panel */}
          <section className="surface-card rounded-2xl p-5 space-y-4">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <Gauge className="w-4 h-4 text-[var(--pri)]" />
                <h2 className="text-sm font-bold text-[var(--ink)]">
                  1. Configure Nginx rate-limiting directives
                </h2>
              </div>
              <p className="text-xs text-[var(--dim)]">
                Balance strictness against legitimate browser traffic — too loose lets floods
                through; too tight triggers 429 false positives.
              </p>
            </div>

            {/* Rate Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <label htmlFor="nginx-rate-slider" className="font-semibold text-[var(--ink)]">
                  Per-IP request rate (<code className="font-code">limit_req_zone</code>)
                </label>
                <span className="font-code font-bold text-[var(--pri-text)]">
                  {cfg.ratePerSec} r/s
                </span>
              </div>
              <input
                id="nginx-rate-slider"
                type="range"
                min={1}
                max={50}
                value={cfg.ratePerSec}
                onChange={(e) => setCfg((c) => ({ ...c, ratePerSec: Number(e.target.value) }))}
                className="w-full accent-[var(--pri)] cursor-pointer"
              />
              <div className="flex justify-between text-[10.5px] text-[var(--muted)] font-code">
                <span>1 r/s (Strict)</span>
                <span>10–15 r/s (Balanced)</span>
                <span>50 r/s (Loose)</span>
              </div>
            </div>

            {/* Burst Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <label htmlFor="nginx-burst-slider" className="font-semibold text-[var(--ink)]">
                  Token burst allowance (<code className="font-code">burst</code>)
                </label>
                <span className="font-code font-bold text-[var(--pri-text)]">
                  {cfg.burst} reqs
                </span>
              </div>
              <input
                id="nginx-burst-slider"
                type="range"
                min={0}
                max={40}
                value={cfg.burst}
                onChange={(e) => setCfg((c) => ({ ...c, burst: Number(e.target.value) }))}
                className="w-full accent-[var(--pri)] cursor-pointer"
              />
              <div className="flex justify-between text-[10.5px] text-[var(--muted)] font-code">
                <span>0 (No burst)</span>
                <span>10–20 (Page load burst)</span>
                <span>40 (High burst)</span>
              </div>
            </div>

            {/* Nginx Switches */}
            <div className="space-y-2 pt-1">
              <RuleToggleRow
                label="Enable nodelay on burst queue"
                detail="Serves allowed burst requests immediately and returns 429 fast for excess traffic."
                checked={cfg.nodelay}
                onChange={() => setCfg((c) => ({ ...c, nodelay: !c.nodelay }))}
              />
              <RuleToggleRow
                label="Enforce per-IP connection cap (limit_conn 20)"
                detail="Stops slowloris and parallel socket exhaustion from single bot IPs."
                checked={cfg.limitConn}
                onChange={() => setCfg((c) => ({ ...c, limitConn: !c.limitConn }))}
              />
              <RuleToggleRow
                label="Trust edge proxy only (set_real_ip_from + real_ip_header)"
                detail="Ignores client-forged X-Forwarded-For headers so attackers cannot rotate fake IPs."
                checked={cfg.trustEdgeRealIp}
                onChange={() => setCfg((c) => ({ ...c, trustEdgeRealIp: !c.trustEdgeRealIp }))}
              />
            </div>
          </section>

          {/* WAF Rule Set Panel */}
          <section className="surface-card rounded-2xl p-5 space-y-3.5">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[var(--green-dark)]" />
                <h2 className="text-sm font-bold text-[var(--ink)]">
                  2. Configure Web Application Firewall (WAF) rules
                </h2>
              </div>
              <p className="text-xs text-[var(--dim)]">
                Inspect Layer-7 payloads and automated signatures before requests ever touch your
                backend code.
              </p>
            </div>

            <div className="space-y-2">
              <RuleToggleRow
                label="SQL Injection & UNION Filter (OWASP CRS)"
                detail="Blocks SQL syntax (' OR 1=1, UNION SELECT, DROP TABLE) in query strings and JSON."
                checked={cfg.wafSqli}
                onChange={() => setCfg((c) => ({ ...c, wafSqli: !c.wafSqli }))}
              />
              <RuleToggleRow
                label="Path Traversal & Secret File Blocker"
                detail="Drops ../ traversal probes and requests targeting /.env or /.git/config."
                checked={cfg.wafTraversal}
                onChange={() => setCfg((c) => ({ ...c, wafTraversal: !c.wafTraversal }))}
              />
              <RuleToggleRow
                label="XSS Payload Inspection Rule"
                detail="Rejects <script>, onerror=, and javascript: payloads at the edge."
                checked={cfg.wafXss}
                onChange={() => setCfg((c) => ({ ...c, wafXss: !c.wafXss }))}
              />
              <RuleToggleRow
                label="Bot Signature & Empty User-Agent Challenge"
                detail="Challenges HeadlessChrome, curl/python scrapers, and missing User-Agent headers."
                checked={cfg.wafBotUa}
                onChange={() => setCfg((c) => ({ ...c, wafBotUa: !c.wafBotUa }))}
              />
              <RuleToggleRow
                label="IP Reputation & Botnet ASN Blocklist"
                detail="Drops volumetric flood bursts originating from known compromised botnet networks."
                checked={cfg.wafIpReputation}
                onChange={() => setCfg((c) => ({ ...c, wafIpReputation: !c.wafIpReputation }))}
              />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

/* ==================== SUB-COMPONENTS ==================== */

function RuleToggleRow({
  label,
  detail,
  checked,
  onChange,
}: {
  label: string;
  detail: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className={`w-full rounded-xl border p-3 text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
        checked
          ? 'bg-[var(--green-soft)]/70 border-[var(--green)]/45'
          : 'bg-[var(--surface-2)] border-[var(--line)] hover:border-[var(--sky)]'
      }`}
    >
      <div className="space-y-0.5 min-w-0">
        <div className="text-xs font-semibold text-[var(--ink)]">{label}</div>
        <div className="text-[11px] text-[var(--dim)] leading-relaxed">{detail}</div>
      </div>
      <span
        className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
          checked ? 'bg-[var(--green)] justify-end' : 'bg-[var(--line-strong)] justify-start'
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

function TelemetrySparkChart({ data }: { data: TickSnapshot[] }) {
  const width = 460;
  const height = 148;
  const padX = 28;
  const padY = 14;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const toPoints = (getter: (d: TickSnapshot) => number) => {
    if (data.length === 0) return '';
    return data
      .map((d, idx) => {
        const x = padX + (data.length === 1 ? innerW : (idx / (data.length - 1)) * innerW);
        const y = padY + innerH - (Math.min(100, Math.max(0, getter(d))) / 100) * innerH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  return (
    <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--line-subtle)] p-2.5 overflow-hidden">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[150px] block"
        role="img"
        aria-label="Live chart of malicious blocked percentage, shoppers served percentage, and origin CPU load"
      >
        {[0, 50, 100].map((val) => {
          const y = padY + innerH - (val / 100) * innerH;
          return (
            <g key={val}>
              <line
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="var(--line)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <text
                x={4}
                y={y + 3}
                fill="var(--muted)"
                fontSize="9"
                fontFamily="monospace"
              >
                {val}%
              </text>
            </g>
          );
        })}

        {/* Origin CPU line (rose) */}
        <polyline
          fill="none"
          stroke="#dc2626"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={toPoints((d) => d.originCpuPct)}
        />
        {/* Shoppers Served line (sky) */}
        <polyline
          fill="none"
          stroke="#0ea5e9"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={toPoints((d) => d.legitServedPct)}
        />
        {/* Malicious Blocked line (emerald) */}
        <polyline
          fill="none"
          stroke="#10b981"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={toPoints((d) => d.maliciousBlockedPct)}
        />
      </svg>
    </div>
  );
}

const DDOS_SHARDS = Array.from({ length: 28 }, (_, i) => {
  const angle = (i / 28) * Math.PI * 2;
  const dist = 80 + (i % 4) * 34;
  const colors = ['#10b981', '#e54d2e', '#38bdf8', '#f59e0b'];
  return {
    id: i,
    tx: Math.cos(angle) * dist,
    ty: Math.sin(angle) * dist - 20,
    rot: (i % 2 === 0 ? 1 : -1) * 160,
    color: colors[i % colors.length],
    delay: (i % 4) * 0.025,
  };
});

function DdosCelebrationBurst({ burstKey }: { burstKey: number }) {
  return (
    <div
      key={burstKey}
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-12 z-20 -translate-x-1/2"
    >
      {DDOS_SHARDS.map((p) => (
        <motion.span
          key={p.id}
          initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
          animate={{
            x: p.tx,
            y: [0, p.ty, p.ty + 36],
            scale: [0, 1.25, 0.25],
            opacity: [1, 1, 0],
            rotate: p.rot,
          }}
          transition={{ duration: 1.05, delay: p.delay, ease: [0.16, 1, 0.3, 1] }}
          style={{ backgroundColor: p.color }}
          className="absolute w-2 h-2 rounded-sm"
        />
      ))}
    </div>
  );
}
