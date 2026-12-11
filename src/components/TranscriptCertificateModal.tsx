import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  FileText,
  Image as ImageIcon,
  ShieldCheck,
  X,
} from 'lucide-react';
import { COURSE_MAP, COURSES, PATHS } from '../data/curriculumMeta';
import { ALL_LESSONS, LESSON_MAP, LESSONS_BY_COURSE } from '../data/lessons';
import { evaluateAllMilestones, loadApiPlaygroundStats } from '../data/milestones';
import { SECURITY_CHALLENGES } from '../data/securityQuizData';
import { useProgress } from '../context/ProgressContext';
import {
  getHabitStreakSummary,
  loadDailyHabitState,
  savePreferredLearnerName,
} from '../lib/habitTracker';
import { downloadTranscriptCertificatePdf } from '../lib/pdfExport';
import { loadSecurityAuditStats } from './SecurityAuditModule';

type ExportViewTab = 'certificate' | 'transcript';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function makeVerificationCode(name: string, scopeId: string, doneCount: number): string {
  const seed = `${name.trim().toLowerCase()}|${scopeId}|${doneCount}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
  const year = new Date().getFullYear();
  return `LTC-${year}-${hex.slice(0, 6)}`;
}

function triggerBlobDownload(filename: string, content: string | Blob, mimeType?: string): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface CertificateSvgPayload {
  recipientName: string;
  title: string;
  statusLabel: string;
  completedLessons: number;
  totalLessons: number;
  badgesUnlocked: number;
  totalBadges: number;
  streakDays: number;
  securityMitigated: number;
  issueDate: string;
  verificationId: string;
  highlights: string[];
}

function buildCertificateSvg(data: CertificateSvgPayload): string {
  const pct = data.totalLessons > 0 ? Math.round((data.completedLessons / data.totalLessons) * 100) : 0;
  const safeName = escapeXml(data.recipientName || 'Learner');
  const safeTitle = escapeXml(data.title);
  const safeStatus = escapeXml(data.statusLabel);
  const safeDate = escapeXml(data.issueDate);
  const safeCode = escapeXml(data.verificationId);
  const highlightsText = escapeXml(data.highlights.slice(0, 4).join('  ·  '));

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="850" viewBox="0 0 1200 850" role="img" aria-label="Learn to Code Certificate of Completion">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="55%" stop-color="#132238"/>
      <stop offset="100%" stop-color="#0f1f2e"/>
    </linearGradient>
    <linearGradient id="accentBar" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#e54d2e"/>
      <stop offset="50%" stop-color="#10b981"/>
      <stop offset="100%" stop-color="#38bdf8"/>
    </linearGradient>
  </defs>

  <rect width="1200" height="850" fill="url(#bgGrad)"/>
  <rect x="34" y="34" width="1132" height="782" rx="20" fill="#ffffff" fill-opacity="0.03" stroke="#334155" stroke-width="2"/>
  <rect x="48" y="48" width="1104" height="754" rx="14" fill="none" stroke="#1e293b" stroke-width="1.5"/>
  <rect x="48" y="48" width="1104" height="8" rx="4" fill="url(#accentBar)"/>

  <!-- Brand Lockup -->
  <rect x="92" y="96" width="44" height="44" rx="10" fill="#0b1220" stroke="#334155" stroke-width="1.5"/>
  <text x="114" y="124" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16" font-weight="700" fill="#e54d2e">&lt;/&gt;</text>
  <text x="152" y="116" font-family="system-ui, -apple-system, BlinkMacSystemFont, sans-serif" font-size="20" font-weight="700" fill="#f8fafc">Learn to Code</text>
  <text x="152" y="136" font-family="system-ui, -apple-system, BlinkMacSystemFont, sans-serif" font-size="12" fill="#94a3b8">Interactive Software Engineering &amp; AI Supervision Curriculum</text>

  <!-- Verification Stamp -->
  <text x="1108" y="114" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="13" font-weight="600" fill="#34d399">${safeStatus}</text>
  <text x="1108" y="135" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" fill="#94a3b8">ID: ${safeCode}</text>

  <line x1="92" y1="168" x2="1108" y2="168" stroke="#1e293b" stroke-width="1.5"/>

  <!-- Certificate Heading -->
  <text x="92" y="232" font-family="system-ui, -apple-system, BlinkMacSystemFont, sans-serif" font-size="15" font-weight="600" letter-spacing="2" fill="#38bdf8">MILESTONE CERTIFICATE SUMMARY</text>
  <text x="92" y="294" font-family="Georgia, 'Times New Roman', serif" font-size="48" font-weight="700" fill="#ffffff">${safeName}</text>
  <text x="92" y="344" font-family="system-ui, -apple-system, BlinkMacSystemFont, sans-serif" font-size="18" fill="#cbd5e1">has successfully completed interactive hands-on engineering training in</text>
  <text x="92" y="396" font-family="system-ui, -apple-system, BlinkMacSystemFont, sans-serif" font-size="32" font-weight="700" fill="#34d399">${safeTitle}</text>

  <!-- Highlights line -->
  <text x="92" y="440" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="13" fill="#94a3b8">${highlightsText}</text>

  <!-- 4 Verified Metrics Grid -->
  <rect x="92" y="486" width="236" height="120" rx="12" fill="#0f172a" stroke="#334155" stroke-width="1.5"/>
  <text x="116" y="520" font-family="system-ui, sans-serif" font-size="12" fill="#94a3b8">Path Completion</text>
  <text x="116" y="564" font-family="ui-monospace, monospace" font-size="30" font-weight="700" fill="#34d399">${pct}%</text>
  <text x="116" y="588" font-family="ui-monospace, monospace" font-size="12" fill="#cbd5e1">${data.completedLessons} / ${data.totalLessons} lessons</text>

  <rect x="350" y="486" width="236" height="120" rx="12" fill="#0f172a" stroke="#334155" stroke-width="1.5"/>
  <text x="374" y="520" font-family="system-ui, sans-serif" font-size="12" fill="#94a3b8">Milestone Badges</text>
  <text x="374" y="564" font-family="ui-monospace, monospace" font-size="30" font-weight="700" fill="#38bdf8">${data.badgesUnlocked}/${data.totalBadges}</text>
  <text x="374" y="588" font-family="ui-monospace, monospace" font-size="12" fill="#cbd5e1">Verified achievements</text>

  <rect x="608" y="486" width="236" height="120" rx="12" fill="#0f172a" stroke="#334155" stroke-width="1.5"/>
  <text x="632" y="520" font-family="system-ui, sans-serif" font-size="12" fill="#94a3b8">Security Mitigations</text>
  <text x="632" y="564" font-family="ui-monospace, monospace" font-size="30" font-weight="700" fill="#f59e0b">${data.securityMitigated}</text>
  <text x="632" y="588" font-family="ui-monospace, monospace" font-size="12" fill="#cbd5e1">Threats &amp; labs cleared</text>

  <rect x="866" y="486" width="242" height="120" rx="12" fill="#0f172a" stroke="#334155" stroke-width="1.5"/>
  <text x="890" y="520" font-family="system-ui, sans-serif" font-size="12" fill="#94a3b8">Daily Habit Streak</text>
  <text x="890" y="564" font-family="ui-monospace, monospace" font-size="30" font-weight="700" fill="#fb7185">${data.streakDays}d</text>
  <text x="890" y="588" font-family="ui-monospace, monospace" font-size="12" fill="#cbd5e1">Best coding streak</text>

  <!-- Footer Signature Line -->
  <line x1="92" y1="672" x2="1108" y2="672" stroke="#1e293b" stroke-width="1.5"/>
  <text x="92" y="714" font-family="system-ui, sans-serif" font-size="13" fill="#94a3b8">Issued on</text>
  <text x="92" y="742" font-family="ui-monospace, monospace" font-size="16" font-weight="600" fill="#f8fafc">${safeDate}</text>

  <text x="1108" y="714" text-anchor="end" font-family="system-ui, sans-serif" font-size="13" fill="#94a3b8">Transcript Verification Code</text>
  <text x="1108" y="742" text-anchor="end" font-family="ui-monospace, monospace" font-size="16" font-weight="600" fill="#34d399">${safeCode}</text>
</svg>`;
}

