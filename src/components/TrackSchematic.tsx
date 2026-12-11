import React from 'react';
import type { CourseId } from '../types/course';

interface TrackSchematicProps {
  courseId: CourseId;
  variant?: 'compact' | 'hero';
}

export function TrackSchematic({ courseId, variant = 'compact' }: TrackSchematicProps) {
  const heightClass = variant === 'hero' ? 'h-28 w-52' : 'h-16 w-full';

  return (
    <div
      className={`${heightClass} rounded-lg bg-[var(--surface-2)] border border-[var(--line-subtle)] flex items-center justify-center overflow-hidden px-2 py-1.5 select-none`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 180 76" className="w-full h-full max-w-[180px]" fill="none">
        {renderSchematic(courseId)}
      </svg>
    </div>
  );
}

function renderSchematic(courseId: CourseId) {
  switch (courseId) {
    case 'python':
      return (
        <>
          <rect x="8" y="22" width="42" height="32" rx="6" fill="var(--diag-surface)" stroke="var(--diag-border)" strokeWidth="1.4" />
          <line x1="15" y1="33" x2="40" y2="33" stroke="var(--sky)" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="15" y1="42" x2="32" y2="42" stroke="var(--diag-dim)" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
          <path d="M54 38H67" stroke="var(--diag-dim)" strokeWidth="1.5" strokeLinecap="round" />
          <polygon points="70,38 65,35 65,41" fill="var(--diag-dim)" />

          <rect x="72" y="18" width="44" height="40" rx="7" fill="var(--diag-accent-bg)" stroke="var(--pri)" strokeWidth="1.6" />
          <text x="94" y="42" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="11" fontWeight="700" fill="var(--diag-accent-text)">
            def()
          </text>

          <path d="M120 38H133" stroke="var(--pri)" strokeWidth="1.5" strokeLinecap="round" />
          <polygon points="136,38 131,35 131,41" fill="var(--pri)" />

          <rect x="138" y="22" width="34" height="32" rx="6" fill="var(--diag-surface)" stroke="var(--green)" strokeWidth="1.5" />
          <text x="155" y="42" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="11" fontWeight="700" fill="var(--diag-green-text)">
            42
          </text>
        </>
      );

    case 'devtools':
      return (
        <>
          <line x1="18" y1="24" x2="162" y2="24" stroke="var(--sky)" strokeWidth="2.5" strokeLinecap="round" opacity="0.8" />
          <path d="M56 24 C72 24, 72 52, 92 52 L134 52 C148 52, 150 24, 160 24" stroke="var(--pri)" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="28" cy="24" r="5" fill="var(--diag-surface)" stroke="var(--sky)" strokeWidth="2" />
          <circle cx="56" cy="24" r="5" fill="var(--diag-surface)" stroke="var(--sky)" strokeWidth="2" />
          <circle cx="114" cy="24" r="5" fill="var(--diag-surface)" stroke="var(--sky)" strokeWidth="2" />
          <circle cx="160" cy="24" r="5.5" fill="var(--green)" stroke="var(--diag-surface)" strokeWidth="1.5" />
          <circle cx="94" cy="52" r="5" fill="var(--diag-accent-bg)" stroke="var(--pri)" strokeWidth="2" />
          <circle cx="128" cy="52" r="5" fill="var(--pri)" />
          <text x="20" y="13" fontFamily="JetBrains Mono, monospace" fontSize="8.5" fill="var(--diag-dim)">main</text>
          <text x="92" y="68" fontFamily="JetBrains Mono, monospace" fontSize="8.5" fill="var(--diag-accent-text)">feature</text>
        </>
      );

    case 'web':
      return (
        <>
          <rect x="14" y="10" width="152" height="56" rx="7" fill="var(--diag-surface)" stroke="var(--diag-border)" strokeWidth="1.4" />
          <line x1="14" y1="22" x2="166" y2="22" stroke="var(--diag-border-subtle)" strokeWidth="1.2" />
          <circle cx="24" cy="16" r="2.2" fill="var(--pri)" />
          <circle cx="32" cy="16" r="2.2" fill="var(--sky)" />
          <circle cx="40" cy="16" r="2.2" fill="var(--green)" />
          <rect x="22" y="29" width="54" height="29" rx="4" fill="var(--diag-accent-bg)" stroke="var(--pri)" strokeWidth="1.2" />
          <rect x="82" y="29" width="76" height="12" rx="3" fill="var(--diag-tint)" stroke="var(--sky)" strokeWidth="1.1" />
          <rect x="82" y="46" width="35" height="12" rx="3" fill="var(--diag-surface)" stroke="var(--diag-border)" strokeWidth="1.1" />
          <rect x="123" y="46" width="35" height="12" rx="3" fill="var(--diag-surface)" stroke="var(--green)" strokeWidth="1.1" />
        </>
      );

    case 'js':
      return (
        <>
          <rect x="10" y="20" width="44" height="36" rx="7" fill="var(--diag-surface)" stroke="var(--diag-border)" strokeWidth="1.4" />
          <text x="32" y="42" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="9.5" fontWeight="600" fill="var(--diag-ink)">
            click
          </text>
          <path d="M58 38 C72 22, 82 54, 96 38" stroke="var(--pri)" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="77" cy="38" r="3.5" fill="var(--pri)" />
          <rect x="100" y="16" width="68" height="44" rx="7" fill="var(--diag-tint)" stroke="var(--sky)" strokeWidth="1.4" />
          <line x1="110" y1="30" x2="152" y2="30" stroke="var(--sky)" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="110" y1="40" x2="142" y2="40" stroke="var(--diag-ink)" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
          <rect x="110" y="47" width="26" height="7" rx="3" fill="var(--green)" />
        </>
      );

    case 'react':
      return (
        <>
          <rect x="64" y="8" width="52" height="20" rx="5" fill="var(--diag-accent-bg)" stroke="var(--pri)" strokeWidth="1.5" />
          <text x="90" y="21" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="9" fontWeight="700" fill="var(--diag-accent-text)">
            &lt;App /&gt;
          </text>
          <path d="M90 28 V38 M90 38 H46 V46 M90 38 H134 V46" stroke="var(--sky)" strokeWidth="1.6" strokeLinecap="round" />
          <rect x="20" y="46" width="52" height="20" rx="5" fill="var(--diag-surface)" stroke="var(--sky)" strokeWidth="1.4" />
          <text x="46" y="59" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="8.5" fill="var(--diag-ink)">
            &lt;Nav /&gt;
          </text>
          <rect x="108" y="46" width="52" height="20" rx="5" fill="var(--diag-surface)" stroke="var(--green)" strokeWidth="1.4" />
          <text x="134" y="59" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="8.5" fill="var(--diag-green-text)">
            &lt;List /&gt;
          </text>
        </>
      );

    case 'backend':
      return (
        <>
          <rect x="10" y="22" width="40" height="32" rx="6" fill="var(--diag-surface)" stroke="var(--diag-border)" strokeWidth="1.4" />
          <text x="30" y="41" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="8.5" fill="var(--diag-ink)">
            Client
          </text>
          <path d="M54 32 H74" stroke="var(--pri)" strokeWidth="1.6" strokeLinecap="round" />
          <polygon points="76,32 71,29 71,35" fill="var(--pri)" />
          <path d="M74 44 H54" stroke="var(--green)" strokeWidth="1.6" strokeLinecap="round" />
          <polygon points="52,44 57,41 57,47" fill="var(--green)" />

          <rect x="78" y="18" width="42" height="40" rx="7" fill="var(--diag-accent-bg)" stroke="var(--pri)" strokeWidth="1.5" />
          <text x="99" y="41" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="9" fontWeight="700" fill="var(--diag-accent-text)">
            API
          </text>

          <path d="M123 38 H135" stroke="var(--sky)" strokeWidth="1.6" strokeLinecap="round" />
          <ellipse cx="154" cy="24" rx="16" ry="5" fill="var(--diag-tint)" stroke="var(--sky)" strokeWidth="1.4" />
          <path d="M138 24 V50 C138 53, 170 53, 170 50 V24" fill="var(--diag-surface)" stroke="var(--sky)" strokeWidth="1.4" />
          <ellipse cx="154" cy="24" rx="16" ry="5" fill="var(--diag-tint)" stroke="var(--sky)" strokeWidth="1.4" />
          <text x="154" y="43" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="8.5" fill="var(--diag-ink)">
            SQL
          </text>
        </>
      );

    case 'mobile':
      return (
        <>
          <rect x="64" y="6" width="52" height="64" rx="9" fill="var(--diag-surface)" stroke="var(--diag-border)" strokeWidth="1.6" />
          <rect x="82" y="11" width="16" height="2.5" rx="1.2" fill="var(--diag-dim)" opacity="0.5" />
          <rect x="71" y="19" width="38" height="12" rx="3.5" fill="var(--diag-accent-bg)" stroke="var(--pri)" strokeWidth="1.1" />
          <rect x="71" y="35" width="38" height="8" rx="2.5" fill="var(--diag-tint)" />
          <rect x="71" y="46" width="28" height="8" rx="2.5" fill="var(--diag-tint)" />
          <line x1="71" y1="60" x2="109" y2="60" stroke="var(--diag-border-subtle)" strokeWidth="1.2" />
          <circle cx="79" cy="64" r="2" fill="var(--pri)" />
          <circle cx="90" cy="64" r="2" fill="var(--diag-dim)" opacity="0.5" />
          <circle cx="101" cy="64" r="2" fill="var(--diag-dim)" opacity="0.5" />
        </>
      );

    case 'ai':
      return (
        <>
          <rect x="10" y="22" width="42" height="32" rx="6" fill="var(--diag-surface)" stroke="var(--diag-border)" strokeWidth="1.4" />
          <text x="31" y="41" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="8.5" fill="var(--diag-ink)">
            Spec
          </text>
          <path d="M55 38 H69" stroke="var(--sky)" strokeWidth="1.6" />
          <polygon points="71,38 66,35 66,41" fill="var(--sky)" />

          <circle cx="91" cy="38" r="17" fill="var(--diag-accent-bg)" stroke="var(--pri)" strokeWidth="1.5" strokeDasharray="3 2" />
          <text x="91" y="41" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="9.5" fontWeight="700" fill="var(--diag-accent-text)">
            AI
          </text>

          <path d="M111 38 H125" stroke="var(--green)" strokeWidth="1.6" />
          <polygon points="127,38 122,35 122,41" fill="var(--green)" />

          <rect x="129" y="22" width="41" height="32" rx="6" fill="var(--diag-surface)" stroke="var(--green)" strokeWidth="1.5" />
          <path d="M142 38 L147 43 L158 32" stroke="var(--green)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );

    case 'bughunt':
      return (
        <>
          <rect x="16" y="12" width="106" height="52" rx="7" fill="var(--diag-surface)" stroke="var(--diag-border)" strokeWidth="1.4" />
          <line x1="26" y1="24" x2="72" y2="24" stroke="var(--diag-dim)" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
          <rect x="22" y="31" width="94" height="13" rx="3" fill="var(--diag-accent-bg)" />
          <line x1="26" y1="37.5" x2="96" y2="37.5" stroke="var(--pri)" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="26" y1="52" x2="84" y2="52" stroke="var(--green)" strokeWidth="2" strokeLinecap="round" />

          <circle cx="142" cy="34" r="14" fill="var(--diag-surface)" stroke="var(--sky)" strokeWidth="2" />
          <line x1="152" y1="44" x2="164" y2="56" stroke="var(--sky)" strokeWidth="3" strokeLinecap="round" />
          <path d="M137 34 L141 38 L148 30" stroke="var(--green)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );

    case 'projects':
      return (
        <>
          <rect x="34" y="10" width="112" height="16" rx="4.5" fill="var(--diag-accent-bg)" stroke="var(--pri)" strokeWidth="1.4" />
          <text x="90" y="21" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="8.5" fontWeight="700" fill="var(--diag-accent-text)">
            UI · Interactive App
          </text>
          <rect x="42" y="31" width="96" height="15" rx="4.5" fill="var(--diag-tint)" stroke="var(--sky)" strokeWidth="1.3" />
          <text x="90" y="41.5" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="8" fill="var(--diag-ink)">
            Logic · API Routes
          </text>
          <rect x="50" y="51" width="80" height="15" rx="4.5" fill="var(--diag-surface)" stroke="var(--green)" strokeWidth="1.3" />
          <text x="90" y="61.5" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="8" fill="var(--diag-green-text)">
            Data · Storage
          </text>
        </>
      );
  }
}
