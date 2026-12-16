import { signOut } from '../../services/rehomeAuth';
import RecoveryForm from './components/RecoveryForm';
import RoomIllustration from './components/RoomIllustration';
import React, { useEffect, useRef, useState } from 'react';
import WelcomeStudents from './components/WelcomeStudents';
import GuestForm from './components/GuestForm';
import ProfilePanel from './components/ProfilePanel';
import './auth.css';

export default function AuthPage({ client, marketplaceLinks }) {
  const [user, setUser] = useState(undefined);
  const [recovery, setRecovery] = useState(null);
  const guest = useRef(null);
  const [leaving, setLeaving] = useState(false);
  const [headerError, setHeaderError] = useState('');
  const [locked, setLocked] = useState(false);
  async function headerAction() {
    setHeaderError('');
    if (user) {
      setLeaving(true);
      try { await signOut(client); }
      catch { setHeaderError('Could not sign out. Please try again.'); }
      finally { setLeaving(false); }
    } else {
      setRecovery(null);
      requestAnimationFrame(() => guest.current?.openLogin());
    }
  }
  useEffect(() => {
    setUser(undefined);
    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session) setRecovery(prev => ({ email: prev?.email || session.user.email, authorized: true }));
      if (event === "SIGNED_OUT") setRecovery(null);
      const next = session?.user ?? null;
      setHeaderError('');
      setLocked(false);
      if (event === 'USER_UPDATED') { setUser(next); return; }
      // Token refreshes should not reset an open profile form.
      setUser(previous => previous?.id === next?.id && previous !== undefined ? previous : next);
    });
    return () => subscription.unsubscribe();
  }, [client]);
  return <div className="rehome-auth">
    <header><b><i aria-hidden="true">⌂</i>Tokyo Re:Home</b>{user === undefined ? <span className="status">Loading…</span> :
      <button type="button" className="header-action" disabled={leaving || locked} onClick={headerAction}>
        {leaving ? 'Signing out…' : user ? 'Sign out' : 'Sign in'}
      </button>}</header>
    {headerError && <p className="auth-feedback" role="alert">{headerError}</p>}
    <main className={user && !recovery ? "account-layout" : undefined}><aside><h1><span>rehome</span> <em>redream</em></h1>
      <p>Looking out for you as you study abroad.</p><RoomIllustration /></aside>
      <article className={user ? 'welcomed' : ''}><WelcomeStudents />
        {user === undefined ? <p role="status">Loading account…</p> :
          recovery ? <RecoveryForm client={client} initialEmail={recovery.email} authorized={recovery.authorized} onClose={() => setRecovery(null)} /> :
          user ? <ProfilePanel lockHeader={setLocked} key={user.id} client={client} user={user} marketplaceLinks={marketplaceLinks} /> : <GuestForm ref={guest} lockHeader={setLocked} client={client} recover={email => setRecovery({ email, authorized: false })} />}
      </article></main><footer>ReHome furniture marketplace</footer>
  </div>;
}
