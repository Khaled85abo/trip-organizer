'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  Backpack,
  CloudCheck,
  ExternalLink,
  FileText,
  Gift,
  Pencil,
  Pin,
  Plane,
  Plus,
  QrCode,
  ShieldCheck,
  Ticket,
  Trash2,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react';
import { useLocale, useNow, useTranslations } from 'next-intl';
import { useMemo, useState, type ReactNode } from 'react';
import QRCodeLib from 'qrcode';
import { documentKinds, pickText, type DocumentKind } from '@trip-organizer/shared';
import { ModuleArt } from '@/components/art/ModuleArt';
import { UploadButton } from '@/components/files/UploadButton';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field, Select, TextArea, TextInput } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { Skeleton } from '@/components/ui/Skeleton';
import { cx } from '@/lib/cx';
import { useFileUrls, type FileUrl } from '@/lib/files/urls';
import { inKeepWindow, keepDocument } from '@/lib/offline/keep';
import { setPinned, usePins } from '@/lib/offline/pins';
import { cloud, errorKey } from '@/lib/parse/cloud';
import { documentsKey, useDocuments, type DocumentItem } from '@/lib/parse/media';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { useTimeline, type Timeline } from '@/lib/parse/timeline';
import { useConnection } from '@/lib/pwa/connection';
import { useScreenAwake } from '@/lib/pwa/screenAwake';

/** Fixed tile colours per kind, like the fact icons: the label carries the meaning. */
const kindStyle: Record<DocumentKind, { Icon: LucideIcon; tile: string }> = {
  ticket: { Icon: Ticket, tile: 'bg-[#FFE4EE] text-[#B4235A]' },
  boarding_pass: { Icon: Plane, tile: 'bg-[#E4EEFF] text-[#1F5FD6]' },
  voucher: { Icon: Gift, tile: 'bg-[#FFF0DC] text-[#9A4A00]' },
  insurance: { Icon: ShieldCheck, tile: 'bg-[#E3F7EE] text-[#0E7A5A]' },
  menu: { Icon: UtensilsCrossed, tile: 'bg-[#FFF0DC] text-[#9A4A00]' },
  packing: { Icon: Backpack, tile: 'bg-[#F1E9FF] text-[#6B3FC4]' },
  other: { Icon: FileText, tile: 'bg-[#E9ECF8] text-[#3A4570]' },
};

/**
 * The documents vault (docs/04-features.md#documents-vault-p3): tickets,
 * boarding passes, vouchers, insurance and the packing list. Members keep
 * their own documents here; organizers add documents for the group and for
 * anyone. Codes show as a large QR code on white, so they scan at any
 * screen brightness.
 */
