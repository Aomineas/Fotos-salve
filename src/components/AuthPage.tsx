import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { SocialLogin } from '@capgo/capacitor-social-login';
import { api, setToken } from '../api';
import type { User } from '../types';
import { checkForUpdate, APP_VERSION } from '../update';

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
type Mode = 'login' | 'register';

const CLOUDS = [
  { cls: 'c1', top: '8%',  delay: '0s',   dur: '42s', scale: 1.1 },
  { cls: 'c2', top: '18%', delay: '-12s', dur: '55s', scale: 0.8 },
  { cls: 'c3', top: '58%', delay: '-25s', dur: '60s', scale: 1.3 },
  { cls: 'c4', top: '72%', delay: '-8s',  dur: '48s', scale: 0.9 },
  { cls: 'c5', top: '34%', delay: '-30s', dur: '38s', scale: 0.7 },
  { cls: 'c6', top: '44%', delay: '-5s',  dur: '70s', scale: 1.0 },
];

function CloudSvg({ style, className }: { style?: React.CSSProperties; className?: string }) {
  return (
    <svg className={className} style={style} viewBox="0 0 180 100" fill="none" aria-hidden="true">
      <path d="M25 78c-13 0-23-9.5-23-22 0-10.8 7.8-19.5 18.4-21.5C24 20 37 9 53.5 9c18 0 33 13 36 30 13.8 1.3 24.5 12.8 24.5 27 0 15-12.2 27-27.2 27H25z" fill="white" fillOpacity="0.92"/>
      <path d="M40 78c-9 0-16-6.5-16-15 0-7.4 5.3-13.4 12.6-14.8C39.2 38 48.2 30.5 59.5 30.5c12.3 0 22.6 8.9 24.6 20.6 9.4.9 16.7 8.8 16.7 18.4 0 10.2-8.3 18.5-18.6 18.5H40z" fill="white"/>
    </svg>
  );
}

