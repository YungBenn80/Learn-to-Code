import { jsPDF } from 'jspdf';

export interface PdfPathEntry {
  title: string;
  completed: number;
  total: number;
  pct: number;
  isComplete: boolean;
}

export interface PdfBadgeEntry {
  title: string;
  requirement: string;
}

export interface PdfTrackEntry {
  name: string;
  completedLessons: { id: string; title: string }[];
  totalLessons: number;
}

export interface TranscriptCertificatePdfData {
  recipientName: string;
  certificateTitle: string;
  isPathComplete: boolean;
  pathCompletedLessons: number;
  pathTotalLessons: number;
  overallCompletedLessons: number;
  overallTotalLessons: number;
  badgesUnlocked: PdfBadgeEntry[];
  totalBadges: number;
  currentDayStreak: number;
  longestDayStreak: number;
  securityThreatsCleared: number;
  securityTotalThreats: number;
  securityLabsCompleted: number;
  apiMissionsCompleted: number;
  apiRequestsSent: number;
  issueDate: string;
  verificationId: string;
  highlights: string[];
  paths: PdfPathEntry[];
  tracks: PdfTrackEntry[];
}

export function downloadTranscriptCertificatePdf(data: TranscriptCertificatePdfData): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 18;
  const contentW = pageW - margin * 2;

  const safeName = data.recipientName.trim() || 'Learner';
  const pathPct =
    data.pathTotalLessons > 0
      ? Math.round((data.pathCompletedLessons / data.pathTotalLessons) * 100)
      : 0;
  const overallPct =
    data.overallTotalLessons > 0
      ? Math.round((data.overallCompletedLessons / data.overallTotalLessons) * 100)
      : 0;

  // ==================== PAGE 1: MILESTONE CERTIFICATE SUMMARY ====================
  // Dark executive top header band
  doc.setFillColor(15, 23, 42); // #0f172a
  doc.rect(0, 0, pageW, 50, 'F');

  // Tri-tone accent strip across top
  doc.setFillColor(229, 77, 46); // coral
  doc.rect(0, 0, pageW / 3, 2.5, 'F');
  doc.setFillColor(16, 185, 129); // emerald
  doc.rect(pageW / 3, 0, pageW / 3, 2.5, 'F');
  doc.setFillColor(56, 189, 248); // sky
  doc.rect((pageW / 3) * 2, 0, pageW / 3, 2.5, 'F');

  // Brand lockup
  doc.setFillColor(11, 18, 32);
  doc.setDrawColor(51, 65, 85);
  doc.roundedRect(margin, 14, 13, 13, 2.5, 2.5, 'FD');
  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(229, 77, 46);
  doc.text('</>', margin + 6.5, 22, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(248, 250, 252);
  doc.text('Learn to Code', margin + 17, 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text('Interactive Software Engineering & AI Supervision Curriculum', margin + 17, 26);

  // Right status + verification ID
  doc.setFont('courier', 'bold');
  doc.setFontSize(8.5);
  if (data.isPathComplete) {
    doc.setTextColor(52, 211, 153);
  } else {
    doc.setTextColor(56, 189, 248);
  }
  doc.text(
    data.isPathComplete ? '100% VERIFIED COMPLETION' : 'OFFICIAL PROGRESS SUMMARY',
    pageW - margin,
    20,
    { align: 'right' }
  );
  doc.setFont('courier', 'normal');
  doc.setTextColor(148, 163, 184);
  doc.text(`ID: ${data.verificationId}`, pageW - margin, 26, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`Issued ${data.issueDate}`, margin, 41);
  doc.text(`Overall Curriculum: ${data.overallCompletedLessons}/${data.overallTotalLessons} lessons (${overallPct}%)`, pageW - margin, 41, {
    align: 'right',
  });

  // Certificate Body Frame
  let y = 64;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(2, 132, 199); // sky-600
  doc.text('MILESTONE CERTIFICATE SUMMARY', margin, y);

  y += 12;
  doc.setFont('times', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(15, 23, 42);
  const nameLines = doc.splitTextToSize(safeName, contentW);
  doc.text(nameLines, margin, y);
  y += nameLines.length * 10 + 2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(71, 85, 105);
  doc.text('has completed interactive, hands-on software engineering training in', margin, y);

  y += 9;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(5, 150, 105); // emerald-600
  const titleLines = doc.splitTextToSize(data.certificateTitle, contentW);
  doc.text(titleLines, margin, y);
  y += titleLines.length * 7.5 + 3;

  // Highlights line
  if (data.highlights.length > 0) {
    doc.setFont('courier', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    const hlLines = doc.splitTextToSize(data.highlights.join('  ·  '), contentW);
    doc.text(hlLines, margin, y);
    y += hlLines.length * 4.5 + 6;
  } else {
    y += 4;
  }

  // 4-Column Verified KPI Cards
  const gap = 4;
  const cardW = (contentW - gap * 3) / 4;
  const cardH = 27;
  const metrics = [
    {
      label: 'Path Completion',
      value: `${pathPct}%`,
      sub: `${data.pathCompletedLessons}/${data.pathTotalLessons} lessons`,
      color: [5, 150, 105] as [number, number, number],
    },
    {
      label: 'Milestone Badges',
      value: `${data.badgesUnlocked.length}/${data.totalBadges}`,
      sub: 'Verified earned',
      color: [2, 132, 199] as [number, number, number],
    },
    {
      label: 'Security Clearance',
      value: `${data.securityThreatsCleared + data.securityLabsCompleted}`,
      sub: `${data.securityThreatsCleared} threats · ${data.securityLabsCompleted}/5 labs`,
      color: [217, 119, 6] as [number, number, number],
    },
    {
      label: 'Daily Habit Streak',
      value: `${Math.max(data.longestDayStreak, data.currentDayStreak)}d`,
      sub: `${data.currentDayStreak}d active now`,
      color: [229, 77, 46] as [number, number, number],
    },
  ];

  metrics.forEach((m, idx) => {
    const x = margin + idx * (cardW + gap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, cardW, cardH, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(m.label, x + 3.5, y + 6.5);

    doc.setFont('courier', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(m.color[0], m.color[1], m.color[2]);
    doc.text(m.value, x + 3.5, y + 16);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text(m.sub, x + 3.5, y + 22.5);
  });

  y += cardH + 12;

  // Learning Paths Summary Section on Page 1
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageW - margin, y);
  y += 8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Learning Paths Summary', margin, y);
  y += 6;

  data.paths.forEach((p) => {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, y, contentW, 11, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(p.title, margin + 4, y + 7);

    doc.setFont('courier', 'bold');
    doc.setFontSize(8.5);
    if (p.isComplete) {
      doc.setTextColor(5, 150, 105);
    } else {
      doc.setTextColor(100, 116, 139);
    }
    const statusText = p.isComplete
      ? `COMPLETE · ${p.completed}/${p.total} (100%)`
      : `${p.completed}/${p.total} (${p.pct}%)`;
    doc.text(statusText, pageW - margin - 4, y + 7, { align: 'right' });
    y += 13.5;
  });

  // Earned Milestone Badges Box
  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Earned Milestone Badges (${data.badgesUnlocked.length}/${data.totalBadges})`, margin, y);
  y += 6;

  if (data.badgesUnlocked.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('No milestone badges unlocked yet — complete lessons, labs, or daily streaks to earn badges.', margin, y);
    y += 7;
  } else {
    const colW = (contentW - 4) / 2;
    data.badgesUnlocked.slice(0, 8).forEach((badge, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = margin + col * (colW + 4);
      const by = y + row * 11;
      if (by > pageH - 30) return;

      doc.setFillColor(240, 253, 244);
      doc.setDrawColor(167, 243, 208);
      doc.roundedRect(bx, by, colW, 9.2, 1.8, 1.8, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(6, 95, 70);
      doc.text(badge.title, bx + 3, by + 4.3);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(71, 85, 105);
      const reqTrim =
        badge.requirement.length > 46 ? `${badge.requirement.slice(0, 44)}...` : badge.requirement;
      doc.text(reqTrim, bx + 3, by + 7.8);
    });
  }

  // ==================== PAGE 2+: OFFICIAL COMPLETION TRANSCRIPT ====================
  doc.addPage();
  let ty = 22;

  const drawTranscriptHeader = () => {
    doc.setFillColor(248, 250, 252);
    doc.rect(0, 0, pageW, 18, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.line(0, 18, pageW, 18);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Learn to Code  ·  Official Completion Transcript', margin, 11.5);

    doc.setFont('courier', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`${safeName}  ·  ${data.verificationId}`, pageW - margin, 11.5, { align: 'right' });
  };

  const ensureSpace = (neededMm: number) => {
    if (ty + neededMm > pageH - 22) {
      doc.addPage();
      drawTranscriptHeader();
      ty = 26;
    }
  };

  drawTranscriptHeader();
  ty = 28;

  // Interactive Labs & Verification Summary
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Interactive Labs & Practical Audits', margin, ty);
  ty += 6;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, ty, contentW, 20, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Security Audit Threats Mitigated: ${data.securityThreatsCleared} / ${data.securityTotalThreats}`,
    margin + 4,
    ty + 6.5
  );
  doc.text(
    `Interactive Security Labs Mastered: ${data.securityLabsCompleted} / 5 (Zero-Day, Zero Trust, Redis Tokens, Webhook HMAC, DDoS/WAF)`,
    margin + 4,
    ty + 12
  );
  doc.text(
    `Backend REST & Mock API Playground: ${data.apiMissionsCompleted} / 4 missions  ·  ${data.apiRequestsSent} requests inspected`,
    margin + 4,
    ty + 17.5
  );
  ty += 28;

  // Track-by-Track Lesson Transcript
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Completed Lessons by Curriculum Track', margin, ty);
  ty += 7;

  data.tracks.forEach((track) => {
    ensureSpace(16);

    const trackPct =
      track.totalLessons > 0
        ? Math.round((track.completedLessons.length / track.totalLessons) * 100)
        : 0;

    // Track section bar
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(margin, ty, contentW, 8, 1.5, 1.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(track.name, margin + 3.5, ty + 5.5);

    doc.setFont('courier', 'bold');
    doc.setFontSize(8.5);
    if (trackPct === 100) {
      doc.setTextColor(5, 150, 105);
    } else {
      doc.setTextColor(100, 116, 139);
    }
    doc.text(
      `${track.completedLessons.length}/${track.totalLessons} (${trackPct}%)`,
      pageW - margin - 3.5,
      ty + 5.5,
      { align: 'right' }
    );
    ty += 11;

    if (track.completedLessons.length === 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.5);
      doc.setTextColor(148, 163, 184);
      doc.text('No lessons completed in this track yet.', margin + 4, ty);
      ty += 6.5;
    } else {
      track.completedLessons.forEach((lesson) => {
        ensureSpace(5.5);
        doc.setFont('courier', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(5, 150, 105);
        doc.text('[x]', margin + 3, ty);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(30, 41, 59);
        const trimmedTitle =
          lesson.title.length > 72 ? `${lesson.title.slice(0, 70)}...` : lesson.title;
        doc.text(trimmedTitle, margin + 10, ty);

        doc.setFont('courier', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(148, 163, 184);
        doc.text(lesson.id, pageW - margin - 3, ty, { align: 'right' });
        ty += 5.2;
      });
      ty += 3;
    }
  });

  // Consistent Footer across every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageH - 14, pageW - margin, pageH - 14);
    doc.setFont('courier', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Learn to Code · Verification ${data.verificationId} · Issued ${data.issueDate}`,
      margin,
      pageH - 9
    );
    doc.text(`Page ${p} of ${totalPages}`, pageW - margin, pageH - 9, { align: 'right' });
  }

  const slug = safeName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'learner';
  doc.save(`learn-to-code-transcript-certificate-${slug}.pdf`);
}