export function DocumentsVault({ tripId }: { tripId: string }) {
  const t = useTranslations('documents');
  const { data: timeline } = useTimeline(tripId);
  const { data: docs, isPending } = useDocuments(tripId);
  const [editing, setEditing] = useState<DocumentItem | 'new' | null>(null);
  const [qr, setQr] = useState<DocumentItem | null>(null);

  if (isPending || !timeline) return <Skeleton className="h-96 rounded-card" />;
  const me = timeline.me;
  const all = docs ?? [];
  const mine = all.filter((d) => d.memberId === me.memberId);
  const group = all.filter((d) => !d.memberId);
  const others = all.filter((d) => d.memberId && d.memberId !== me.memberId);
  const nameOf = new Map(timeline.roster.map((m) => [m.id, m.displayName]));
  const canManage = (d: DocumentItem) =>
    me.isOrganizer || (d.memberId === me.memberId && d.createdById === me.memberId);

  const list = (items: DocumentItem[]) => (
    <ul className="flex flex-col gap-2.5">
      {items.map((d) => (
        <DocumentRow
          key={d.id}
          doc={d}
          timeline={timeline}
          owner={d.memberId && d.memberId !== me.memberId ? (nameOf.get(d.memberId) ?? null) : null}
          onQr={() => setQr(d)}
          onEdit={canManage(d) ? () => setEditing(d) : undefined}
        />
      ))}
    </ul>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-3xl font-extrabold">{t('title')}</h2>
          <p className="text-text-muted">{t('body')}</p>
        </div>
        <Button onClick={() => setEditing('new')}>
          <Plus aria-hidden className="size-4" />
          {t('add')}
        </Button>
      </div>

      {!all.length ? (
        <EmptyState
          illustration={<ModuleArt kind="folder" />}
          tone="sky"
          title={t('emptyTitle')}
          body={me.isOrganizer ? t('emptyOrganizer') : t('emptyMember')}
        />
      ) : (
        <>
          <Section title={t('yours')} empty={t('noneYours')}>
            {mine.length ? list(mine) : null}
          </Section>
          <Section title={t('group')} empty={t('noneGroup')}>
            {group.length ? list(group) : null}
          </Section>
          {me.isOrganizer && others.length ? (
            <Section title={t('members')}>{list(others)}</Section>
          ) : null}
        </>
      )}

      {editing ? (
        <DocumentForm
          key={editing === 'new' ? 'new' : editing.id}
          tripId={tripId}
          timeline={timeline}
          doc={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {qr?.qrPayload ? <QrDialog doc={qr} onClose={() => setQr(null)} /> : null}
    </div>
  );
}

/**
 * A ticket's code, large, black on white, with its text to read out. The
 * screen stays on while it is open (a browser cannot raise its brightness).
 */
export function QrDialog({ doc, onClose }: { doc: DocumentItem; onClose: () => void }) {
  const t = useTranslations('documents');
  useScreenAwake(true);
  if (!doc.qrPayload) return null;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={doc.title} closeLabel={t('close')}>
      <div className="flex flex-col items-center gap-3 rounded-control bg-[#FFFFFF] p-5 text-[#000000]">
        <QrCodeSvg payload={doc.qrPayload} label={t('qrLabel', { title: doc.title })} />
        <p className="select-all break-all text-center font-mono text-lg font-bold">
          {doc.qrPayload}
        </p>
      </div>
      <p className="mt-3 text-center text-sm text-text-muted">{t('qrHint')}</p>
    </Dialog>
  );
}

/**
 * A kept document opened without a connection: in the app, not a new tab,
 * which an installed app opens outside itself, away from its kept copy
 * (docs/plans/offline.md, step 4). A picture as it is; a PDF in a frame.
 */
function KeptFileViewer({
  doc,
  file,
  onClose,
}: {
  doc: DocumentItem;
  file: FileUrl;
  onClose: () => void;
}) {
  const t = useTranslations('documents');
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={doc.title}
      closeLabel={t('close')}
      size="xl"
    >
      {file.contentType === 'application/pdf' ? (
        <iframe
          src={file.url}
          title={doc.title}
          className="h-[70dvh] w-full rounded-control bg-[#FFFFFF]"
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- the kept copy of the member's own file
        <img
          src={file.url}
          alt={doc.title}
          className="mx-auto max-h-[70dvh] w-auto rounded-control"
        />
      )}
    </Dialog>
  );
}

function Section({
  title,
  empty,
  children,
}: {
  title: string;
  empty?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="px-1 text-xs font-bold uppercase tracking-wider text-text-muted">{title}</h3>
      {children ?? (empty ? <p className="px-1 text-sm text-text-muted">{empty}</p> : null)}
    </section>
  );
}

export function DocumentRow({
  doc,
  timeline,
  owner,
  onQr,
  onEdit,
}: {
  doc: DocumentItem;
  timeline: Timeline;
  owner: string | null;
  onQr: () => void;
  onEdit?: () => void;
}) {
  const t = useTranslations('documents');
  const locale = useLocale();
  const { userId } = useParseSession();
  const pins = usePins(userId);
  const now = useNow({ updateInterval: 60_000 });
  const { online } = useConnection();
  const [viewing, setViewing] = useState(false);
  const { data: urls } = useFileUrls('Document', doc.file ? doc.id : null, 'full');
  const { Icon, tile } = kindStyle[doc.kind] ?? kindStyle.other;
  const activity = doc.activityId
    ? timeline.activities.find((a) => a.id === doc.activityId)
    : undefined;
  const file = urls?.[0];
  const url = file?.url;
  // The member's own and the group's documents can stay on the phone (docs/plans/offline.md, D3).
  const keepable =
    (!doc.memberId || doc.memberId === timeline.me.memberId) && Boolean(doc.file || doc.qrPayload);
  const pinned = pins.has(doc.id);
  const available =
    keepable && inKeepWindow(timeline.trip, now) && keepDocument(doc, timeline, now, pins);
  return (
    <li className="card flex items-center gap-3 p-3 sm:p-4">
      <span
        aria-hidden
        className={cx('grid size-12 shrink-0 place-items-center rounded-control', tile)}
      >
        <Icon className="size-6" strokeWidth={2.1} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold text-text">{doc.title}</p>
        <p className="truncate text-sm text-text-muted">
          {[t(`kinds.${doc.kind}`), owner, activity ? pickText(activity.title, locale) : null]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {doc.note ? <p className="mt-0.5 line-clamp-2 text-sm">{doc.note}</p> : null}
        {available ? (
          <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-text-muted">
            <CloudCheck aria-hidden className="size-3.5 text-success" strokeWidth={2.4} />
            {t('availableOffline')}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {doc.qrPayload ? (
          <IconButton
            label={t('showCode', { title: doc.title })}
            icon={<QrCode className="size-5" />}
            onClick={onQr}
          />
        ) : null}
        {keepable ? (
          <IconButton
            label={t('keepOffline', { title: doc.title })}
            aria-pressed={pinned}
            icon={<Pin className={cx('size-5', pinned && 'fill-current')} />}
            onClick={() => setPinned(userId, doc.id, !pinned)}
            className={pinned ? 'text-primary' : undefined}
          />
        ) : null}
        {file && !online ? (
          <IconButton
            label={t('openFile', { title: doc.title })}
            icon={<ExternalLink className="size-5" />}
            onClick={() => setViewing(true)}
          />
        ) : url ? (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t('openFile', { title: doc.title })}
            title={t('openFile', { title: doc.title })}
            className="inline-flex size-11 items-center justify-center rounded-pill text-text hover:bg-text/8"
          >
            <ExternalLink aria-hidden className="size-5" />
          </a>
        ) : null}
        {onEdit ? (
          <IconButton
            label={t('edit', { title: doc.title })}
            icon={<Pencil className="size-5" />}
            onClick={onEdit}
          />
        ) : null}
      </div>
      {viewing && file ? (
        <KeptFileViewer doc={doc} file={file} onClose={() => setViewing(false)} />
      ) : null}
    </li>
  );
}

/** A QR code as plain SVG squares: no images, no injected markup, sharp at any size. */
export function QrCodeSvg({ payload, label }: { payload: string; label: string }) {
  const path = useMemo(() => {
    const { modules } = QRCodeLib.create(payload, { errorCorrectionLevel: 'M' });
    const parts: string[] = [];
    for (let y = 0; y < modules.size; y++)
      for (let x = 0; x < modules.size; x++)
        if (modules.get(y, x)) parts.push(`M${x + 2} ${y + 2}h1v1h-1z`);
    return { d: parts.join(''), size: modules.size + 4 };
  }, [payload]);
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${path.size} ${path.size}`}
      className="aspect-square w-full max-w-72"
      shapeRendering="crispEdges"
    >
      <rect width={path.size} height={path.size} fill="#FFFFFF" />
      <path d={path.d} fill="#000000" />
    </svg>
  );
}

export function DocumentForm({
  tripId,
  timeline,
  doc,
  onClose,
  preset,
}: {
  tripId: string;
  timeline: Timeline;
  doc: DocumentItem | null;
  onClose: () => void;
  /** For a new document: whose it is, the event it belongs to, its kind and title. */
  preset?: { memberId?: string; activityId?: string; kind?: DocumentKind; title?: string };
}) {
  const t = useTranslations('documents');
  const tc = useTranslations('common');
  const tr = useTranslations();
  const locale = useLocale();
  const { sessionToken } = useParseSession();
  const queryClient = useQueryClient();
  const me = timeline.me;
  const [kind, setKind] = useState<DocumentKind>(doc?.kind ?? preset?.kind ?? 'ticket');
  const [title, setTitle] = useState(doc?.title ?? preset?.title ?? '');
  const [note, setNote] = useState(doc?.note ?? '');
  const [qrPayload, setQrPayload] = useState(doc?.qrPayload ?? '');
  const [activityId, setActivityId] = useState(doc?.activityId ?? preset?.activityId ?? '');
  // Whose document: 'group', or a member id. Members only ever file their own.
  const [owner, setOwner] = useState(
    doc ? (doc.memberId ?? 'group') : (preset?.memberId ?? me.memberId),
  );
  const [upload, setUpload] = useState<{ uploadId: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (name: string, params: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await cloud(name, params, sessionToken);
      await queryClient.invalidateQueries({ queryKey: documentsKey(tripId) });
      onClose();
    } catch (err) {
      setError(tr(errorKey(err) as 'errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    if (!title.trim()) return setError(t('needTitle'));
    if (!doc && !upload && !qrPayload.trim()) return setError(t('needFileOrCode'));
    void run('saveDocument', {
      tripId,
      ...(doc ? { documentId: doc.id } : {}),
      ...(owner === 'group' ? {} : { memberId: owner }),
      kind,
      title: title.trim(),
      note: note.trim(),
      qrPayload: qrPayload.trim(),
      activityId: activityId || null,
      ...(upload ? { uploadId: upload.uploadId } : {}),
    });
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={doc ? t('editTitle') : t('addTitle')}
      closeLabel={tc('close')}
      footer={
        <>
          {doc ? (
            confirmDelete ? (
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => void run('deleteDocument', { documentId: doc.id })}
              >
                <Trash2 aria-hidden className="size-4" />
                {t('confirmDelete')}
              </Button>
            ) : (
              <Button
                variant="ghost"
                disabled={busy}
                className="me-auto"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 aria-hidden className="size-4" />
                {tc('delete')}
              </Button>
            )
          ) : null}
          <Button variant="secondary" onClick={onClose}>
            {tc('cancel')}
          </Button>
          <Button disabled={busy} onClick={save}>
            {busy ? tc('saving') : tc('save')}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label={t('kind')}>
          <Select value={kind} onChange={(e) => setKind(e.target.value as DocumentKind)}>
            {documentKinds.map((k) => (
              <option key={k} value={k}>
                {t(`kinds.${k}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('name')}>
          <TextInput value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        {me.isOrganizer ? (
          <Field label={t('for')}>
            <Select value={owner} onChange={(e) => setOwner(e.target.value)}>
              <option value={me.memberId}>{t('forMe')}</option>
              <option value="group">{t('forGroup')}</option>
              {timeline.roster
                .filter((m) => m.id !== me.memberId)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName}
                  </option>
                ))}
            </Select>
          </Field>
        ) : null}
        <Field label={t('activity')} optional optionalLabel={tc('optional')}>
          <Select value={activityId} onChange={(e) => setActivityId(e.target.value)}>
            <option value="">{t('noActivity')}</option>
            {timeline.activities.map((a) => (
              <option key={a.id} value={a.id}>
                {pickText(a.title, locale)}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t('file')}</span>
          <UploadButton
            tripId={tripId}
            purpose="document"
            label={upload ? t('replaceFile') : doc?.file ? t('replaceFile') : t('chooseFile')}
            onUploaded={({ uploadId }, file) => setUpload({ uploadId, name: file.name })}
          />
          {upload ? (
            <p className="text-sm text-text-muted">{t('fileReady', { name: upload.name })}</p>
          ) : null}
        </div>
        <Field label={t('code')} hint={t('codeHint')} optional optionalLabel={tc('optional')}>
          <TextInput
            value={qrPayload}
            maxLength={1000}
            onChange={(e) => setQrPayload(e.target.value)}
          />
        </Field>
        <Field label={t('note')} optional optionalLabel={tc('optional')}>
          <TextArea value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {error ? <Notice tone="danger">{error}</Notice> : null}
      </form>
    </Dialog>
  );
}
