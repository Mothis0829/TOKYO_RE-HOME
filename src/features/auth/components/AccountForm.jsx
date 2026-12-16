import React, {useState} from 'react';

// File previews can run scripts while disabling native HTML form submission.
export default function AccountForm({ onSubmit, children, ...props }) {
  const [warning, warn] = useState('');
  function run(form) {
    for (const field of form.elements) {
      if (!field.willValidate) continue;
      const v = field.validity;
      let message = '';
      if (v.valueMissing) message = 'Please complete this field.';
      else if (field.type === 'password' && field.minLength > 0 && field.value.length < field.minLength)
        message = 'Password must be at least ' + field.minLength + ' characters long.';
      else if (v.typeMismatch) message = 'Enter a valid email address.';
      else if (v.patternMismatch) message = 'Enter the numeric code from your email.';
      else if (!v.valid) message = 'Please check this field.';
      if (message) { warn(message); field.focus(); return; }
    }
    warn('');
    onSubmit({ currentTarget: form, preventDefault() {} });
  }
  return <form {...props} noValidate lang="en" onInput={() => warn('')}
    onSubmit={event => { event.preventDefault(); run(event.currentTarget); }}
    onClick={event => {
      const button = event.target.closest('button');
      if (button?.type !== 'submit' || button.disabled) return;
      event.preventDefault();
      run(event.currentTarget);
    }}
    onKeyDown={event => {
      if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.target.tagName !== 'INPUT' || event.target.type === 'file') return;
      event.preventDefault();
      event.currentTarget.querySelector('button:not([type]), button[type="submit"]')?.click();
    }}>
    {warning && <p className="auth-feedback" role="alert">{warning}</p>}
    {children}
  </form>;
}
