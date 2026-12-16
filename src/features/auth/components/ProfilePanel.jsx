import { defaultAvatar } from '../avatar';
import RecoveryForm from './RecoveryForm';
import AccountForm from './AccountForm';
import StudentVerification from './StudentVerification';
import React, { useEffect, useState } from 'react';
import { loadProfile, saveProfile, signOut } from '../../../services/rehomeAuth';
import PersonalFields from './PersonalFields';

export default function ProfilePanel({ lockHeader, client, user, marketplaceLinks = {} }) {
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(null);
  const [view, setView] = useState('overview');
  const [verified, setVerified] = useState(false);
  const [attempt, retry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [notice, report] = useState('');
  useEffect(() => {
    lockHeader?.(busy || reading);
    return () => lockHeader?.(false);
  }, [busy, reading, lockHeader]);
  useEffect(() => {
    let active = true;
    setFailed(false); report('Loading profile…');
    loadProfile(client, user).then(data => {
      if (active) { setVerified(data.verified); setSaved(data); setForm(data); report(''); }
    }).catch(error => {
      if (active) { setFailed(true); report('Could not load your profile. ' + error.message); }
    });
    return () => { active = false; };
  }, [client, user, attempt]);
  function change(key, value) { setForm(prev => ({ ...prev, [key]: value })); }
  async function save(event) {
    event.preventDefault();
    if (busy || reading) return;
    if (!form.name.trim()) { report('Enter a display name.'); return; }
    setBusy(true);
    try { await saveProfile(client, user.id, form); setSaved({ ...form, name: form.name.trim(), bio: form.bio.trim() }); setView('overview'); report(form.privateReady ? 'Profile saved.' : 'Public profile saved.'); }
    catch (error) { report(error.message); }
    finally { setBusy(false); }
  }
  async function logout() {
    setBusy(true);
    try { await signOut(client); }
    catch (error) { report(error.message); }
    finally { setBusy(false); }
  }
  function navigate(next) {
    report('');
    if (saved) setForm({ ...saved });
    setView(next);
  }
  const targets = [['browse', 'Browse furniture'], ['listings','My listings'], ['reservations','My reservations'], ['messages','Messages']];
  return <section className="account-panel">
    <h2>My account</h2>
    <div className={verified ? "account-identity confirmed" : "account-identity"}>
      <img src={saved?.avatar || defaultAvatar(saved?.gender || 'prefer_not_to_say')} alt="" width="74" height="74" />
      <div><h3>{saved?.name || user.user_metadata?.display_name || 'My profile'}</h3>
      {saved && <div className="badge-line"><span className="student-badge">
        <span aria-hidden="true">{verified ? '✓' : '○'}</span> {verified ? 'Verified account' : 'Unverified account'}
      </span></div>}
</div>
    </div>
    {saved && !saved.privateReady && <p role="status">Private details unavailable. You can still edit your public profile. <button className="secondary" disabled={busy || reading || view === 'edit'} onClick={() => retry(i => i + 1)}>Reload from overview</button></p>}
    <nav className="account-nav" aria-label="Account">
      {[['overview','Overview'],['edit','Edit profile'],['settings','Account settings']].map(([key,label]) =>
        <button type="button" key={key} disabled={busy || reading || (key === 'edit' && !saved)}
          aria-current={view === key || (key === 'settings' && view === 'password') ? 'page' : undefined}
          onClick={() => navigate(key)}>{label}</button>)}
    </nav>
    {view === 'overview' && <>
      {saved && <section className="intro"><h4>About me</h4>
        {saved.bio ? <p>{saved.bio}</p> : <button className="recovery-link" onClick={() => navigate('edit')}>+ Add an introduction</button>}
      </section>}
      <h4>Profile details</h4>
      {saved && <dl className="detail-list">
        <dt>Display name</dt><dd>{saved.name}</dd>
        <dt>University</dt><dd>{saved.university || 'No school identified'}</dd>
        <dt>Languages</dt><dd>{saved.languages || 'Not added'}</dd>
      </dl>}
      {targets.some(([key]) => marketplaceLinks[key]) && <nav className="market-links" aria-label="Marketplace">
        {targets.filter(([key]) => marketplaceLinks[key]).map(([key,label]) => <a key={key} href={marketplaceLinks[key]}>{label}</a>)}
      </nav>}
    </>}
    <div hidden={view !== 'settings'}>
      <h4>Account settings</h4>
      <dl className="detail-list"><dt>Login email</dt><dd>{user.email}</dd></dl>
      <button type="button" className="secondary" onClick={() => navigate('password')}>Change password</button>
      <h4>Student verification <small>(optional)</small></h4>
      <p>Add a student badge to your profile. All members have the same access.</p>
      <StudentVerification client={client} userId={user.id} verified={verified} onVerified={setVerified} />
    </div>
    {view === 'password' && <RecoveryForm client={client} initialEmail={user.email} authorized accountSettings onClose={() => navigate('settings')} />}
    {view === 'edit' && form && <AccountForm onSubmit={save}><fieldset disabled={busy}>
      <PersonalFields values={form} change={change} setReading={setReading} report={report} />
      <label>Display name<input required value={form.name} onChange={e => change('name', e.target.value)} /></label>
      <label>About me<textarea rows={4} maxLength={300} placeholder="A little about you, your interests or your life in Tokyo…"
        value={form.bio} onChange={e => change('bio', e.target.value)} />
        <small>Shown on your public profile · {form.bio.length} / 300</small></label>
      <div className="school-info"><strong>University</strong><div>{form.university || 'No school identified'}</div>
        <small>Based on your registration email</small></div>
      <label>Languages<input value={form.languages} onChange={e => change('languages', e.target.value)} />
        <small>Separate languages with commas.</small></label>
      <div className="row"><button disabled={reading}>Save changes</button>
        <button type="button" className="secondary" disabled={reading} onClick={() => navigate('overview')}>Cancel</button></div>
    </fieldset></AccountForm>}
    <div className="row">{failed && <button className="secondary" onClick={() => retry(i => i + 1)}>Reload profile</button>}
      {view === 'settings' && <button className="secondary logout" disabled={busy} onClick={logout}>Sign out</button>}</div>
    <p className="notice" role="status">{notice}</p></section>;
}
