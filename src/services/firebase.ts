import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';
import { sanitizeDiagnosticMessage } from '../utils/security';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);

// Minimal required Google Calendar scopes
export const GOOGLE_CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.events',
];

function createGoogleProvider(includeCalendarScopes = true): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  if (includeCalendarScopes) {
    for (const scope of GOOGLE_CALENDAR_SCOPES) {
      provider.addScope(scope);
    }
  }
  return provider;
}

// Keep OAuth access token strictly in memory (never localStorage/sessionStorage)
let cachedCalendarToken: string | null = null;
let isSigningIn = false;

export function getCalendarAccessToken(): string | null {
  return cachedCalendarToken;
}

export function clearCalendarAccessToken(): void {
  cachedCalendarToken = null;
}

export function isAuthPopupInFlight(): boolean {
  return isSigningIn;
}

export function subscribeAuthState(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedCalendarToken = null;
    }
    callback(user);
  });
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const trimmedEmail = email.trim();
  const result = await signInWithEmailAndPassword(auth, trimmedEmail, password);
  return result.user;
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName?: string
): Promise<User> {
  const trimmedEmail = email.trim();
  const trimmedName = (displayName || '').trim().slice(0, 100);
  const result = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
  if (trimmedName) {
    await updateProfile(result.user, { displayName: trimmedName }).catch(() => undefined);
  }
  await sendEmailVerification(result.user).catch(() => undefined);
  return result.user;
}

export async function resetPasswordWithEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('請先登入帳號');
  }
  await sendEmailVerification(auth.currentUser);
}

export async function authorizeGoogleCalendar(): Promise<string> {
  isSigningIn = true;
  try {
    const provider = createGoogleProvider(true);
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('未能取得 Google Calendar 授權權杖，請重新授權。');
    }
    cachedCalendarToken = credential.accessToken;
    return credential.accessToken;
  } finally {
    isSigningIn = false;
  }
}

export async function logoutGoogle(): Promise<void> {
  cachedCalendarToken = null;
  await signOut(auth);
}

// Structured Firestore Error Handling
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const sanitizedPath = path ? path.replace(/users\/[^/]+/, 'users/[uid]') : null;
  const errInfo: FirestoreErrorInfo = {
    error: sanitizeDiagnosticMessage(rawMessage),
    operationType,
    path: sanitizedPath,
  };
  console.error('Firestore Error:', errInfo.operationType, errInfo.path, errInfo.error);
  throw new Error(JSON.stringify(errInfo));
}

export function getFriendlyErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('Quota exceeded')) {
    return '今日資料庫免費額度已達上限，請於隔日（太平洋時間午夜）後重試。';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return '尚未在 Firebase Console 啟用「電子郵件／密碼」登入，請至 Authentication → Sign-in method 開啟。';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return '此電子郵件已被註冊，請改用「登入」。';
  }
  if (
    raw.includes('auth/invalid-credential') ||
    raw.includes('auth/wrong-password') ||
    raw.includes('auth/user-not-found')
  ) {
    return '電子郵件或密碼不正確。';
  }
  if (raw.includes('auth/weak-password')) {
    return '密碼長度不足，請至少輸入 6 個字元。';
  }
  if (raw.includes('auth/invalid-email')) {
    return '電子郵件格式不正確。';
  }
  if (raw.includes('auth/too-many-requests')) {
    return '嘗試次數過多，請稍後再試。';
  }
  if (raw.includes('auth/network-request-failed') || raw.includes('offline') || raw.includes('network')) {
    return '目前網路連線不穩定，請確認網路後重試。';
  }
  if (raw.includes('Missing or insufficient permissions')) {
    return '資料庫權限不足，請確認已登入且 Firestore 安全規則已更新。';
  }
  if (raw.includes('popup-closed-by-user')) {
    return '已取消授權視窗，請再試一次。';
  }
  if (raw.includes('popup-blocked')) {
    return '瀏覽器封鎖了彈出視窗，請允許彈出視窗後重試。';
  }
  try {
    const parsed = JSON.parse(raw) as FirestoreErrorInfo;
    if (parsed.error) return getFriendlyErrorMessage(parsed.error);
  } catch {
    // plain message
  }
  return sanitizeDiagnosticMessage(raw) || '操作失敗，請稍後再試。';
}

// Startup connection check
export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    // Permission denied on nonexistent test doc still proves server reachability
    return true;
  }
}