interface TranscriptCertificateModalProps {
  open: boolean;
  initialPathId?: string | null;
  onClose: () => void;
}

export function TranscriptCertificateModal({
  open,
  initialPathId,
  onClose,
}: TranscriptCertificateModalProps) {
  const { progress, user } = useProgress();
  const [viewTab, setViewTab] = useState<ExportViewTab>('certificate');
  const [selectedScopeId, setSelectedScopeId] = useState<string>('overall');
  const [learnerName, setLearnerName] = useState<string>(() => {
    const saved = loadDailyHabitState().learnerName;
    return saved || user?.displayName || 'Learner';
  });
  const [copiedTranscript, setCopiedTranscript] = useState(false);
  const [exportStatus, setExportStatus] = useState('');

  const doneSet = useMemo(() => new Set(progress.done), [progress.done]);
  const evaluated = useMemo(() => evaluateAllMilestones(progress), [progress]);
  const secStats = useMemo(() => loadSecurityAuditStats(), [open]);
  const apiStats = useMemo(() => loadApiPlaygroundStats(), [open]);
  const habitSummary = useMemo(
    () => getHabitStreakSummary(loadDailyHabitState(), progress.streak),
    [progress.streak, open]
  );

  // Sync preferred name when user signs in
  useEffect(() => {
    if (user?.displayName && !loadDailyHabitState().learnerName) {
      setLearnerName(user.displayName);
    }
  }, [user?.displayName]);

  // Select requested path or first completed path when modal opens
  useEffect(() => {
    if (!open) return;
    if (initialPathId && PATHS.some((p) => p.id === initialPathId)) {
      setSelectedScopeId(initialPathId);
      setViewTab('certificate');
      return;
    }
    const firstCompleted = PATHS.find((p) => {
      const valid = p.lessonIds.filter((id) => Boolean(LESSON_MAP[id]));
      return valid.length > 0 && valid.every((id) => doneSet.has(id));
    });
    setSelectedScopeId(firstCompleted ? firstCompleted.id : PATHS[0].id);
  }, [open, initialPathId, doneSet]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const pathRecords = useMemo(() => {
    return PATHS.map((p) => {
      const validIds = p.lessonIds.filter((id) => Boolean(LESSON_MAP[id]));
      const completedCount = validIds.filter((id) => doneSet.has(id)).length;
      const pct = validIds.length > 0 ? Math.round((completedCount / validIds.length) * 100) : 0;
      return {
        path: p,
        total: validIds.length,
        completed: completedCount,
        pct,
        isComplete: validIds.length > 0 && completedCount === validIds.length,
      };
    });
  }, [doneSet]);

  const completedPathCount = pathRecords.filter((r) => r.isComplete).length;
  const activeScope = useMemo(() => {
    if (selectedScopeId === 'overall') {
      return {
        id: 'overall',
        title: 'Full-Stack & AI Code Supervision Curriculum',
        completed: progress.done.length,
        total: ALL_LESSONS.length,
        isComplete: progress.done.length === ALL_LESSONS.length && ALL_LESSONS.length > 0,
        highlights: ['10 Interactive Tracks', 'Security Audit Lab', 'REST API Playground'],
      };
    }
    const found = pathRecords.find((r) => r.path.id === selectedScopeId) ?? pathRecords[0];
    return {
      id: found.path.id,
      title: found.path.title,
      completed: found.completed,
      total: found.total,
      isComplete: found.isComplete,
      highlights: found.path.stages?.length
        ? found.path.stages
        : ['Hands-on Interactive Exercises', 'Verified Code & Quiz Checks'],
    };
  }, [selectedScopeId, pathRecords, progress.done.length]);

  const issueDate = useMemo(
    () =>
      new Date().toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }),
    []
  );

  const securityLabsCompleted =
    (secStats.zeroDayClearedIds.length > 0 ? 1 : 0) +
    (secStats.zeroTrustCompleted ? 1 : 0) +
    (secStats.webhookLabCompleted ? 1 : 0) +
    (secStats.redisLabCompleted ? 1 : 0) +
    (secStats.ddosClearedIds.length > 0 ? 1 : 0);

  const totalSecurityMitigated = secStats.clearedIds.length + securityLabsCompleted;
  const unlockedBadges = evaluated.badges.filter((b) => b.unlocked);
  const verificationId = useMemo(
    () => makeVerificationCode(learnerName, activeScope.id, activeScope.completed),
    [learnerName, activeScope.id, activeScope.completed]
  );

  const certificatePayload: CertificateSvgPayload = useMemo(
    () => ({
      recipientName: learnerName.trim() || 'Learner',
      title: activeScope.title,
      statusLabel: activeScope.isComplete ? '100% VERIFIED COMPLETION' : 'OFFICIAL PROGRESS SUMMARY',
      completedLessons: activeScope.completed,
      totalLessons: activeScope.total,
      badgesUnlocked: unlockedBadges.length,
      totalBadges: evaluated.badges.length,
      streakDays: Math.max(habitSummary.longestStreak, habitSummary.currentDayStreak),
      securityMitigated: totalSecurityMitigated,
      issueDate,
      verificationId,
      highlights: activeScope.highlights,
    }),
    [
      learnerName,
      activeScope,
      unlockedBadges.length,
      evaluated.badges.length,
      habitSummary.longestStreak,
      habitSummary.currentDayStreak,
      totalSecurityMitigated,
      issueDate,
      verificationId,
    ]
  );

  const markdownTranscript = useMemo(() => {
    const lines: string[] = [
      '# Learn to Code — Completion Transcript & Milestone Summary',
      '',
      `- **Learner:** ${learnerName.trim() || 'Learner'}`,
      `- **Issued:** ${issueDate}`,
      `- **Verification ID:** ${verificationId}`,
      `- **Lessons Completed:** ${progress.done.length} / ${ALL_LESSONS.length} (${Math.round((progress.done.length / Math.max(ALL_LESSONS.length, 1)) * 100)}%)`,
      `- **Completed Paths:** ${completedPathCount} / ${PATHS.length}`,
      `- **Daily Coding Habit Streak:** ${habitSummary.currentDayStreak}d active (Best: ${habitSummary.longestStreak}d)`,
      `- **Milestone Badges Earned:** ${unlockedBadges.length} / ${evaluated.badges.length}`,
      `- **Security Audit Clearance:** ${secStats.clearedIds.length}/${SECURITY_CHALLENGES.length} threats · ${securityLabsCompleted}/5 interactive labs`,
      `- **Backend API Playground:** ${apiStats.completedMissionIds.length}/4 missions · ${apiStats.requestsSent} requests tested`,
      '',
      '## Learning Paths Summary',
      '',
      ...pathRecords.map(
        (r) =>
          `- [${r.isComplete ? 'x' : ' '}] **${r.path.title}** — ${r.completed}/${r.total} lessons (${r.pct}%)${r.isComplete ? ' · Verified Complete' : ''}`
      ),
      '',
      '## Earned Milestone Badges',
      '',
      ...(unlockedBadges.length > 0
        ? unlockedBadges.map((b) => `- **${b.title}** — ${b.requirement}`)
        : ['- No milestone badges earned yet — complete your first lesson or lab to unlock!']),
      '',
      '## Completed Lessons by Track',
      '',
    ];

    for (const c of COURSES) {
      const list = LESSONS_BY_COURSE[c.id] || [];
      const doneInTrack = list.filter((l) => doneSet.has(l.id));
      lines.push(`### ${c.name} (${doneInTrack.length}/${list.length})`);
      if (doneInTrack.length === 0) {
        lines.push('- Not started yet');
      } else {
        for (const l of doneInTrack) {
          lines.push(`- [x] ${l.title} (\`${l.id}\`)`);
        }
      }
      lines.push('');
    }
    return lines.join('\n');
  }, [
    learnerName,
    issueDate,
    verificationId,
    progress.done.length,
    completedPathCount,
    habitSummary.currentDayStreak,
    habitSummary.longestStreak,
    unlockedBadges,
    evaluated.badges.length,
    secStats.clearedIds.length,
    securityLabsCompleted,
    apiStats.completedMissionIds.length,
    apiStats.requestsSent,
    pathRecords,
    doneSet,
  ]);

  const jsonTranscript = useMemo(() => {
    return JSON.stringify(
      {
        platform: 'Learn to Code',
        learner: learnerName.trim() || 'Learner',
        issuedAt: new Date().toISOString(),
        verificationId,
        summary: {
          lessonsCompleted: progress.done.length,
          totalLessons: ALL_LESSONS.length,
          completedPaths: completedPathCount,
          currentDayStreak: habitSummary.currentDayStreak,
          longestDayStreak: habitSummary.longestStreak,
          badgesUnlocked: unlockedBadges.map((b) => ({ id: b.id, title: b.title })),
          securityAudit: {
            threatsMitigated: secStats.clearedIds.length,
            zeroTrustCompleted: secStats.zeroTrustCompleted,
            webhookLabCompleted: secStats.webhookLabCompleted,
            redisLabCompleted: secStats.redisLabCompleted,
            zeroDayNeutralized: secStats.zeroDayClearedIds.length,
            ddosWavesMitigated: secStats.ddosClearedIds.length,
          },
          apiPlaygroundMissions: apiStats.completedMissionIds,
        },
        paths: pathRecords.map((r) => ({
          id: r.path.id,
          title: r.path.title,
          completed: r.completed,
          total: r.total,
          percent: r.pct,
          verifiedComplete: r.isComplete,
        })),
        completedLessonIds: progress.done,
      },
      null,
      2
    );
  }, [
    learnerName,
    verificationId,
    progress.done,
    completedPathCount,
    habitSummary.currentDayStreak,
    habitSummary.longestStreak,
    unlockedBadges,
    secStats,
    apiStats.completedMissionIds,
    pathRecords,
  ]);

  const flashStatus = (msg: string) => {
    setExportStatus(msg);
    window.setTimeout(() => setExportStatus(''), 2400);
  };

  const handleNameChange = (next: string) => {
    setLearnerName(next);
    savePreferredLearnerName(next);
  };

  const handleDownloadSvg = () => {
    const svg = buildCertificateSvg(certificatePayload);
    const slug = activeScope.id.replace(/[^a-z0-9-]/gi, '-').toLowerCase();
    triggerBlobDownload(`learn-to-code-certificate-${slug}.svg`, svg, 'image/svg+xml;charset=utf-8');
    flashStatus('Downloaded vector SVG certificate');
  };

  const handleDownloadPng = () => {
    const svg = buildCertificateSvg(certificatePayload);
    const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 2400;
      canvas.height = 1700;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
          if (blob) {
            const slug = activeScope.id.replace(/[^a-z0-9-]/gi, '-').toLowerCase();
            triggerBlobDownload(`learn-to-code-certificate-${slug}.png`, blob);
            flashStatus('Downloaded high-res PNG certificate');
          }
          URL.revokeObjectURL(url);
        }, 'image/png');
      } else {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      handleDownloadSvg();
    };
    img.src = url;
  };

  const handleCopyTranscript = async () => {
    try {
      await navigator.clipboard.writeText(markdownTranscript);
      setCopiedTranscript(true);
      flashStatus('Transcript copied to clipboard');
      window.setTimeout(() => setCopiedTranscript(false), 1800);
    } catch {
      setCopiedTranscript(false);
    }
  };

  const handleDownloadMarkdown = () => {
    triggerBlobDownload('learn-to-code-transcript.md', markdownTranscript, 'text/markdown;charset=utf-8');
    flashStatus('Downloaded Markdown transcript (.md)');
  };

  const handleDownloadText = () => {
    const plain = markdownTranscript.replace(/^#+\s*/gm, '').replace(/\*\*/g, '');
    triggerBlobDownload('learn-to-code-transcript.txt', plain, 'text/plain;charset=utf-8');
    flashStatus('Downloaded plain-text transcript (.txt)');
  };

  const handleDownloadJson = () => {
    triggerBlobDownload('learn-to-code-transcript.json', jsonTranscript, 'application/json;charset=utf-8');
    flashStatus('Downloaded structured JSON transcript (.json)');
  };

  const handleDownloadPdf = () => {
    downloadTranscriptCertificatePdf({
      recipientName: learnerName.trim() || 'Learner',
      certificateTitle: activeScope.title,
      isPathComplete: activeScope.isComplete,
      pathCompletedLessons: activeScope.completed,
      pathTotalLessons: activeScope.total,
      overallCompletedLessons: progress.done.length,
      overallTotalLessons: ALL_LESSONS.length,
      badgesUnlocked: unlockedBadges.map((b) => ({
        title: b.title,
        requirement: b.requirement,
      })),
      totalBadges: evaluated.badges.length,
      currentDayStreak: habitSummary.currentDayStreak,
      longestDayStreak: habitSummary.longestStreak,
      securityThreatsCleared: secStats.clearedIds.length,
      securityTotalThreats: SECURITY_CHALLENGES.length,
      securityLabsCompleted,
      apiMissionsCompleted: apiStats.completedMissionIds.length,
      apiRequestsSent: apiStats.requestsSent,
      issueDate,
      verificationId,
      highlights: activeScope.highlights,
      paths: pathRecords.map((r) => ({
        title: r.path.title,
        completed: r.completed,
        total: r.total,
        pct: r.pct,
        isComplete: r.isComplete,
      })),
      tracks: COURSES.map((c) => {
        const list = LESSONS_BY_COURSE[c.id] || [];
        return {
          name: c.name,
          completedLessons: list
            .filter((l) => doneSet.has(l.id))
            .map((l) => ({ id: l.id, title: l.title })),
          totalLessons: list.length,
        };
      }),
    });
    flashStatus('Downloaded PDF certificate & transcript (.pdf)');
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="transcript-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="relative z-10 w-full max-w-4xl max-h-[90vh] flex flex-col surface-card rounded-2xl border-[var(--line-strong)] shadow-2xl overflow-hidden"
          >
            {/* Modal Header */}
            <div className="px-5 sm:px-6 py-4 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="space-y-0.5">
                <h2
                  id="transcript-modal-title"
                  className="text-base font-bold text-[var(--ink)] tracking-tight"
                >
                  Completion Transcript &amp; Milestone Certificate
                </h2>
                <p className="text-xs text-[var(--dim)]">
                  Export a clean portfolio transcript or download a milestone certificate summary for your paths.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div
                  role="tablist"
                  aria-label="Export view mode"
                  className="inline-flex items-center p-0.5 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] text-xs"
                >
                  {(
                    [
                      { id: 'certificate', label: 'Certificate', icon: Award },
                      { id: 'transcript', label: 'Transcript', icon: FileText },
                    ] as const
                  ).map((t) => {
                    const active = viewTab === t.id;
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setViewTab(t.id)}
                        className={`relative px-3 py-1.5 rounded-md font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                          active ? 'text-[var(--ink)]' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="transcriptModalTab"
                            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                            className="absolute inset-0 rounded-md bg-[var(--surface)] border border-[var(--line)] shadow-xs"
                            aria-hidden="true"
                          />
                        )}
                        <span className="relative z-10 inline-flex items-center gap-1.5">
                          <Icon className="w-3.5 h-3.5 text-[var(--pri)]" />
                          {t.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close transcript exporter"
                  className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Recipient Name & Path Selector Bar */}
            <div className="px-5 sm:px-6 py-3 bg-[var(--surface-2)] border-b border-[var(--line)] flex flex-wrap items-center gap-3 shrink-0">
              <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)] flex-1 min-w-[200px]">
                <span className="shrink-0">Name on record:</span>
                <input
                  type="text"
                  value={learnerName}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="Enter your name"
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface)] text-xs font-semibold text-[var(--ink)] focus:border-[var(--sky)] focus:outline-none"
                />
              </label>

              {viewTab === 'certificate' && (
                <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)] flex-1 min-w-[220px]">
                  <span className="shrink-0">Path:</span>
                  <select
                    value={selectedScopeId}
                    onChange={(e) => setSelectedScopeId(e.target.value)}
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface)] text-xs font-semibold text-[var(--ink)] focus:border-[var(--sky)] focus:outline-none cursor-pointer"
                  >
                    {pathRecords.map((r) => (
                      <option key={r.path.id} value={r.path.id}>
                        {r.path.title} ({r.pct}%{r.isComplete ? ' · Completed' : ''})
                      </option>
                    ))}
                    <option value="overall">
                      Full Curriculum Summary ({progress.done.length}/{ALL_LESSONS.length} lessons)
                    </option>
                  </select>
                </label>
              )}
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
              {viewTab === 'certificate' ? (
                <div className="space-y-4">
                  {/* Live Editorial Certificate Preview */}
                  <div className="relative overflow-hidden rounded-2xl border border-slate-700 bg-gradient-to-br from-[#0f172a] via-[#132238] to-[#0f1f2e] text-white p-6 sm:p-8 shadow-xl space-y-6">
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#e54d2e] via-emerald-400 to-sky-400"
                    />

                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
                      <div className="flex items-center gap-3">
                        <span className="w-9 h-9 rounded-lg bg-slate-950 border border-slate-700 flex items-center justify-center font-code text-xs font-bold text-[#e54d2e]">
                          &lt;/&gt;
                        </span>
                        <div>
                          <div className="text-sm font-bold text-white leading-tight">Learn to Code</div>
                          <div className="text-[11px] text-slate-400">
                            Interactive Engineering &amp; AI Supervision Curriculum
                          </div>
                        </div>
                      </div>

                      <div className="text-right font-code text-[11px] tabular-nums">
                        <div className={activeScope.isComplete ? 'text-emerald-400 font-semibold' : 'text-sky-300 font-semibold'}>
                          {activeScope.isComplete ? '100% VERIFIED COMPLETION' : 'OFFICIAL PROGRESS SUMMARY'}
                        </div>
                        <div className="text-slate-400 mt-0.5">ID: {verificationId}</div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold tracking-wider text-sky-400">
                        MILESTONE CERTIFICATE SUMMARY
                      </div>
                      <div className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                        {learnerName.trim() || 'Learner'}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-300 m-0">
                        has completed interactive hands-on engineering training in
                      </p>
                      <div className="text-lg sm:text-xl font-bold text-emerald-400 pt-0.5">
                        {activeScope.title}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                      <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                        <div className="text-[11px] text-slate-400">Path Completion</div>
                        <div className="text-lg font-code font-bold text-emerald-400 mt-0.5">
                          {activeScope.total > 0 ? Math.round((activeScope.completed / activeScope.total) * 100) : 0}%
                        </div>
                        <div className="text-[11px] font-code text-slate-300">
                          {activeScope.completed}/{activeScope.total} lessons
                        </div>
                      </div>

                      <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                        <div className="text-[11px] text-slate-400">Milestone Badges</div>
                        <div className="text-lg font-code font-bold text-sky-400 mt-0.5">
                          {unlockedBadges.length}/{evaluated.badges.length}
                        </div>
                        <div className="text-[11px] text-slate-300">Verified earned</div>
                      </div>

                      <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                        <div className="text-[11px] text-slate-400">Security Audit</div>
                        <div className="text-lg font-code font-bold text-amber-400 mt-0.5">
                          {totalSecurityMitigated}
                        </div>
                        <div className="text-[11px] text-slate-300">Threats &amp; labs</div>
                      </div>

                      <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                        <div className="text-[11px] text-slate-400">Best Daily Streak</div>
                        <div className="text-lg font-code font-bold text-rose-400 mt-0.5">
                          {Math.max(habitSummary.longestStreak, habitSummary.currentDayStreak)}d
                        </div>
                        <div className="text-[11px] text-slate-300">Coding habit</div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 tabular-nums">
                      <span>Issued {issueDate}</span>
                      <span className="font-code text-emerald-400">{verificationId}</span>
                    </div>
                  </div>

                  {!activeScope.isComplete && (
                    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-2.5 text-xs text-[var(--dim)] flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-sky-500 shrink-0" />
                      <span>
                        Finish the remaining{' '}
                        <strong className="text-[var(--ink)]">
                          {activeScope.total - activeScope.completed}
                        </strong>{' '}
                        lessons in this path to stamp it with the{' '}
                        <strong className="text-[var(--green-dark)]">100% Verified Completion</strong>{' '}
                        seal — or export your verified progress summary right now.
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Structured Clean Transcript Preview */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--line-subtle)] border-y border-[var(--line-subtle)] py-3 tabular-nums">
                    <div className="px-3 first:pl-0 py-1">
                      <div className="text-[11px] text-[var(--muted)]">Lessons done</div>
                      <div className="text-base font-code font-bold text-[var(--ink)]">
                        {progress.done.length}/{ALL_LESSONS.length}
                      </div>
                    </div>
                    <div className="px-3 py-1">
                      <div className="text-[11px] text-[var(--muted)]">Completed paths</div>
                      <div className="text-base font-code font-bold text-[var(--green-dark)]">
                        {completedPathCount}/{PATHS.length}
                      </div>
                    </div>
                    <div className="px-3 py-1">
                      <div className="text-[11px] text-[var(--muted)]">Habit streak</div>
                      <div className="text-base font-code font-bold text-[var(--pri-text)]">
                        {habitSummary.currentDayStreak}d (best {habitSummary.longestStreak}d)
                      </div>
                    </div>
                    <div className="px-3 py-1">
                      <div className="text-[11px] text-[var(--muted)]">Badges unlocked</div>
                      <div className="text-base font-code font-bold text-sky-600 dark:text-sky-400">
                        {unlockedBadges.length}/{evaluated.badges.length}
                      </div>
                    </div>
                  </div>

                  {/* Path Status List */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-[var(--ink)]">Learning Paths</h3>
                    <div className="divide-y divide-[var(--line-subtle)] border border-[var(--line)] rounded-xl overflow-hidden">
                      {pathRecords.map((r) => (
                        <div
                          key={r.path.id}
                          className="px-3.5 py-2.5 bg-[var(--surface)] flex items-center justify-between gap-3 text-xs tabular-nums"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <CheckCircle2
                              className={`w-4 h-4 shrink-0 ${
                                r.isComplete ? 'text-[var(--green)]' : 'text-[var(--line-strong)]'
                              }`}
                            />
                            <span className="font-semibold text-[var(--ink)] truncate">{r.path.title}</span>
                          </div>
                          <span className="font-code text-[var(--muted)] shrink-0">
                            {r.completed}/{r.total} ({r.pct}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Raw Markdown Preview */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-[var(--ink)]">Clean Exportable Transcript</h3>
                      <span className="text-[11px] font-code text-[var(--muted)]">
                        {COURSE_MAP ? `${COURSES.length} tracks included` : ''}
                      </span>
                    </div>
                    <pre className="rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] p-4 text-[11.5px] font-code text-[var(--ink)] max-h-60 overflow-auto leading-relaxed whitespace-pre-wrap m-0">
                      <code>{markdownTranscript}</code>
                    </pre>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Export Controls */}
            <div className="px-5 sm:px-6 py-3.5 border-t border-[var(--line)] bg-[var(--surface-2)] flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="text-xs font-medium text-[var(--green-dark)] min-h-[18px]">
                {exportStatus || `Verification ID: ${verificationId}`}
              </div>

              {viewTab === 'certificate' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadSvg}
                    className="btn-flat text-xs px-3 py-2 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    SVG
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPng}
                    className="btn-flat text-xs px-3 py-2 whitespace-nowrap"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    PNG
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    className="btn-primary text-xs px-4 py-2 whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Download PDF
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyTranscript()}
                    className="btn-flat text-xs px-3 py-2 whitespace-nowrap"
                  >
                    {copiedTranscript ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[var(--green)]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy text
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadText}
                    className="btn-flat text-xs px-2.5 py-2 whitespace-nowrap"
                  >
                    .txt
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadMarkdown}
                    className="btn-flat text-xs px-2.5 py-2 whitespace-nowrap"
                  >
                    .md
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadJson}
                    className="btn-flat text-xs px-2.5 py-2 whitespace-nowrap"
                  >
                    <FileCode2 className="w-3.5 h-3.5" />
                    .json
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    className="btn-primary text-xs px-4 py-2 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download PDF
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
