import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, RotateCcw, ShieldAlert, ShieldCheck, Zap } from 'lucide-react';

export type GatewayProxyAlgorithm = 'fixed' | 'sliding' | 'bucket';
type TimeWindow = '15m' | '1h' | '24h';

interface RawTrafficPoint {
  time: string;
  baselineRps: number;
  spikeRps: number;
  authProbeRps: number;
  isBoundarySpike?: boolean;
  eventLabel?: string;
}

interface ComputedTrafficPoint {
  time: string;
  incomingRps: number;
  allowedRps: number;
  blockedRateLimit: number;
  blockedZeroTrust: number;
  totalBlocked: number;
  mitigationPct: number;
  boundaryLeak: number;
  eventLabel?: string;
}

const THRESHOLD_RPS = 180;

const WINDOW_DATASETS: Record<TimeWindow, RawTrafficPoint[]> = {
  '15m': [
    { time: '14:00', baselineRps: 92, spikeRps: 8, authProbeRps: 6 },
    { time: '14:01', baselineRps: 98, spikeRps: 14, authProbeRps: 9 },
    { time: '14:02', baselineRps: 105, spikeRps: 22, authProbeRps: 12 },
    { time: '14:03', baselineRps: 112, spikeRps: 165, authProbeRps: 44, isBoundarySpike: true, eventLabel: 'Credential burst' },
    { time: '14:04', baselineRps: 118, spikeRps: 290, authProbeRps: 78, isBoundarySpike: true, eventLabel: 'Peak bot wave' },
    { time: '14:05', baselineRps: 110, spikeRps: 195, authProbeRps: 52, eventLabel: 'Mitigation steady' },
    { time: '14:06', baselineRps: 102, spikeRps: 70, authProbeRps: 20 },
    { time: '14:07', baselineRps: 96, spikeRps: 24, authProbeRps: 11 },
    { time: '14:08', baselineRps: 104, spikeRps: 38, authProbeRps: 15 },
    { time: '14:09', baselineRps: 115, spikeRps: 240, authProbeRps: 68, isBoundarySpike: true, eventLabel: 'Scraper spike' },
    { time: '14:10', baselineRps: 108, spikeRps: 145, authProbeRps: 36 },
    { time: '14:11', baselineRps: 99, spikeRps: 32, authProbeRps: 12 },
    { time: '14:12', baselineRps: 94, spikeRps: 16, authProbeRps: 8 },
    { time: '14:13', baselineRps: 97, spikeRps: 20, authProbeRps: 9 },
    { time: '14:14', baselineRps: 101, spikeRps: 12, authProbeRps: 7 },
  ],
  '1h': [
    { time: '13:20', baselineRps: 88, spikeRps: 12, authProbeRps: 7 },
    { time: '13:25', baselineRps: 95, spikeRps: 28, authProbeRps: 14 },
    { time: '13:30', baselineRps: 104, spikeRps: 215, authProbeRps: 62, isBoundarySpike: true, eventLabel: 'JWT brute force' },
    { time: '13:35', baselineRps: 109, spikeRps: 95, authProbeRps: 34 },
    { time: '13:40', baselineRps: 98, spikeRps: 24, authProbeRps: 11 },
    { time: '13:45', baselineRps: 114, spikeRps: 320, authProbeRps: 92, isBoundarySpike: true, eventLabel: 'Edge boundary flood' },
    { time: '13:50', baselineRps: 118, spikeRps: 260, authProbeRps: 70, eventLabel: 'Auto-throttle active' },
    { time: '13:55', baselineRps: 105, spikeRps: 82, authProbeRps: 26 },
    { time: '14:00', baselineRps: 96, spikeRps: 26, authProbeRps: 12 },
    { time: '14:05', baselineRps: 112, spikeRps: 280, authProbeRps: 74, isBoundarySpike: true, eventLabel: 'Token replay surge' },
    { time: '14:10', baselineRps: 104, spikeRps: 110, authProbeRps: 29 },
    { time: '14:15', baselineRps: 98, spikeRps: 18, authProbeRps: 9 },
  ],
  '24h': [
    { time: '00:00', baselineRps: 64, spikeRps: 14, authProbeRps: 9 },
    { time: '02:00', baselineRps: 58, spikeRps: 110, authProbeRps: 38, eventLabel: 'Night crawler sweep' },
    { time: '04:00', baselineRps: 54, spikeRps: 24, authProbeRps: 11 },
    { time: '06:00', baselineRps: 76, spikeRps: 30, authProbeRps: 15 },
    { time: '08:00', baselineRps: 118, spikeRps: 68, authProbeRps: 24 },
    { time: '10:00', baselineRps: 136, spikeRps: 265, authProbeRps: 84, isBoundarySpike: true, eventLabel: 'Launch traffic + bots' },
    { time: '12:00', baselineRps: 142, spikeRps: 155, authProbeRps: 46 },
    { time: '14:00', baselineRps: 134, spikeRps: 340, authProbeRps: 98, isBoundarySpike: true, eventLabel: 'DDoS spike mitigated' },
    { time: '16:00', baselineRps: 128, spikeRps: 120, authProbeRps: 35 },
    { time: '18:00', baselineRps: 116, spikeRps: 190, authProbeRps: 56, isBoundarySpike: true, eventLabel: 'API scraper wave' },
    { time: '20:00', baselineRps: 94, spikeRps: 45, authProbeRps: 18 },
    { time: '22:00', baselineRps: 78, spikeRps: 22, authProbeRps: 10 },
  ],
};

