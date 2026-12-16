import AccountForm from './AccountForm';
import React, { useState } from 'react';
import { authErrorMessage, sendRecovery, verifyRecovery, changePassword } from '../../../services/rehomeAuth';

export default function RecoveryForm({ client, initialEmail, authorized, accountSettings = false, onClose }) {
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState(initialEmail);
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, report] = useState('');
  const screen = step === 'done' ? 'done' : authorized ? 'password' : step;
  async function perform(action) {
    if (busy) return;
    setBusy(true); report('');
    try {
      if (action === 'email') {
        await sendRecovery(client, email.trim());
        setToken(''); setStep('code');
        report('If an account exists, check your inbox and spam folder for a recovery code or reset link.');
      } else if (action === 'code') {
        await verifyRecovery(client, email.trim(), token.trim());
        setStep('password');
      } else {
        if (password !== repeat) throw new Error('The new passwords do not match.');
        await changePassword(client, password);
        setPassword(''); setRepeat(''); setStep('done');
      }
    } catch (error) { report(authErrorMessage(error)); }
    finally { setBusy(false); }
  }
  if (screen === 'done') return <section><h2>Password updated</h2><p>You can now sign in with your new password.</p><button onClick={onClose}>Continue</button></section>;
  return <section><h2>{accountSettings ? 'Change password' : 'Reset password'}</h2>
    <p role="status" className="auth-feedback">{notice}</p>
    <AccountForm onSubmit={e => { e.preventDefault(); perform(screen); }}><fieldset disabled={busy}>
      {screen === 'email' && <label>Registration email<input autoFocus required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>}
      {screen === 'code' && <><p>Enter the code sent to {email}, or open the reset link in your email.</p>
        <label>Recovery code<input autoFocus required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]+" value={token} onChange={e => setToken(e.target.value.trim())} /></label></>}
      {screen === 'password' && <>
        <label>New password<input autoFocus required type="password" minLength={6} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
        <label>Confirm new password<input required type="password" autoComplete="new-password" value={repeat} onChange={e => setRepeat(e.target.value)} /></label></>}
      <div className="row"><button>{busy ? 'Please wait…' : {email:'Send recovery email',code:'Verify code',password:'Save new password'}[screen]}</button>
        {screen === 'code' && <button type="button" className="secondary" onClick={() => perform('email')}>Resend email</button>}
        <button type="button" className="secondary" onClick={onClose}>Cancel</button></div>
    </fieldset></AccountForm></section>;
}
