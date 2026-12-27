import { useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { KeyRound, Mail, UserPlus, X } from 'lucide-react';
import { auth } from '../../../lib/firebase';
import { BBS_CONSTRAINTS, sanitizeNickname } from '../../../lib/bbs';

type AuthMode = 'login' | 'register' | 'reset';

interface BbsAuthModalProps {
  titlebarColor: string;
  isLightTitlebar: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

function translateAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password.';
    case 'auth/email-already-in-use':
      return 'This email is already registered. Please sign in.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/operation-not-allowed':
      return 'This sign-in provider is not enabled in the Firebase Console yet (Authentication → Sign-in method).';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method.';
    case 'auth/network-request-failed':
      return 'Unable to reach the sign-in server. Check your internet connection.';
    default:
      return error instanceof Error ? error.message : 'Sign-in failed.';
  }
}

export function BbsAuthModal({
  titlebarColor,
  isLightTitlebar,
  onClose,
  onSuccess,
}: BbsAuthModalProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Please enter your email address.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
        onSuccess('Signed in to PULSAR BBS.');
        onClose();
      } else if (mode === 'register') {
        const cleanNick = sanitizeNickname(nickname);
        if (cleanNick.length < BBS_CONSTRAINTS.nicknameMin) {
          setErrorMsg(`Nickname must be at least ${BBS_CONSTRAINTS.nicknameMin} characters.`);
          setBusy(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await updateProfile(cred.user, { displayName: cleanNick });
        await sendEmailVerification(cred.user);
        onSuccess('Account created! Please verify the link sent to your email.');
        onClose();
      } else {
        await sendPasswordResetEmail(auth, cleanEmail);
        onSuccess('Password reset link sent to your email.');
        onClose();
      }
    } catch (err) {
      setErrorMsg(translateAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setBusy(true);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      onSuccess('Signed in to PULSAR BBS with Google.');
      onClose();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code !== 'auth/popup-closed-by-user') {
        setErrorMsg(translateAuthError(err));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="neu-window w-full max-w-sm overflow-hidden">
        <div
          style={{
            backgroundColor: titlebarColor,
            borderBottom: '2px solid var(--craft-ink-border)',
          }}
          className="craft-titlebar-active flex h-8 items-center justify-between px-2.5"
        >
          <span
            style={{ backgroundColor: titlebarColor }}
            className={`flex items-center gap-1.5 border border-[var(--craft-ink-border)] px-1.5 py-0.5 font-pixel text-[10px] font-bold leading-none ${
              isLightTitlebar ? 'text-[#181E29]' : 'text-white'
            }`}
          >
            <KeyRound size={11} />
            {mode === 'login' && 'BBS SIGN IN'}
            {mode === 'register' && 'BBS SIGN UP'}
            {mode === 'reset' && 'RESET PASSWORD'}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={`${
              isLightTitlebar ? 'craft-titlebar-btn-light' : 'craft-titlebar-btn'
            } flex h-5 w-5 items-center justify-center cursor-pointer`}
          >
            <X size={11} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 bg-[var(--craft-surface)] p-4">
          <div className="flex gap-1 border-b border-[var(--craft-divider)] pb-2">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
              }}
              className={`${
                mode === 'login' ? 'neu-btn-active text-[var(--craft-accent)]' : 'neu-btn'
              } flex-1 py-1 font-pixel text-[9px] font-bold cursor-pointer`}
            >
              SIGN IN
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg('');
              }}
              className={`${
                mode === 'register' ? 'neu-btn-active text-[var(--craft-accent)]' : 'neu-btn'
              } flex-1 py-1 font-pixel text-[9px] font-bold cursor-pointer`}
            >
              NEW ACCOUNT
            </button>
          </div>

          {mode === 'register' && (
            <label className="block space-y-1">
              <span className="font-mono-tech text-[10px] font-bold text-[var(--craft-text-muted)]">
                NICKNAME (public)
              </span>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                maxLength={BBS_CONSTRAINTS.nicknameMax}
                placeholder="e.g. RetroCoder71"
                required
                className="neu-inset-sm w-full px-2.5 py-1.5 font-mono-tech text-[12px] text-[var(--craft-text)] outline-none"
              />
            </label>
          )}

          <label className="block space-y-1">
            <span className="font-mono-tech text-[10px] font-bold text-[var(--craft-text-muted)]">
              EMAIL (kept private)
            </span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              required
              autoFocus
              className="neu-inset-sm w-full px-2.5 py-1.5 font-mono-tech text-[12px] text-[var(--craft-text)] outline-none"
            />
          </label>

          {mode !== 'reset' && (
            <label className="block space-y-1">
              <span className="font-mono-tech text-[10px] font-bold text-[var(--craft-text-muted)]">
                PASSWORD
              </span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                placeholder="Min. 6 characters"
                required
                className="neu-inset-sm w-full px-2.5 py-1.5 font-mono-tech text-[12px] text-[var(--craft-text)] outline-none"
              />
            </label>
          )}

          {errorMsg && (
            <p className="border border-[var(--craft-danger)]/50 bg-[var(--craft-danger)]/10 px-2.5 py-1.5 font-mono-tech text-[10px] leading-snug text-[var(--craft-danger)]">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-between pt-1">
            {mode === 'login' ? (
              <button
                type="button"
                onClick={() => {
                  setMode('reset');
                  setErrorMsg('');
                }}
                className="font-mono-tech text-[10px] text-[var(--craft-text-muted)] underline hover:text-[var(--craft-text)] cursor-pointer"
              >
                Forgot password?
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg('');
                }}
                className="font-mono-tech text-[10px] text-[var(--craft-text-muted)] underline hover:text-[var(--craft-text)] cursor-pointer"
              >
                Back to sign in
              </button>
            )}

            <button
              type="submit"
              disabled={busy}
              className="neu-btn flex items-center gap-1.5 px-3 py-1.5 font-pixel text-[9px] font-bold text-[var(--craft-accent)] disabled:opacity-50 cursor-pointer"
            >
              {mode === 'login' && <Mail size={12} />}
              {mode === 'register' && <UserPlus size={12} />}
              {mode === 'reset' && <KeyRound size={12} />}
              <span>
                {busy
                  ? '...'
                  : mode === 'login'
                    ? 'SIGN IN'
                    : mode === 'register'
                      ? 'SIGN UP'
                      : 'SEND LINK'}
              </span>
            </button>
          </div>

          {mode !== 'reset' && (
            <div className="space-y-2 border-t border-[var(--craft-divider)] pt-3">
              <p className="text-center font-mono-tech text-[9.5px] text-[var(--craft-text-muted)]">
                or continue without a password
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogleSignIn()}
                className="neu-btn flex w-full items-center justify-center gap-2 py-1.5 font-mono-tech text-[11px] font-bold text-[var(--craft-text)] disabled:opacity-50 cursor-pointer"
              >
                <span className="font-pixel text-[10px] font-bold text-[#4285F4]">G</span>
                <span>Sign in with Google</span>
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