function computeTelemetrySeries(
  points: RawTrafficPoint[],
  algorithm: GatewayProxyAlgorithm
): ComputedTrafficPoint[] {
  return points.map((pt) => {
    const incomingRps = pt.baselineRps + pt.spikeRps + pt.authProbeRps;
    // Zero Trust JWT & OAuth2 scope guard rejects forged/unauthorized probes immediately
    const blockedZeroTrust = pt.authProbeRps;
    const postAuthLoad = pt.baselineRps + pt.spikeRps;

    let allowedRps = postAuthLoad;
    let blockedRateLimit = 0;
    let boundaryLeak = 0;

    if (algorithm === 'fixed') {
      // Fixed window leaks up to ~48% of boundary spikes across minute resets
      const effectiveCap = pt.isBoundarySpike ? THRESHOLD_RPS + 105 : THRESHOLD_RPS;
      if (postAuthLoad > effectiveCap) {
        allowedRps = effectiveCap;
        blockedRateLimit = postAuthLoad - effectiveCap;
      }
      if (allowedRps > THRESHOLD_RPS) {
        boundaryLeak = allowedRps - THRESHOLD_RPS;
      }
    } else if (algorithm === 'sliding') {
      // Rolling sliding window enforces the exact threshold with zero boundary leakage
      if (postAuthLoad > THRESHOLD_RPS) {
        allowedRps = THRESHOLD_RPS;
        blockedRateLimit = postAuthLoad - THRESHOLD_RPS;
      }
    } else {
      // Token Bucket absorbs slight healthy bursts (+12 RPS) while smoothly clipping floods
      const bucketCap = pt.spikeRps > 120 ? THRESHOLD_RPS : THRESHOLD_RPS + 10;
      if (postAuthLoad > bucketCap) {
        allowedRps = bucketCap;
        blockedRateLimit = postAuthLoad - bucketCap;
      }
    }

    const totalBlocked = blockedRateLimit + blockedZeroTrust;
    const abusiveVolume = pt.spikeRps + pt.authProbeRps;
    const mitigationPct =
      abusiveVolume > 0
        ? Math.min(100, Math.round((totalBlocked / Math.max(abusiveVolume, 1)) * 100))
        : 100;

    return {
      time: pt.time,
      incomingRps,
      allowedRps,
      blockedRateLimit,
      blockedZeroTrust,
      totalBlocked,
      mitigationPct,
      boundaryLeak,
      eventLabel: pt.eventLabel,
    };
  });
}

const ALGO_LABEL: Record<GatewayProxyAlgorithm, string> = {
  fixed: 'Fixed Window Counter',
  sliding: 'Sliding Window Counter',
  bucket: 'Token Bucket Proxy',
};

interface TooltipPayloadEntry {
  payload?: ComputedTrafficPoint;
}

