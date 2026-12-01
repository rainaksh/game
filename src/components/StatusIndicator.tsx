import {CheckCircle2, Clock, ShieldBan, XCircle} from 'lucide-react';
import {MemberStatus} from '../types.ts';

const STATUS_CONFIG: Record<
  MemberStatus,
  {label: string; className: string; Icon: typeof CheckCircle2}
> = {
  approved: {
    label: 'Approved',
    className: 'text-emerald-700',
    Icon: CheckCircle2,
  },
  pending: {
    label: 'Pending Review',
    className: 'text-amber-700',
    Icon: Clock,
  },
  rejected: {
    label: 'Rejected',
    className: 'text-rose-700',
    Icon: XCircle,
  },
  banned: {
    label: 'Banned',
    className: 'text-red-800 font-semibold',
    Icon: ShieldBan,
  },
};

export function StatusIndicator({status}: {status: MemberStatus}) {
  const {label, className, Icon} = STATUS_CONFIG[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap ${className}`}>
      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