export function AuthPage({ onAuthenticated }: Props) {
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleClientId, setGoogleClientId] = useState('');
  const [googleReady, setGoogleReady] = useState(false); // web GSI ready
  const [googleNativeReady, setGoogleNativeReady] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const native = Capacitor.isNativePlatform();

  useEffect(() => {
    let cancelled = false;
    const DEFAULT_GOOGLE_CLIENT_ID = '611661350217-eioadac2m42f30mtqsp08do1f5r93sqh.apps.googleusercontent.com';
    async function loadConfigWithRetry(retries = 2): Promise<string> {
      for (let i = 0; i <= retries; i++) {
        try {
          const cfg = await api.getPublicConfig();
          const id = (cfg.googleClientId || '').trim();
          if (id) return id;
        } catch { /* tenta de novo */ }
        if (i < retries) await new Promise(r => setTimeout(r, 1500));
      }
      return '';
    }
    (async () => {
      try {
        let id = await loadConfigWithRetry(2);
        // Fallback: no app nativo, usa o client ID padrão se o servidor não respondeu
        if (!id && native) id = DEFAULT_GOOGLE_CLIENT_ID;
        if (cancelled) return;
        setGoogleClientId(id);
        if (!id) return;
        if (native) {
          try {
            await (SocialLogin as any).initialize({
              google: { webClientId: id, mode: 'online' },
            });
            if (!cancelled) setGoogleNativeReady(true);
          } catch (e: any) {
            if (!cancelled) setError(e?.message || 'Falha ao iniciar login com Google nativo.');
          }
          return;
        }

        // Web: Google Identity Services (botão)
        await loadGoogleScript();
        if (cancelled || !window.google?.accounts?.id) return;
        window.google.accounts.id.initialize({
          client_id: id,
          callback: async (resp: any) => {
            const credential = resp?.credential;
            if (!credential) { setError('O Google não retornou a credencial. Tente novamente.'); return; }
            setGoogleLoading(true); setError(null);
            try {
              const r = await api.googleLogin(credential);
              setToken(r.token);
              onAuthenticated(r.user);
            } catch (err: any) {
              const rawMsg = err?.message || err?.errorMessage || (typeof err === 'string' ? err : '');
              const msg = typeof rawMsg === 'string' && rawMsg ? rawMsg : JSON.stringify(err);
              const isNet = /failed to fetch|network request failed|conexão|conexao|timeout|load failed|aborted|networkerror/i.test(String(msg));
              setError(isNet
                ? 'Falha de conexão com o servidor. Verifique sua internet; se estiver ok, o servidor pode estar iniciando (aguarde ~30s) e tente de novo.'
                : String(msg || 'Não foi possível entrar com o Google.'));
            } finally { setGoogleLoading(false); }
          },
          ux_mode: 'popup',
          auto_select: false,
          context: 'signin',
        });
        setGoogleReady(true);
      } catch {
        // último recurso: tenta mostrar Google nativo com ID padrão
        if (!cancelled && native) {
          setGoogleClientId(DEFAULT_GOOGLE_CLIENT_ID);
          try {
            await (SocialLogin as any).initialize({
              google: { webClientId: DEFAULT_GOOGLE_CLIENT_ID, mode: 'online' },
            });
            if (!cancelled) setGoogleNativeReady(true);
          } catch { /* ignora */ }
        }
      }
    })();
    return () => { cancelled = true; };
  }, [native, onAuthenticated]);

  useEffect(() => {
    if (native) return;
    if (!googleReady || !googleClientId || !googleBtnRef.current || !window.google?.accounts?.id) return;
    googleBtnRef.current.innerHTML = '';
    const width = Math.min(360, Math.max(240, googleBtnRef.current.clientWidth || 320));
    try {
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        type: 'standard', theme: 'outline', size: 'large', shape: 'pill',
        text: mode === 'register' ? 'signup_with' : 'signin_with',
        logo_alignment: 'left', width,
      });
    } catch { /* noop */ }
  }, [googleReady, googleClientId, mode, native]);


  async function handleCheckUpdate() {
    setCheckingUpdate(true);
    setUpdateMsg(null);
    try {
      const r = await checkForUpdate({ force: true });
      if (r.update) {
        setUpdateMsg(`Nova versão disponível (v${r.update.version}). Abrindo download...`);
        window.open(r.update.apkUrl, '_blank', 'noopener');
      } else if (r.latest) {
        setUpdateMsg('Você já está na versão mais recente.');
      } else {
        setUpdateMsg(r.error || 'Não foi possível verificar agora. Tente novamente.');
      }
    } catch {
      setUpdateMsg('Não foi possível verificar agora. Tente novamente.');
    } finally {
      setCheckingUpdate(false);
    }
  }
  async function handleNativeGoogle() {
    if (!googleNativeReady || googleLoading || loading) return;
    setGoogleLoading(true); setError(null);
    try {
      const res: any = await SocialLogin.login({
        provider: 'google',
        options: {},
      });
      const result = res?.result ?? res;
      const rawToken = result?.idToken ?? result?.authentication?.idToken ?? result?.id_token ?? null;
      const idToken = typeof rawToken === 'string' ? rawToken : (rawToken?.token ?? rawToken?.raw ?? null);
      if (!idToken || typeof idToken !== 'string') {
        const keys = result && typeof result === 'object' ? Object.keys(result).join(',') : String(result);
        throw new Error(`Google sem idToken. Campos: ${keys}`);
      }
      const r = await api.googleLogin(idToken);
      if (!r?.token) throw new Error('Resposta inválida do servidor ao entrar com Google.');
      setToken(r.token);
      onAuthenticated(r.user);
    } catch (err: any) {
      const rawMsg = err?.message || err?.errorMessage || (typeof err === 'string' ? err : '');
      const msg = typeof rawMsg === 'string' && rawMsg ? rawMsg : JSON.stringify(err);
      if (err?.code === 'USER_CANCELLED' || /cancel/i.test(String(msg))) {
        // usuário cancelou
      } else {
        const isNet = /failed to fetch|network request failed|conexão|conexao|timeout|load failed|aborted|networkerror/i.test(String(msg));
        setError(isNet
          ? 'Falha de conexão com o servidor. Verifique sua internet; se estiver ok, o servidor pode estar iniciando (aguarde ~30s) e tente de novo.'
          : String(msg || 'Não foi possível entrar com o Google.'));
      }
    } finally { setGoogleLoading(false); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError(null);
    try {
      const r = mode === 'register'
        ? await api.register(name.trim(), email.trim(), password)
        : await api.login(email.trim(), password);
      setToken(r.token);
      onAuthenticated(r.user);
    } catch (err: any) {
      setError(err?.message || 'Não foi possível continuar.');
    } finally { setLoading(false); }
  }

  return (
    <div className="auth-sky">
      <div className="auth-sky-bg" aria-hidden="true">
        <div className="sky-sun" />
        {CLOUDS.map((c) => (
          <CloudSvg key={c.cls} className={`sky-cloud ${c.cls}`} style={{ top: c.top, animationDelay: c.delay, animationDuration: c.dur, transform: `scale(${c.scale})` }} />
        ))}
        <div className="sky-star s1" /><div className="sky-star s2" /><div className="sky-star s3" />
      </div>

      <div className="auth-sky-shell">
        <div className="auth-sky-brand">
          <div className="auth-logo-wrap">
            <img src="/logo.svg" alt="Logo Fotos Salve" className="logo-mark" width={96} height={96} />
          </div>
          <p className="auth-brand-kicker">Suas memórias, sempre com você</p>
          <h1 className="auth-brand-title brand-name-glow">Fotos <span className="brand-name-rest">Salve</span></h1>
          <p className="auth-brand-sub">Guarde fotos e vídeos na nuvem com segurança e acesse de qualquer lugar.</p>
        </div>

        <div className="auth-sky-card">
          <div className="auth-card-top">
            <h2>{mode === 'login' ? 'Bem-vindo de volta' : 'Criar sua conta'}</h2>
            <p>{mode === 'login' ? 'Entre para ver suas fotos e vídeos.' : 'Leva menos de um minuto.'}</p>
          </div>

          {error && <div className="auth-error">{error}</div>}

          <form className="auth-form" onSubmit={submit}>
            {mode === 'register' && (
              <label className="field">
                <span>Nome</span>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Seu nome" autoComplete="name" required />
              </label>
            )}
            <label className="field">
              <span>E-mail</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com" autoComplete="email" required />
            </label>
            <label className="field">
              <span>Senha</span>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mínimo 6 caracteres" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={6} />
            </label>

            <button type="submit" className="btn-primary auth-submit" disabled={loading || googleLoading}>
              {loading ? <span className="spinner" /> : null}
              {mode === 'login' ? 'Entrar' : 'Criar conta'}
            </button>
          </form>

          {googleClientId && (
            <div className="auth-google-wrap">
              <div className="auth-divider"><span>ou</span></div>
              {native ? (
                <button type="button" className="btn-google-native" onClick={handleNativeGoogle} disabled={!googleNativeReady || loading || googleLoading}>
                  <span className="g-icon" aria-hidden="true">
                    <svg width="20" height="20" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.1-.1-2.3-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.1-.1-2.3-.4-3.5z"/></svg>
                  </span>
                  {googleLoading ? <span className="spinner" /> : <span>{mode === 'register' ? 'Criar conta com Google' : 'Continuar com Google'}</span>}
                </button>
              ) : (
                <>
                  <div ref={googleBtnRef} className="auth-google-btn" />
                  {!googleReady && <p className="auth-google-note">Carregando login com Google...</p>}
                </>
              )}
            </div>
          )}

          <div className="auth-switch">
            {mode === 'login' ? (
              <><span>Novo por aqui?</span><button type="button" onClick={() => { setMode('register'); setError(null); }}>Criar conta</button></>
            ) : (
              <><span>Já tem conta?</span><button type="button" onClick={() => { setMode('login'); setError(null); }}>Entrar</button></>
            )}
          </div>

          <p className="auth-trust"><span className="trust-dot" /> Suas mídias ficam salvas na sua conta, com sincronização automática.</p>
          <p className="auth-legal">
            <a className="auth-legal-link" href="/privacy.html" target="_blank" rel="noreferrer">Privacidade</a>
            <span className="auth-legal-sep">•</span>
            <a className="auth-legal-link" href="/terms.html" target="_blank" rel="noreferrer">Termos</a>
          </p>
          <div className="auth-update-row">
            <button type="button" className="auth-link-btn" onClick={handleCheckUpdate} disabled={checkingUpdate}>
              {checkingUpdate ? 'Verificando atualização...' : 'Verificar atualização do app'}
            </button>
            <span className="auth-version-label">v{APP_VERSION}</span>
          </div>
          {updateMsg && <p className="auth-update-msg">{updateMsg}</p>}
        </div>
      </div>
    </div>
  );
}