function CustomTrafficTooltip({
  active,
  payload,
  algorithm,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  algorithm: GatewayProxyAlgorithm;
}) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) return null;
  const pt = payload[0].payload;

  return (
    <div className="rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] p-3 shadow-lg text-xs space-y-2 min-w-[215px]">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--line-subtle)] pb-1.5 tabular-nums">
        <span className="font-code font-bold text-[var(--ink)]">{pt.time}</span>
        <span className="text-[11px] text-[var(--muted)]">{pt.eventLabel || ALGO_LABEL[algorithm]}</span>
      </div>

      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[var(--dim)]">Total incoming</span>
          <span className="font-code font-semibold text-[var(--ink)]">{pt.incomingRps} req/s</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-emerald-600 dark:text-emerald-400 font-medium">Allowed (200 OK)</span>
          <span className="font-code font-semibold text-emerald-600 dark:text-emerald-400">
            {pt.allowedRps} req/s
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[var(--pri-text)] font-medium">Rate limited (429)</span>
          <span className="font-code font-semibold text-[var(--pri-text)]">
            {pt.blockedRateLimit} req/s
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-sky-600 dark:text-sky-400 font-medium">Zero Trust (401/403)</span>
          <span className="font-code font-semibold text-sky-600 dark:text-sky-400">
            {pt.blockedZeroTrust} req/s
          </span>
        </div>
      </div>

      {pt.boundaryLeak > 0 && (
        <div className="pt-1.5 border-t border-[var(--line-subtle)] text-[11px] font-semibold text-amber-600 dark:text-amber-400">
          Boundary leak: +{pt.boundaryLeak} req/s slipped past {THRESHOLD_RPS} cap
        </div>
      )}
    </div>
  );
}

interface GatewayTrafficChartProps {
  algorithm: GatewayProxyAlgorithm;
  onSelectAlgorithm: (algo: GatewayProxyAlgorithm) => void;
}

