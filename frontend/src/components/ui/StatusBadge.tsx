import { RequirementStatus, QuestionPriority } from '@/types';
import clsx from 'clsx';

interface StatusBadgeProps {
  status: RequirementStatus;
  size?: 'sm' | 'md';
}

const STATUS_LABELS: Record<RequirementStatus, string> = {
  confirmed: 'Confirmed',
  unclear: 'Unclear',
  conflict: 'Conflict',
  missing: 'Missing',
};

const STATUS_CLASSES: Record<RequirementStatus, string> = {
  confirmed: 'bg-confirmed-container text-confirmed-on-container',
  unclear: 'bg-unclear-container text-unclear-on-container',
  conflict: 'bg-conflict-container text-conflict-on-container',
  missing: 'bg-missing-container text-missing-on-container',
};

export function StatusBadge({ status, size = 'md' }: StatusBadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-full font-medium',
        STATUS_CLASSES[status],
        size === 'sm' ? 'px-2 py-0.5 text-label-sm' : 'px-2.5 py-1 text-label-md'
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

interface PriorityBadgeProps {
  priority: QuestionPriority;
  size?: 'sm' | 'md';
}

const PRIORITY_CLASSES: Record<QuestionPriority, string> = {
  blocker: 'bg-conflict-container text-conflict-on-container',
  important: 'bg-unclear-container text-unclear-on-container',
  optional: 'bg-missing-container text-missing-on-container',
};

const PRIORITY_LABELS: Record<QuestionPriority, string> = {
  blocker: 'Blocker',
  important: 'Important',
  optional: 'Optional',
};

export function PriorityBadge({ priority, size = 'md' }: PriorityBadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-full font-medium',
        PRIORITY_CLASSES[priority],
        size === 'sm' ? 'px-2 py-0.5 text-label-sm' : 'px-2.5 py-1 text-label-md'
      )}
    >
      {PRIORITY_LABELS[priority]}
    </span>
  );
}
