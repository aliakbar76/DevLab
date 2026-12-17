'use client';

import { formatNumber } from '@devlab/i18n';
import { Avatar, cn } from '@devlab/ui';
import { useLocale } from '@/lib/locale';

type Person = {
  id: string;
  name: string;
};

export function MemberAvatars({
  members,
  total,
  max = 4,
}: {
  members: Person[];
  total?: number;
  max?: number;
}) {
  const { locale } = useLocale();
  const visible = members.slice(0, max);
  const extra = Math.max(0, (total ?? members.length) - visible.length);
  if (visible.length === 0 && extra === 0) return null;

  return (
    <div className="flex items-center">
      {visible.map((member, index) => (
        <Avatar
          key={member.id}
          name={member.name}
          size="sm"
          className={cn(index > 0 && '-ms-2 ring-2 ring-card')}
        />
      ))}
      {extra > 0 ? (
        <span className="-ms-2 inline-flex size-7 items-center justify-center rounded-full bg-muted text-[length:var(--text-support)] font-semibold text-muted-foreground ring-2 ring-card">
          +{formatNumber(extra, locale)}
        </span>
      ) : null}
    </div>
  );
}
