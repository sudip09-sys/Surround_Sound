import { useState } from 'react';
import { Cloud, CloudOff, Download, Heart, ListMusic, LogOut, RefreshCw, ShieldCheck, Smartphone, Timer, Trash2, UserRound } from 'lucide-react';

export function syncLabel(sync) {
  if (sync.state === 'saving') return 'Saving…';
  if (sync.state === 'offline') return 'Offline. Changes will save when you reconnect.';
  if (sync.state === 'error') return 'Could not save. Retrying…';
  if (sync.at) return `Synced ${new Date(sync.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
  return 'Synced';
}

function SignInForm({ account }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';
  const field = key => event => setForm(current => ({ ...current, [key]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(await (signup ? account.signUp(form) : account.logIn({ email: form.email, password: form.password })));
    setBusy(false);
  }

  return <form className="surface account-form" onSubmit={submit} aria-labelledby="account-form-title">
    <div className="filters account-tabs" role="tablist">
      <button type="button" role="tab" aria-selected={!signup} className={!signup ? 'pill pressed' : 'pill'} onClick={() => { setMode('login'); setError(''); }}>Log in</button>
      <button type="button" role="tab" aria-selected={signup} className={signup ? 'pill pressed' : 'pill'} onClick={() => { setMode('signup'); setError(''); }}>Create account</button>
    </div>
    <h2 id="account-form-title">{signup ? 'Create your free account' : 'Welcome back'}</h2>
    {signup && <label>Name<input autoComplete="name" maxLength={40} required value={form.name} onChange={field('name')} /></label>}
    <label>Email<input type="email" autoComplete="email" maxLength={254} required value={form.email} onChange={field('email')} /></label>
    <label>Password<input type="password" autoComplete={signup ? 'new-password' : 'current-password'} minLength={8} maxLength={200} required
      value={form.password} onChange={field('password')} />
      {signup && <small className="muted">At least 8 characters.</small>}</label>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="primary" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Log in'}</button>
    <p className="muted small-print">{signup ? 'Anything already in this browser’s library moves into your new account.' : 'Your likes and playlists from this browser are kept and merged in.'}</p>
  </form>;
}

function InstallCard({ install }) {
  if (!install) return null;
  return <div className="surface install-card">
    <Smartphone size={22} />
    <div><strong>{install.installed ? 'You’re using the installed app' : 'Install Surround Sound'}</strong>
      <small className="muted">{install.installed ? 'It opens from your home screen like any other app.'
        : install.canInstall ? 'Add it to your home screen or desktop. It opens in its own window and starts even without a connection.'
        : install.ios ? 'On iPhone: tap Share, then “Add to Home Screen”.'
        : 'Use your browser menu: “Install app” or “Add to Home screen”.'}</small></div>
    {install.canInstall && <button className="primary" onClick={install.install}><Download size={15} /> Install app</button>}
  </div>;
}

export function AccountPage({ account, counts, install }) {
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const { user, sync } = account;

  if (user === undefined) return <section className="page-stack"><p className="muted" role="status">Checking your account…</p></section>;

  if (!user) return <section className="page-stack">
    <div className="page-intro"><div><h1>Your account</h1><p>Sign in to keep your music on every device.</p></div><UserRound size={30} /></div>
    <div className="account-grid">
      <SignInForm account={account} />
      <div className="surface account-benefits">
        <h2>Why sign in?</h2>
        <ul>
          <li><Cloud size={18} /><span><strong>Your library everywhere.</strong> Likes, playlists and history follow you from laptop to phone.</span></li>
          <li><Timer size={18} /><span><strong>Study streaks that last.</strong> Listening stats and focus sessions are saved to your account.</span></li>
          <li><ShieldCheck size={18} /><span><strong>Private by design.</strong> Passwords are salted and hashed; you can delete your account and data at any time.</span></li>
        </ul>
        <p className="muted">You can still use everything without an account. Rooms never need one.</p>
      </div>
    </div>
    <InstallCard install={install} />
  </section>;

  async function remove(event) {
    event.preventDefault();
    setError(await account.deleteAccount(password));
  }

  const SyncIcon = sync.state === 'offline' || sync.state === 'error' ? CloudOff : Cloud;
  return <section className="page-stack">
    <div className="page-intro"><div><h1>Hi, {user.name}</h1><p>{user.email} · member since {new Date(user.createdAt).toLocaleDateString()}</p></div>
      <span className="account-avatar" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span></div>
    <div className="surface account-sync">
      <SyncIcon size={22} /><div><strong>{syncLabel(sync)}</strong><small className="muted">Your library is saved to your account and loads on any device you sign in on.</small></div>
      <button className="secondary" onClick={account.syncNow} disabled={sync.state === 'saving'}><RefreshCw size={15} /> Sync now</button>
    </div>
    <div className="account-stats">
      <div className="surface"><Heart size={18} /><strong>{counts.liked}</strong><small>Liked songs</small></div>
      <div className="surface"><ListMusic size={18} /><strong>{counts.playlists}</strong><small>Playlists</small></div>
      <div className="surface"><Timer size={18} /><strong>{counts.sessions}</strong><small>Focus sessions</small></div>
    </div>
    <InstallCard install={install} />
    <div className="button-row"><button className="secondary" onClick={account.logOut}><LogOut size={16} /> Log out</button></div>
    <div className="surface danger-zone">
      <h2>Delete account</h2>
      <p className="muted">Permanently removes your account and everything saved to it. This cannot be undone.</p>
      {confirming ? <form onSubmit={remove} className="danger-form">
        <label>Enter your password to confirm<input type="password" autoComplete="current-password" required value={password}
          onChange={event => setPassword(event.target.value)} /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="button-row"><button className="danger"><Trash2 size={15} /> Delete my account</button>
          <button type="button" className="secondary" onClick={() => { setConfirming(false); setError(''); setPassword(''); }}>Cancel</button></div>
      </form> : <button className="secondary" onClick={() => setConfirming(true)}><Trash2 size={15} /> Delete account…</button>}
    </div>
  </section>;
}