export function GatewayTrafficChart({ algorithm, onSelectAlgorithm }: GatewayTrafficChartProps) {
  const [timeWindow, setTimeWindow] = useState<TimeWindow>('15m');
  const [injectedSpikes, setInjectedSpikes] = useState<RawTrafficPoint[]>([]);
  const [showAllowed, setShowAllowed] = useState(true);
  const [showRateLimited, setShowRateLimited] = useState(true);
  const [showZeroTrust, setShowZeroTrust] = useState(true);

  const rawPoints = useMemo(() => {
    const base = WINDOW_DATASETS[timeWindow];
    return [...base, ...injectedSpikes];
  }, [timeWindow, injectedSpikes]);

  const series = useMemo(
    () => computeTelemetrySeries(rawPoints, algorithm),
    [rawPoints, algorithm]
  );

  const summary = useMemo(() => {
    const peakIncoming = series.reduce((m, p) => Math.max(m, p.incomingRps), 0);
    const totalRateLimited = series.reduce((acc, p) => acc + p.blockedRateLimit, 0);
    const totalZeroTrust = series.reduce((acc, p) => acc + p.blockedZeroTrust, 0);
    const totalBlocked = totalRateLimited + totalZeroTrust;
    const totalLeaked = series.reduce((acc, p) => acc + p.boundaryLeak, 0);
    const totalExcess = rawPoints.reduce(
      (acc, p) => acc + Math.max(0, p.baselineRps + p.spikeRps - THRESHOLD_RPS) + p.authProbeRps,
      0
    );
    const mitigationRate =
      totalExcess > 0 ? Math.min(100, Math.round((totalBlocked / totalExcess) * 100)) : 100;

    return {
      peakIncoming,
      totalRateLimited,
      totalZeroTrust,
      totalBlocked,
      totalLeaked,
      mitigationRate,
    };
  }, [series, rawPoints]);

  const handleInjectSpike = () => {
    const nextIdx = injectedSpikes.length + 1;
    const minute = 14 + nextIdx;
    const label = `14:${String(minute % 60).padStart(2, '0')}`;
    const spikeMagnitude = 230 + ((nextIdx * 47) % 130);
    const authProbes = 55 + ((nextIdx * 19) % 45);
    setInjectedSpikes((prev) =>
      [
        ...prev,
        {
          time: label,
          baselineRps: 108,
          spikeRps: spikeMagnitude,
          authProbeRps: authProbes,
          isBoundarySpike: true,
          eventLabel: `Live spike #${nextIdx}`,
        },
      ].slice(-5)
    );
  };

  return (
    <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 lg:p-6 space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)] tabular-nums">
            <span className="inline-flex items-center gap-1.5 font-semibold text-sky-600 dark:text-sky-400">
              <Activity className="w-3.5 h-3.5" />
              Historical Gateway Telemetry
            </span>
            <span aria-hidden="true">·</span>
            <span>Active policy: {ALGO_LABEL[algorithm]}</span>
            <span aria-hidden="true">·</span>
            <span>Threshold: {THRESHOLD_RPS} req/s</span>
          </div>
          <h3 className="text-base font-bold text-[var(--ink)] tracking-tight">
            Traffic Spike Mitigation &amp; Blocked Requests Over Time
          </h3>
          <p className="text-xs text-[var(--dim)] max-w-2xl leading-relaxed">
            Hover any time bucket to inspect incoming bursts, HTTP 429 throttles, and Zero Trust
            401/403 rejections. Switch algorithms or inject a live spike to compare boundary defense.
          </p>
        </div>

        {/* Interactive Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Select telemetry time range"
            className="inline-flex items-center p-0.5 rounded-lg bg-[var(--surface-2)] border border-[var(--line)]"
          >
            {(['15m', '1h', '24h'] as const).map((win) => (
              <button
                key={win}
                type="button"
                onClick={() => {
                  setTimeWindow(win);
                  setInjectedSpikes([]);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-code font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  timeWindow === win
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                {win}
              </button>
            ))}
          </div>

          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96 }}
            onClick={handleInjectSpike}
            className="btn-primary text-xs px-3 py-1.5 whitespace-nowrap shrink-0"
          >
            <Zap className="w-3.5 h-3.5" />
            Simulate spike
          </motion.button>

          {injectedSpikes.length > 0 && (
            <button
              type="button"
              onClick={() => setInjectedSpikes([])}
              className="btn-flat text-xs px-2.5 py-1.5 whitespace-nowrap shrink-0"
              title="Reset injected spikes"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Flat Structured Metric Strip (Zero nested card clutter, strict tabular-nums) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--line-subtle)] border-y border-[var(--line-subtle)] py-3 tabular-nums">
        <div className="px-3 py-1.5 first:pl-0">
          <div className="text-[11px] font-medium text-[var(--muted)]">Peak incoming load</div>
          <div className="text-lg font-code font-bold text-[var(--ink)] mt-0.5">
            {summary.peakIncoming} <span className="text-xs font-normal text-[var(--muted)]">req/s</span>
          </div>
        </div>

        <div className="px-3 py-1.5">
          <div className="text-[11px] font-medium text-[var(--muted)]">Blocked rate limits (429)</div>
          <div className="text-lg font-code font-bold text-[var(--pri-text)] mt-0.5">
            {summary.totalRateLimited.toLocaleString()}
          </div>
        </div>

        <div className="px-3 py-1.5">
          <div className="text-[11px] font-medium text-[var(--muted)]">Zero Trust blocked (401/403)</div>
          <div className="text-lg font-code font-bold text-sky-600 dark:text-sky-400 mt-0.5">
            {summary.totalZeroTrust.toLocaleString()}
          </div>
        </div>

        <div className="px-3 py-1.5">
          <div className="text-[11px] font-medium text-[var(--muted)]">Spike mitigation rate</div>
          <div
            className={`text-lg font-code font-bold mt-0.5 ${
              summary.totalLeaked > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-[var(--green-dark)]'
            }`}
          >
            {summary.mitigationRate}%
            {summary.totalLeaked > 0 && (
              <span className="text-[11px] font-sans font-semibold ml-1.5">
                ({summary.totalLeaked} leaked)
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Series Filter Controls + Algorithm Quick-Compare */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={showAllowed}
            onClick={() => setShowAllowed((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
              showAllowed
                ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                : 'bg-[var(--surface-2)] border-[var(--line)] text-[var(--muted)] line-through'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 shrink-0" aria-hidden="true" />
            Allowed (200 OK)
          </button>

          <button
            type="button"
            aria-pressed={showRateLimited}
            onClick={() => setShowRateLimited((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
              showRateLimited
                ? 'bg-[var(--pri-soft)] border-[var(--pri)]/35 text-[var(--pri-text)]'
                : 'bg-[var(--surface-2)] border-[var(--line)] text-[var(--muted)] line-through'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-xs bg-[#e54d2e] shrink-0" aria-hidden="true" />
            Blocked 429
          </button>

          <button
            type="button"
            aria-pressed={showZeroTrust}
            onClick={() => setShowZeroTrust((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
              showZeroTrust
                ? 'bg-sky-500/12 border-sky-500/35 text-sky-700 dark:text-sky-300'
                : 'bg-[var(--surface-2)] border-[var(--line)] text-[var(--muted)] line-through'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-xs bg-sky-500 shrink-0" aria-hidden="true" />
            Zero Trust 401/403
          </button>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-[var(--muted)]">
          <span>Compare:</span>
          {(['fixed', 'sliding', 'bucket'] as const).map((algo) => (
            <button
              key={algo}
              type="button"
              onClick={() => onSelectAlgorithm(algo)}
              className={`px-2 py-0.5 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                algorithm === algo
                  ? 'bg-[var(--surface-2)] text-[var(--ink)] border border-[var(--line-strong)]'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              {algo === 'fixed' ? 'Fixed' : algo === 'sliding' ? 'Sliding' : 'Token Bucket'}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Recharts ComposedChart */}
      <div className="w-full h-[290px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={series} margin={{ top: 14, right: 14, left: -12, bottom: 2 }}>
            <defs>
              <linearGradient id="ztAllowedGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.34} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0.03} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line-subtle)" vertical={false} />
            <XAxis
              dataKey="time"
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              axisLine={{ stroke: 'var(--line)' }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              unit=" r/s"
            />
            <Tooltip
              content={<CustomTrafficTooltip algorithm={algorithm} />}
              cursor={{ fill: 'var(--surface-hover)', opacity: 0.45 }}
            />
            <ReferenceLine
              y={THRESHOLD_RPS}
              stroke="#f59e0b"
              strokeDasharray="5 4"
              strokeWidth={1.5}
              label={{
                value: `Cap ${THRESHOLD_RPS} req/s`,
                position: 'insideTopRight',
                fill: '#d97706',
                fontSize: 11,
                fontWeight: 600,
              }}
            />
            {showAllowed && (
              <Area
                type="monotone"
                dataKey="allowedRps"
                name="Allowed (200 OK)"
                stroke="#10b981"
                strokeWidth={2.2}
                fill="url(#ztAllowedGrad)"
                animationDuration={450}
              />
            )}
            {showRateLimited && (
              <Bar
                dataKey="blockedRateLimit"
                stackId="blocked"
                name="Blocked 429"
                fill="#e54d2e"
                radius={showZeroTrust ? [0, 0, 0, 0] : [4, 4, 0, 0]}
                maxBarSize={24}
                animationDuration={450}
              />
            )}
            {showZeroTrust && (
              <Bar
                dataKey="blockedZeroTrust"
                stackId="blocked"
                name="Zero Trust 401/403"
                fill="#0284c7"
                radius={[4, 4, 0, 0]}
                maxBarSize={24}
                animationDuration={450}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Diagnostic Takeaway Banner */}
      <div
        className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2.5 leading-relaxed ${
          summary.totalLeaked > 0
            ? 'bg-amber-500/10 border-amber-500/40 text-[var(--ink)]'
            : 'bg-[var(--green-soft)]/70 border-[var(--green)]/35 text-[var(--ink)]'
        }`}
      >
        {summary.totalLeaked > 0 ? (
          <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        ) : (
          <ShieldCheck className="w-4 h-4 text-[var(--green-dark)] shrink-0 mt-0.5" />
        )}
        <div>
          {summary.totalLeaked > 0 ? (
            <>
              <strong>Boundary spike breach detected:</strong> Fixed Window allowed{' '}
              <span className="font-code font-semibold">{summary.totalLeaked} extra req/s</span> above
              the {THRESHOLD_RPS} req/s upstream cap during clock resets. Switch to{' '}
              <strong>Sliding Window</strong> or <strong>Token Bucket</strong> above to watch the
              excess burst convert cleanly into blocked 429 bars.
            </>
          ) : (
            <>
              <strong>Upstream protected ({summary.mitigationRate}% spike mitigation):</strong>{' '}
              {ALGO_LABEL[algorithm]} kept allowed traffic safely bounded while blocking{' '}
              <span className="font-code font-semibold">{summary.totalBlocked.toLocaleString()}</span>{' '}
              abusive and unauthenticated requests before they reached your database.
            </>
          )}
        </div>
      </div>
    </div>
  );
}
