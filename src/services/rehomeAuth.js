// Accept the team's existing Supabase v2 client so every page shares one session.
function dataOrThrow({ data, error }) {
  if (error) throw error;
  return data;
}

export async function register(client, email, password, name, details) {
  return dataOrThrow(await client.auth.signUp({
    email, password,
    options: { data: { display_name: name, gender: normalizeGender(details.gender),
      address: details.address?.trim() || null, signup_thumbnail: details.avatar || null } }
  }));
}

export async function verifySignup(client, email, token) {
  const result = dataOrThrow(await client.auth.verifyOtp({email, token, type:'email'}));
  if (!result.session) throw new Error('Please request a new confirmation code.');
}

export async function resendSignup(client, email) {
  dataOrThrow(await client.auth.resend({type:'signup', email}));
}

// A domain identifies a university for display only. It never awards a badge.
export function universityFor(email = '') {
  const domain = email.trim().toLowerCase().split('@')[1];
  const schools = {
    'isct.ac.jp':'Science Tokyo', 'titech.ac.jp':'Science Tokyo', 'tmd.ac.jp':'Science Tokyo',
    'u-tokyo.ac.jp':'The University of Tokyo', 'kyoto-u.ac.jp':'Kyoto University',
    'waseda.jp':'Waseda University', 'keio.jp':'Keio University', 'keio.ac.jp':'Keio University',
    'osaka-u.ac.jp':'The University of Osaka', 'tohoku.ac.jp':'Tohoku University',
    'tsukuba.ac.jp':'University of Tsukuba', 'hokudai.ac.jp':'Hokkaido University',
    'kyushu-u.ac.jp':'Kyushu University', 'nagoya-u.ac.jp':'Nagoya University'
  };
  return Object.entries(schools).find(([key]) => domain === key || domain?.endsWith('.' + key))?.[1] || '';
}

export async function signIn(client, email, password) {
  return dataOrThrow(await client.auth.signInWithPassword({ email, password }));
}

export async function signOut(client) {
  dataOrThrow(await client.auth.signOut({ scope: 'local' }));
}

function normalizeGender(value) {
  return ['male', 'female'].includes(value) ? value : 'prefer_not_to_say';
}

export async function readBadge(client, id) {
  return dataOrThrow(await client.from('profiles').select('is_verified')
    .eq('id', id).single()).is_verified === true;
}

export async function loadProfile(client, user) {
  const [main, personal] = await Promise.all([
    client.from('profiles').select('display_name,bio,languages,avatar_url,is_verified')
      .eq('id', user.id).single(),
    client.from('profile_private').select('gender,address').eq('id', user.id).maybeSingle()
      .then(result => result, error => ({ error }))
  ]);
  const profile = dataOrThrow(main);
  // A missing or inaccessible row must never be overwritten with default values.
  const privateRow = personal.error ? null : personal.data;
  return {
    name: profile.display_name || '', university: universityFor(user.email),
    bio: profile.bio ?? '',
    languages: (profile.languages || []).join(', '),
    avatar: profile.avatar_url || user.user_metadata?.signup_thumbnail || '',
    verified: profile.is_verified === true,
    privateReady: !!privateRow,
    gender: normalizeGender(privateRow?.gender),
    address: privateRow?.address || ''
  };
}

export async function saveProfile(client, userId, form) {
  const session = dataOrThrow(await client.auth.getSession()).session;
  if (session?.user.id !== userId) throw new Error('Your session changed. Sign in again.');
  dataOrThrow(await client.from('profiles').update({
    display_name: form.name.trim(),
    bio: (form.bio || '').trim(),
    languages: form.languages.split(',').map(s => s.trim()).filter(Boolean),
    avatar_url: form.avatar || null
  }).eq('id', userId).select('id').single());
  if (form.privateReady) {
    try {
      dataOrThrow(await client.from('profile_private').update({
        gender: normalizeGender(form.gender), address: form.address.trim() || null
      }).eq('id', userId).select('id').single());
    } catch {
      throw new Error('Public profile saved. Gender and address could not be saved. Please retry.');
    }
  }
  const meta = session.user.user_metadata || {};
  if (meta.signup_thumbnail) {
    const { error } = await client.auth.updateUser({data:{signup_thumbnail:null}});
    if (error) throw new Error('Your other details were saved. Please retry to clear the temporary profile photo.');
  }
}

export function authErrorMessage(error) {
  if (error?.code === 'otp_expired') return 'This code is invalid or expired. Request a new code and try again.';
  if (error?.code === 'invalid_credentials' || /invalid login credentials/i.test(error?.message || ''))
    return 'Email or password is incorrect. Check both fields, or create an account if you are new.';
  if (error?.code === 'user_already_exists') return 'This email is already registered. Sign in or reset your password.';
  if (error?.code === 'email_not_confirmed') return 'Please confirm your email before signing in.';
  if (error?.status === 429) return 'Too many requests. Please wait before trying again.';
  if (/fetch|network|timeout/i.test(error?.message || '')) return 'Could not reach ReHome. Check your connection and try again.';
  return error?.message && !/[一-鿿]/.test(error.message) ? error.message : 'Something went wrong. Please try again.';
}

export async function sendRecovery(client, email) {
  const url = new URL(window.location.href);
  url.search = ''; url.hash = '';
  const options = /^https?:$/.test(url.protocol) ? { redirectTo: url.href } : undefined;
  dataOrThrow(await client.auth.resetPasswordForEmail(email, options));
}

export async function verifyRecovery(client, email, token) {
  const data = dataOrThrow(await client.auth.verifyOtp({ email, token, type: 'recovery' }));
  if (!data.session) throw new Error('Please request a new recovery code.');
}

export async function changePassword(client, password) {
  dataOrThrow(await client.auth.updateUser({ password }));
}
