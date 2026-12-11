import { FormEvent, useState } from 'react';

/** Single team password, checked in the database by is_admin(). */
export function Login({ onSubmit }: { onSubmit: (password: string) => Promise<'ok' | 'wrong' | 'error'> }) {
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState<'idle' | 'checking' | 'wrong' | 'error'>('idle');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setStatus('checking');
    const result = await onSubmit(password);
    if (result !== 'ok') setStatus(result);
  };

  return (
    <div className="center">
      <form className="card login" onSubmit={submit}>
        <div className="brand">
          <div className="brand-mark" />
          <span className="brand-name">Terrcatt</span>
          <span className="brand-sep">/</span>
          <span className="brand-sub">admin</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <h1>Connexion</h1>
          <p>Réservé à l'équipe de recherche.</p>
        </div>
        <label className="field">
          <span>Mot de passe</span>
          <input
            className="input"
            type="password"
            required
            autoFocus
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (status === 'wrong') setStatus('idle');
            }}
          />
        </label>
        {status === 'wrong' && <div className="banner">Mot de passe incorrect.</div>}
        {status === 'error' && <div className="banner">Connexion impossible. Réessayez dans quelques minutes.</div>}
        <button
          className="button large"
          type="submit"
          disabled={status === 'checking'}
          style={{ justifyContent: 'center' }}
        >
          {status === 'checking' ? 'Vérification…' : 'Se connecter'}
        </button>
      </form>
    </div>
  );
}
