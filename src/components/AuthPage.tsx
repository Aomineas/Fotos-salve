import { useEffect, useRef, useState } from 'react';
import { api, setToken } from '../api';
import type { User } from '../types';

declare global { interface Window { google?: any; } }

const GOOGLE_SCRIPT = 'https://accounts.google.com/gsi/client';
let googleScriptPromise: Promise<void> | null = null;
function loadGoogleScript() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (googleScriptPromise) return googleScriptPromise;
  googleScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GOOGLE_SCRIPT}"]`) as HTMLScriptElement | null;
    if (existing) { existing.addEventListener('load', () => resolve(), { once: true }); existing.addEventListener('error', () => reject(new Error('Falha ao carregar Google.')), { once: true }); return; }
    const s = document.createElement('script');
    s.src = GOOGLE_SCRIPT; s.async = true; s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => { googleScriptPromise = null; reject(new Error('Falha ao carregar Google.')); };
    document.head.appendChild(s);
  });
  return googleScriptPromise;
}

interface Props { onAuthenticated: (user: User) => void; }

export function AuthPage({ onAuthenticated }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleClientId, setGoogleClientId] = useState('');
  const [googleReady, setGoogleReady] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const googleInitRef = useRef(false);

  useEffect(() => {
    let alive = true;
    api.getPublicConfig()
      .then((cfg) => { if (!alive) return; setGoogleClientId((cfg.googleClientId || '').trim()); })
      .catch(() => { /* sem google configurado: segue login normal */ });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!googleClientId) return;
    let cancelled = false;
    (async () => {
      try {
        await loadGoogleScript();
        if (cancelled || !window.google?.accounts?.id || !googleBtnRef.current) return;
        // Re-render seguro ao alternar modo/tamanho
        googleBtnRef.current.innerHTML = '';
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: async (resp: any) => {
            const credential = resp?.credential;
            if (!credential) { setError('Não foi possível autenticar com o Google. Tente novamente.'); return; }
            setError(null);
            setGoogleLoading(true);
            try {
              const payload = await api.googleLogin(credential);
              setToken(payload.token);
              onAuthenticated(payload.user);
            } catch (err: any) {
              setError(err?.message || 'Falha ao entrar com Google.');
            } finally {
              setGoogleLoading(false);
            }
          },
          ux_mode: 'popup',
          auto_select: false,
          context: mode === 'register' ? 'signup' : 'signin',
        });
        const width = Math.min(360, Math.max(260, Math.floor((googleBtnRef.current.parentElement?.clientWidth || 360) - 4)));
        window.google.accounts.id.renderButton(googleBtnRef.current, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text: mode === 'register' ? 'signup_with' : 'continue_with',
          logo_alignment: 'left',
          width,
        });
        googleInitRef.current = true;
        if (!cancelled) setGoogleReady(true);
      } catch {
        if (!cancelled) setGoogleReady(false);
      }
    })();
    return () => { cancelled = true; };
  }, [googleClientId, mode, onAuthenticated]);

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
      setError(err?.message || 'Não foi possível entrar. Verifique sua conexão e tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-page-bg">
        <div className="auth-glow auth-glow-a" />
        <div className="auth-glow auth-glow-b" />
      </div>

      <div className="auth-brand-panel">
        <div className="auth-brand">
          <div className="brand-logo" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none">
              <path d="M4 7h4l1.5-2h5L16 7h4v12H4V7z" stroke="white" strokeWidth="1.6" strokeLinejoin="round"/>
              <circle cx="12" cy="13" r="3.2" stroke="white" strokeWidth="1.6"/>
            </svg>
          </div>
          <span className="brand-name">Fotos Salve</span>
        </div>
        <h1 className="auth-hero-title">Suas memórias.<br /><span className="gradient-text">Sempre com você.</span></h1>
        <p className="auth-hero-sub">Guarde fotos e vídeos com segurança, acesse de qualquer lugar e encontre tudo em segundos com uma experiência simples e bonita.</p>
        <div className="auth-features">
          <div className="auth-feature"><div className="auth-feature-icon"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M4 17v2h16v-2"/></svg></div><div><strong>Upload rápido</strong><span>Envie fotos e vídeos em poucos cliques.</span></div></div>
          <div className="auth-feature"><div className="auth-feature-icon"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M7 9h10M7 13h6"/></svg></div><div><strong>Organização automática</strong><span>Fotos e vídeos separados para você encontrar fácil.</span></div></div>
          <div className="auth-feature"><div className="auth-feature-icon"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M12 3 20 7v5c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V7l8-4Z"/></svg></div><div><strong>Privado e seguro</strong><span>Somente você acessa o que enviou para sua conta.</span></div></div>
        </div>
      </div>

      <div className="auth-form-panel">
        <div className="auth-card">
          <div className="auth-card-header">
            <h2>{mode === 'login' ? 'Entrar' : 'Criar conta'}</h2>
            <p>{mode === 'login' ? 'Acesse sua galeria em segundos.' : 'Comece grátis e guarde suas memórias.'}</p>
          </div>

          {googleClientId && (
            <>
              <div className="auth-google-wrap">
                <div ref={googleBtnRef} className="auth-google-btn-host" aria-label="Continuar com Google" />
                {!googleReady && (
                  <button type="button" className="auth-google-fallback" disabled>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.5c-.2 1.3-1 2.5-2.1 3.2v2.6h3.4c2-1.8 3-4.6 3-7.6Z"/><path fill="#34A853" d="M12 22c2.8 0 5.1-.9 6.8-2.5l-3.4-2.6c-.9.6-2.1 1-3.4 1-2.6 0-4.9-1.8-5.7-4.2H2.8v2.7A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.3 13.7A6 6 0 0 1 6 12c0-.6.1-1.2.3-1.7V7.6H2.8A10 10 0 0 0 2 12c0 1.6.4 3.1 1.1 4.4l3.2-2.7Z"/><path fill="#EA4335" d="M12 6c1.5 0 2.9.5 4 1.6l3-3A10 10 0 0 0 2.8 7.6l3.5 2.7C7.1 7.8 9.4 6 12 6Z"/></svg>
                    {googleLoading ? 'Conectando...' : 'Carregando Google...'}
                  </button>
                )}
                <p className="auth-google-note">Login rápido e seguro com sua conta Google.</p>
              </div>
              <div className="auth-divider"><span>ou use seu e-mail</span></div>
            </>
          )}

          <form onSubmit={submit} className="auth-form">
            {mode === 'register' && (
              <label className="field">
                <span>Nome</span>
                <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Seu nome" autoComplete="name" required minLength={2} />
              </label>
            )}
            <label className="field">
              <span>E-mail</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@exemplo.com" autoComplete="email" required />
            </label>
            <label className="field">
              <span>Senha</span>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={mode === 'register' ? 'Mínimo 6 caracteres' : 'Sua senha'} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} required minLength={6} />
            </label>

            {error && <div className="auth-error" role="alert">{error}</div>}

            <button type="submit" className="btn-primary auth-submit" disabled={loading || googleLoading}>
              {(loading || googleLoading) ? <span className="spinner-sm" /> : null}
              {googleLoading ? 'Conectando com Google...' : loading ? 'Aguarde...' : (mode === 'login' ? 'Entrar na conta' : 'Criar minha conta')}
            </button>
          </form>

          <div className="auth-switch">
            {mode === 'login' ? (
              <><span>Novo por aqui?</span><button type="button" onClick={() => { setMode('register'); setError(null); }}>Criar conta</button></>
            ) : (
              <><span>Já tem conta?</span><button type="button" onClick={() => { setMode('login'); setError(null); }}>Entrar</button></>
            )}
          </div>

          <p className="auth-demo-hint">Suas fotos e vídeos ficam salvos na sua conta e sincronizados automaticamente.</p>
        </div>
      </div>
    </div>
  );
}
