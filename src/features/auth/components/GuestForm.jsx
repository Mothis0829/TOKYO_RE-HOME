import AccountForm from './AccountForm';
import React, { useState } from 'react';
import { register, signIn, authErrorMessage, verifySignup, resendSignup, universityFor } from '../../../services/rehomeAuth';
import PersonalFields from './PersonalFields';

const empty = { name: '', gender: 'prefer_not_to_say', address: '', avatar: '' };

export default React.forwardRef(function GuestForm({ client, recover, lockHeader }, ref) {
  const [emailValue, setEmail] = useState('');
  const [signup, setSignup] = useState(false);
  const [values, setValues] = useState(empty);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, report] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState('');
  const [code, setCode] = useState('');
  const section = React.useRef(null);
  React.useEffect(() => {
    lockHeader(busy || reading);
    return () => lockHeader(false);
  }, [busy, reading, lockHeader]);
  React.useImperativeHandle(ref, () => ({
    openLogin() {
      if (busy || reading) return;
      if (signup || pending) { setPending(''); setCode(''); switchMode(false); }
      requestAnimationFrame(() => {
        const input = section.current?.querySelector('input[name=email]');
        input?.focus({preventScroll:true});
        input?.scrollIntoView({block:'center', behavior:'smooth'});
      });
    }
  }));
  async function confirm(resend) {
    if (busy) return;
    setBusy(true); report('');
    try {
      if (resend) {
        await resendSignup(client, pending);
        setCode(''); report('A new code was requested. Check your inbox and spam folder.');
      } else await verifySignup(client, pending, code.trim());
    } catch (error) { report(authErrorMessage(error)); }
    finally { setBusy(false); }
  }
  function change(key, value) { setValues(prev => ({ ...prev, [key]: value })); }
  function switchMode(next) {
    setSignup(next); setValues(empty); setPassword(''); report('');
  }
  async function submit(event) {
    event.preventDefault();
    if (busy || reading) return;
    const email = event.currentTarget.elements.email.value.trim();
    setBusy(true); report('');
    try {
      if (signup) {
        if (!values.name.trim()) throw new Error('Enter a display name.');
        const result = await register(client, email, password, values.name.trim(), values);
        if (!result.session) {
          setPending(email); setPassword(''); setValues(empty);
        }
      } else {
        await signIn(client, email, password);
      }
    } catch (error) {
      if (signup && /fetch|network|timeout/i.test(error.message || '')) {
        const hint = window.self !== window.top
          ? 'Open ReHome in a separate browser tab outside the preview.'
          : location.protocol === 'file:'
            ? 'Try the local web version using Start_ReHome.cmd.'
            : 'Check your connection and browser network settings.';
        report('Registration could not be confirmed. ' + hint + ' Try signing in before registering again.');
        return;
      }
      if (error.code === 'email_not_confirmed') setPending(email);
      report(authErrorMessage(error));
    } finally { setBusy(false); }
  }
  if (pending) return <section ref={section}><h2>Verify your email</h2>
    <p>Enter the code sent to <strong>{pending}</strong> to finish registration.</p>
    <p className="auth-feedback" role="status">{notice}</p>
    <AccountForm onSubmit={() => confirm(false)}><fieldset disabled={busy}>
      <label>Confirmation code<input autoFocus required inputMode="numeric" autoComplete="one-time-code"
        pattern="[0-9]+" value={code} onChange={e => setCode(e.target.value.trim())}/></label>
      <div className="row"><button>{busy ? 'Please wait…' : 'Verify email'}</button>
      <button type="button" className="secondary" onClick={() => confirm(true)}>Resend code</button></div>
      <button type="button" className="recovery-link" onClick={() => { setCode(''); setPending(''); switchMode(false); }}>Back to sign in</button>
    </fieldset></AccountForm></section>;
  const title = signup ? 'Create account' : 'Sign in';
  return <section ref={section}><h2>{title}</h2>
    <p className="auth-feedback" role="alert">{notice}</p>
    <AccountForm key={title} className="authForm" onSubmit={submit}><fieldset disabled={busy}>
      {signup && <>
        <label>Display name<input autoFocus required autoComplete="nickname" value={values.name} onChange={e => change('name', e.target.value)} /></label>
        <PersonalFields values={values} change={change} setReading={setReading} report={report} />
      </>}
      <label>Email<input type="email" name="email" value={emailValue} onChange={e => setEmail(e.target.value)} required autoComplete="username" /></label>
      {signup && <small>University · {universityFor(emailValue) || 'No school identified'}</small>}
      <label>Password<input type="password" minLength={signup ? 6 : undefined} required autoComplete={signup ? 'new-password' : 'current-password'}
        value={password} onChange={e => setPassword(e.target.value)} />{signup && <small>At least 6 characters</small>}</label>
      <div className="row"><button disabled={reading}>{busy ? (signup ? 'Creating account…' : 'Signing in…') : title}</button>
        <button type="button" className="secondary switchMode" disabled={reading} onClick={() => switchMode(!signup)}>
          {signup ? 'Back to sign in' : 'Create account'}
        </button></div>
      {!signup && <button className="recovery-link" type="button" onClick={() => recover(emailValue)}>Forgot password?</button>}
    </fieldset></AccountForm></section>;
});
