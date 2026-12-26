import type { Permission } from "@cic/contracts";
import { releaseNotes, visibleReleaseNotes } from "./release-notes";
import { useReadNotes } from "./use-read-notes";
import { WhatsNewPopover } from "./WhatsNewPopover";

type Props = { accountId: string; permissions: readonly Permission[] };

export function WhatsNew(props: Props) {
  return <AccountUpdates key={props.accountId} {...props} />;
}

function AccountUpdates({ accountId, permissions }: Props) {
  const { read, markRead } = useReadNotes(accountId);
  const notes = visibleReleaseNotes(releaseNotes, permissions).map((note) => ({
    ...note,
    unread: !read.has(note.id),
  }));

  return (
    <WhatsNewPopover notes={notes} onMarkAllRead={() => markRead(notes.map((note) => note.id))} />
  );
}
