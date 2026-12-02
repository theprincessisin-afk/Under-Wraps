import { useState } from 'react';
import { Bell } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { invitationState, listAccessRequests, listCircles, listInvitations } from '../services/collaboration';
import { countFamilyRequests, listConnections } from '../services/peopleSharing';
import type { SharingEntry } from '../types/sharingLinks';
import { nextAnnualDate } from '../types/planning';

export function NoticeCenter({ openSharing, openPeople, openConnections }: { openSharing: (entry: SharingEntry) => void; openPeople: () => void; openConnections: () => void }) {
  const { firebaseUser, profile, people } = useApp();
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState<{ invites: number; requests: number; links: number; connections: number; families: number } | null>(null);
  const [error, setError] = useState(false);

  const show = async () => {
    if (open) { setOpen(false); return; }
    const uid = firebaseUser?.uid;
    if (!uid) return;
    setOpen(true);
    setCounts(null);
    setError(false);
    try {
      const settings = profile?.notificationSettings;
      const [invites, circles, connections, families] = await Promise.all([
        settings?.invitations !== false || settings?.placeholderRegistered !== false
          ? listInvitations(uid) : Promise.resolve({ sent: [], received: [] }),
        settings?.accessRequests !== false ? listCircles(uid) : Promise.resolve([]),
        listConnections(),
        countFamilyRequests().catch(() => 0),
      ]);
      const owned = await Promise.all(circles.filter((circle) => circle.createdByUid === uid)
        .map((circle) => listAccessRequests(uid, circle)));
      setCounts({
        invites: settings?.invitations === false ? 0 : invites.received.filter((invite) => invitationState(invite) === 'awaiting acceptance').length,
        links: settings?.placeholderRegistered === false ? 0 : invites.sent.filter((invite) => invite.inviteType === 'register'
          && invite.status === 'accepted' && people.some((person) => person.id === invite.placeholderPersonId && person.profileType === 'placeholder')).length,
        families,
        connections: connections.filter((link) => link.status === 'requested' && link.issuer === uid).length,
        requests: owned.reduce((total, circle) => total + circle.length, 0),
      });
    } catch { setError(true); }
  };

  const now = new Date();
  const nextWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7);
  const birthdays = profile?.notificationSettings?.birthdays === false ? 0 : people.filter((person) => {
    if (person.archived || !person.onRadar || !person.birthday) return false;
    const day = nextAnnualDate(person.birthday, now);
    if (!day) return false;
    const [year, month, date] = day.split('-').map(Number);
    return new Date(year, month - 1, date) <= nextWeek;
  }).length;

  return <div className="relative">
    <button type="button" aria-expanded={open} aria-label="Notifications" onClick={() => void show()}
      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-[var(--uw-text)]">
      <Bell className="size-4" /><span className="hidden sm:inline">Notifications</span>
    </button>
    {open && <div className="absolute right-0 top-full z-40 mt-2 w-56 rounded-xl border border-[var(--uw-border)] bg-[var(--uw-surface)] p-3 text-sm shadow-lg">
      <h2 className="font-bold">Notifications</h2>
      {error ? <p role="status">Could not load all updates.</p> : !counts ? <p role="status">Checking for updates…</p> : <>
        {counts.invites > 0 && <button type="button" className="block min-h-10 text-left underline" onClick={() => {
          setOpen(false); openSharing({ kind: 'invitations' });
        }}>Review {counts.invites} pending {counts.invites === 1 ? 'invitation' : 'invitations'}</button>}
        {counts.requests > 0 && <button type="button" className="block min-h-10 text-left underline" onClick={() => {
          setOpen(false); openSharing({ kind: 'circles' });
        }}>Review {counts.requests} access {counts.requests === 1 ? 'request' : 'requests'}</button>}
        {counts.links > 0 && <button type="button" className="block min-h-10 text-left underline" onClick={() => {
          setOpen(false); openSharing({ kind: 'invitations' });
        }}>Finish {counts.links} account {counts.links === 1 ? 'link' : 'links'}</button>}
        {counts.connections > 0 && <button type="button" className="block min-h-10 text-left underline" onClick={() => {
          setOpen(false); openConnections();
        }}>Review {counts.connections} account requests</button>}
        {counts.families > 0 && <button type="button" className="block min-h-10 text-left underline" onClick={() => {
          setOpen(false); openConnections();
        }}>Review {counts.families} family requests</button>}
        {birthdays > 0 && <button type="button" className="block min-h-10 text-left underline" onClick={() => {
          setOpen(false); openPeople();
        }}>{birthdays} {birthdays === 1 ? 'birthday' : 'birthdays'} this week</button>}
        {!counts.invites && !counts.requests && !counts.links && !counts.connections && !counts.families && !birthdays && <p>You’re up to date.</p>}
      </>}
    </div>}
  </div>;
}
