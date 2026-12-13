import { readBadge } from '../../../services/rehomeAuth';
import AccountForm from './AccountForm';
import React, { useState } from 'react';

async function request(client, body) {
  const { data, error } = await client.functions.invoke('student-verification', { body });
  if (error) {
    const detail = await error.context?.json?.().catch(() => null);
    throw new Error(detail?.message || 'Student verification is unavailable. Please try again later.');
  }
  return data;
}

export default function StudentVerification({ client, userId, verified, onVerified }) {
  const [stage, setStage] = useState('idle');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  async function send(action) {
    if (busy) return;
    setBusy(true); setNotice('');
    try {
      if (action === 'send') {
        await request(client, { action, email: email.trim() });
        setStage('code'); setCode('');
        setNotice('Check your school inbox for the code.');
      } else {
        if (action === 'check') await request(client, { action, email: email.trim(), code });
        const confirmed = await readBadge(client, userId);
        onVerified(confirmed);
        setStage('idle'); setCode('');
        setNotice(confirmed ? '' : 'No badge yet. You can refresh again later.');
      }
    } catch (error) { setNotice(error.message); }
    finally { setBusy(false); }
  }

  if (verified || stage === 'idle') return <>
    {verified ? <p>Your student email has been verified.</p> :
      <button disabled={busy} className="secondary" onClick={() => { setStage('email'); setNotice(''); }}>Verify student status</button>}
    <button disabled={busy} className="secondary" onClick={() => send('refresh')}>Refresh status</button>
    <p role="status">{notice}</p>
  </>;
  return <AccountForm onSubmit={e => { e.preventDefault(); send(stage === 'email' ? 'send' : 'check'); }}>
    <fieldset disabled={busy}>
      <label>School email<input required type="email" readOnly={stage === 'code'} value={email} onChange={e => setEmail(e.target.value)} /></label>
      {stage === 'code' && <label>Verification code<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" value={code} onChange={e => setCode(e.target.value)} /></label>}
      <div className="row"><button>{stage === 'email' ? 'Send code' : 'Verify code'}</button>
        {stage === 'code' && <button type="button" className="secondary" onClick={() => send('send')}>Resend code</button>}
        <button type="button" className="secondary" onClick={() => { setStage('idle'); setCode(''); setNotice(''); }}>Cancel</button></div>
    </fieldset><p className="notice" role="status">{notice}</p>
  </AccountForm>;
}
