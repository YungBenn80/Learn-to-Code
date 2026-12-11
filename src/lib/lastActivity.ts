import type { TabId } from '../types/course';

export const LAST_ACTIVITY_STORAGE_KEY = 'learn_to_code_last_activity_v1';
export const LAST_ACTIVITY_EVENT = 'learn-to-code-last-activity-updated';

export type SecurityLabStage =
  | 'hub'
  | 'audit'
  | 'simulation'
  | 'zerotrust'
  | 'ddos'
  | 'webhook'
  | 'redis-tokens';

export type LastActivityKind =
  | 'lesson'
  | 'security-quiz'
  | 'security-zeroday'
  | 'security-zerotrust'
  | 'security-ddos'
  | 'security-webhook'
  | 'security-redis'
  | 'api-playground'
  | 'sandbox'
  | 'review';

export interface LastActivityRecord {
  kind: LastActivityKind;
  tab: TabId;
  title: string;
  subtitle: string;
  contextLabel: string;
  lessonId?: string;
  stepIndex?: number;
  totalSteps?: number;
  securityStage?: SecurityLabStage;
  updatedAt: number;
}

export function loadLastActivity(): LastActivityRecord | null {
  try {
    const raw = localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastActivityRecord>;
    if (!parsed || typeof parsed.title !== 'string' || typeof parsed.tab !== 'string') {
      return null;
    }
    return {
      kind: (parsed.kind as LastActivityKind) || 'lesson',
      tab: parsed.tab as TabId,
      title: parsed.title,
      subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle : '',
      contextLabel: typeof parsed.contextLabel === 'string' ? parsed.contextLabel : 'Recent session',
      lessonId: typeof parsed.lessonId === 'string' ? parsed.lessonId : undefined,
      stepIndex: typeof parsed.stepIndex === 'number' ? parsed.stepIndex : undefined,
      totalSteps: typeof parsed.totalSteps === 'number' ? parsed.totalSteps : undefined,
      securityStage: parsed.securityStage as SecurityLabStage | undefined,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveLastActivity(record: Omit<LastActivityRecord, 'updatedAt'>): void {
  try {
    const full: LastActivityRecord = {
      ...record,
      updatedAt: Date.now(),
    };
    localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, JSON.stringify(full));
    window.dispatchEvent(new Event(LAST_ACTIVITY_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 45) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  return `${weeks}w ago`;
}
