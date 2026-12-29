import { ArrowRight } from 'lucide-react';
import { Bubble } from '@/components/art/Bubble';
import { artTone } from '@/components/art/kinds';
import { ModuleArt } from '@/components/art/ModuleArt';
import { Link } from '@/i18n/navigation';
import { topicHref, type GuideTopic } from '@/lib/guide/topics';

/** A topic as a card: its picture, its title and what it answers. */
export function TopicLink({
  topic,
  title,
  body,
}: {
  topic: GuideTopic;
  title: string;
  body: string;
}) {
  return (
    <Link
      href={topicHref(topic)}
      className="card group flex h-full items-center gap-4 p-4 hover:shadow-raised"
    >
      <Bubble tone={artTone(topic.art)} className="size-12 shrink-0">
        <ModuleArt kind={topic.art} />
      </Bubble>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-extrabold leading-snug text-text">{title}</span>
        <span className="text-sm leading-snug text-text-muted">{body}</span>
      </span>
      <ArrowRight
        aria-hidden
        className="size-5 shrink-0 text-primary transition-transform group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1"
      />
    </Link>
  );
}
