'use client';

import { useTranslations } from 'next-intl';
import { AppIcon } from '@/components/icons/AppIcon';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { useAppPathname } from '@/lib/navigation/place';
import { chatUnreadTotal, useChatInbox } from '@/lib/parse/chat';

/**
 * The trip's chat, one tap away beside the bell (docs/04-features.md#chat-p3):
 * the speech bubble carries the number of unread messages, and moves while
 * there are any, as the bell does with its news.
 */
export function ChatButton({ tripId, className }: { tripId: string; className?: string }) {
  const t = useTranslations('chat');
  const pathname = useAppPathname();
  const { data } = useChatInbox(tripId);
  const unread = chatUnreadTotal(data);
  const href = `/trips/${tripId}/chat`;
  return (
    <Link
      href={href}
      aria-label={unread ? t('unreadLabel', { count: unread }) : t('title')}
      aria-current={pathname.startsWith(href) ? 'page' : undefined}
      title={t('title')}
      className={cx(
        'relative inline-flex size-11 shrink-0 items-center justify-center rounded-pill',
        className,
      )}
    >
      <AppIcon
        name="support"
        size="sm"
        state={unread ? 'attention' : 'default'}
        count={unread || undefined}
        live={unread > 0}
      />
    </Link>
  );
}
