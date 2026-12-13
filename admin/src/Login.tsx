import { useState } from 'react';
import { login } from './api';

export function Login() {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await login(phone, password);
      window.location.reload();
    } catch {
      setError('Invalid credentials');
    }
  }

  return (
    <div className="login-wrap">
      <div className="login-head">
        <span className="brand-mark" aria-hidden="true">V</span>
        <div>
          <h1>VAuto Admin</h1>
          <p className="muted">Office console · Hosapete</p>
        </div>
      </div>
      <form onSubmit={submit} className="panel login-panel">
        <div className="field">
          <label htmlFor="login-phone">Phone</label>
          <input
            id="login-phone"
            inputMode="tel"
            autoComplete="username"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="login-pass">Password</label>
          <input
            id="login-pass"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <button className="primary" type="submit">
          Log in
        </button>
        {error && <p className="notice-bad" role="alert" style={{ marginTop: 12 }}>{error}</p>}
      </form>
    </div>
  );
}
