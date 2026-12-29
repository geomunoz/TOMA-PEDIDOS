import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
];

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

const provider = new GoogleAuthProvider();
SCOPES.forEach((scope) => provider.addScope(scope));

// Cache the Google OAuth access token strictly in memory (never in localStorage or sessionStorage).
let cachedAccessToken: string | null = null;
const tokenListeners = new Set<(hasToken: boolean) => void>();

function notifyTokenListeners() {
  const has = Boolean(cachedAccessToken);
  tokenListeners.forEach((cb) => cb(has));
}

export const subscribeFirebaseAuth = (
  onChange: (user: User | null, hasToken: boolean) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (!user) {
      cachedAccessToken = null;
      notifyTokenListeners();
    }
    onChange(user, Boolean(cachedAccessToken));
  });
};

export const subscribeTokenState = (cb: (hasToken: boolean) => void) => {
  tokenListeners.add(cb);
  return () => {
    tokenListeners.delete(cb);
  };
};

export const googleSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('No se pudo obtener el token de acceso de Google.');
  }

  cachedAccessToken = credential.accessToken;
  notifyTokenListeners();
  return { user: result.user, accessToken: cachedAccessToken };
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const hasAccessToken = (): boolean => {
  return Boolean(cachedAccessToken);
};

export const clearAccessToken = () => {
  cachedAccessToken = null;
  notifyTokenListeners();
};

export const logout = async () => {
  await auth.signOut();
  cachedAccessToken = null;
  notifyTokenListeners();
};
