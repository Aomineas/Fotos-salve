import { useState } from 'react';
import { api, setToken } from '../api';
import type { User } from '../types';

interface Props {
  onAuthenticated: (user: User) => void;
}

export function AuthPage({ onAuthenticated }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const payload = mode === 'register'
        ? await api.register(name, email, password)
        : await api.login(email, password);
      setToken(payload.token);
      onAuthenticated(payload.user);
    } catch (err: any) {
      const msg = err?.message || 'Não foi possível entrar. Verifique sua conexão e tente novamente.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-hero">
        <div className="auth-hero-top">
          <div className="auth-brand">
            <div className="brand-logo" aria-hidden="true">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                <circle cx="12" cy="13" r="4"/>
              </svg>
            </div>
            <span className="brand-name">Fotos Salve</span>
            <span className="brand-tag">Suas memórias, sempre com você.</span>
          </div>
        </div>

        <div className="auth-hero-content">
          <p className="auth-pill">Nuvem ilimitada para suas fotos e vídeos</p>
          <h1>Guarde suas memórias com estilo.</h1>
          <p>
            O Fotos Salve é o seu espaço pessoal para salvar fotos e vídeos na nuvem,
            organizar tudo em uma galeria bonita e acessar de qualquer lugar.
          </p>
          <div className="auth-features">
            <div className="auth-feature">
              <div className="auth-feature-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M20 16.5a4.5 4.5 0 0 0-.9-8.9A7 7 0 0 0 5.5 9 4.5 4.5 0 0 0 6 18h14Z"/></svg>
              </div>
              <div>
                <strong>Nuvem ilimitada</strong>
                <p>Espaço de sobra para suas fotos e vídeos, sem complicação.</p>
              </div>
            </div>
            <div className="auth-feature">
              <div className="auth-feature-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="11" width="18" height="10" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
              </div>
              <div>
                <strong>Privado e seguro</strong>
                <p>Cada conta tem sua própria biblioteca. Só você vê seus arquivos.</p>
              </div>
            </div>
            <div className="auth-feature">
              <div className="auth-feature-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z"/></svg>
              </div>
              <div>
                <strong>Rápido e bonito</strong>
                <p>Galeria moderna, busca instantânea e visualização imersiva.</p>
              </div>
            </div>
          </div>
        </div>

        <div className="auth-hero-footer">
          <span>✨ Feito para suas melhores lembranças</span>
          <span>📱 Acesse pelo celular ou computador</span>
        </div>
      </div>

      <div className="auth-panel">
        <div className="auth-card">
          <div className="auth-card-head">
            <p className="auth-card-kicker">{mode === 'login' ? 'Bem-vindo de volta' : 'Comece grátis'}</p>
            <h2>{mode === 'login' ? 'Entrar na sua conta' : 'Criar sua conta'}</h2>
            <p className="auth-card-sub">
              {mode === 'login'
                ? 'Acesse sua galeria e continue de onde parou.'
                : 'Crie sua conta e comece a salvar suas fotos agora.'}
            </p>
          </div>

          <div className="auth-tabs">
            <button className={`auth-tab ${mode === 'login' ? 'active' : ''}`} onClick={() => { setMode('login'); setError(null); }} type="button">Entrar</button>
            <button className={`auth-tab ${mode === 'register' ? 'active' : ''}`} onClick={() => { setMode('register'); setError(null); }} type="button">Criar conta</button>
          </div>

          <form onSubmit={submit} className="auth-form">
            {mode === 'register' && (
              <label className="field">
                <span>Nome</span>
                <input className="input" value={name} onChange={e => setName(e.target.value)} placeholder="Seu nome" autoComplete="name" required={mode === 'register'} />
              </label>
            )}
            <label className="field">
              <span>Email</span>
              <input className="input" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="voce@exemplo.com" autoComplete="email" required />
            </label>
            <label className="field">
              <span>Senha</span>
              <input className="input" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder={mode === 'register' ? 'Mínimo 6 caracteres' : 'Sua senha'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={6} />
            </label>

            {error && <div className="auth-error" role="alert">{error}</div>}

            <button type="submit" className="btn-primary auth-submit" disabled={loading}>
              {loading ? <span className="spinner-sm" /> : null}
              {loading ? 'Aguarde...' : (mode === 'login' ? 'Entrar na conta' : 'Criar minha conta')}
            </button>
          </form>

          <div className="auth-switch">
            {mode === 'login' ? (
              <>
                <span>Novo por aqui?</span>
                <button type="button" onClick={() => { setMode('register'); setError(null); }}>Criar conta</button>
              </>
            ) : (
              <>
                <span>Já tem conta?</span>
                <button type="button" onClick={() => { setMode('login'); setError(null); }}>Entrar</button>
              </>
            )}
          </div>

          <p className="auth-demo-hint">
            Suas fotos e vídeos ficam salvos na sua conta e sincronizados automaticamente.
          </p>
        </div>
      </div>
    </div>
  );
}
