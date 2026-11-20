'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCheck, ChevronLeft, Megaphone } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface Announcement {
  id: string;
  title: string;
  body: string;
  createdAt?: string;
}

interface Notification {
  id: string;
  title: string;
  body: string;
  linkUrl: string | null;
  readAt: string | null;
  createdAt: string;
}

/** 2026-10-31 11:58:40, the way the rest of this screen's reference prints a time. */
function stamp(iso?: string): string | null {
  if (!iso) return null;
  const at = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(
    at.getHours(),
  )}:${pad(at.getMinutes())}:${pad(at.getSeconds())}`;
}

export default function NotificationsPage() {
  const router = useRouter();
  const { player } = useAuth();
  const [announcements, setAnnouncements] = useState<Announcement[] | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);

  const load = useCallback(async () => {
    const [platform, mine] = await Promise.all([
      api<Announcement[]>('/content/announcements').catch(() => []),
      player ? api<Notification[]>('/notifications?take=50').catch(() => []) : Promise.resolve([]),
    ]);
    setAnnouncements(platform);
    setNotifications(mine);
  }, [player]);

  useEffect(() => {
    void load();
  }, [load]);

  const unread = notifications.filter((item) => item.readAt === null).length;

  async function markAllRead() {
    await api('/notifications/read-all', { method: 'POST' }).catch(() => undefined);
    await load();
  }

  const empty = (announcements?.length ?? 0) === 0 && notifications.length === 0;

  return (
    <div className="bare min-h-dvh">
      <div className="sticky top-0 z-10 flex items-center justify-between bg-surface-raised px-2 py-3 shadow-[0_1px_0_rgb(var(--line))]">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Go back"
          className="grid h-9 w-9 place-items-center text-ink"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
        <h1 className="text-lg font-bold">Notification</h1>
        {player && unread > 0 ? (
          <button
            type="button"
            onClick={() => void markAllRead()}
            aria-label="Mark all as read"
            className="grid h-9 w-9 place-items-center text-brand"
          >
            <CheckCheck className="h-6 w-6" />
          </button>
        ) : (
          <span className="h-9 w-9" aria-hidden />
        )}
      </div>

      <div className="space-y-3 px-4 pb-10 pt-4">
        {announcements === null ? (
          <>
            <div className="skeleton h-28 rounded-xl" />
            <div className="skeleton h-28 rounded-xl" />
          </>
        ) : null}

        {notifications.map((item) => (
          <Card
            key={item.id}
            title={item.title}
            body={item.body}
            at={item.createdAt}
            unread={item.readAt === null}
          />
        ))}

        {announcements?.map((item) => (
          <Card key={item.id} title={item.title} body={item.body} at={item.createdAt} />
        ))}

        {announcements !== null && empty ? (
          <div className="rounded-xl bg-surface-raised p-8 text-center">
            <Megaphone className="mx-auto h-10 w-10 text-ink-muted/60" />
            <p className="mt-3 text-sm text-ink-muted">
              Nothing to read yet. Announcements and anything about your account land here.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Card({
  title,
  body,
  at,
  unread,
}: {
  title: string;
  body: string;
  at?: string;
  unread?: boolean;
}) {
  return (
    <article className="rounded-xl bg-surface-raised p-4">
      <h2 className="flex items-start gap-2.5 text-[17px] font-bold leading-snug">
        <Megaphone className="mt-0.5 h-6 w-6 shrink-0 -scale-x-100 text-brand" />
        <span className="min-w-0 flex-1">{title}</span>
        {unread ? (
          <span aria-label="Unread" className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand" />
        ) : null}
      </h2>
      <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-ink-muted">{body}</p>
      {stamp(at) ? <p className="mt-3 text-[13px] text-ink-muted/80">{stamp(at)}</p> : null}
    </article>
  );
}
