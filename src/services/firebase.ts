import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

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

export async function signInWithGoogle(requestCalendar = true): Promise<{
  user: User;
  calendarToken: string | null;
}> {
  isSigningIn = true;
  try {
    const provider = createGoogleProvider(requestCalendar);
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (requestCalendar && credential?.accessToken) {
      cachedCalendarToken = credential.accessToken;
    }
    return {
      user: result.user,
      calendarToken: cachedCalendarToken,
    };
  } finally {
    isSigningIn = false;
  }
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
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getFriendlyErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('Quota exceeded')) {
    return '今日資料庫免費額度已達上限，請於隔日（太平洋時間午夜）後重試。';
  }
  if (raw.includes('offline') || raw.includes('network')) {
    return '目前網路連線不穩定，請確認網路後重試。';
  }
  if (raw.includes('Missing or insufficient permissions')) {
    return '權限不足，請確認已使用已驗證的 Google 帳號登入。';
  }
  if (raw.includes('popup-closed-by-user')) {
    return '已取消登入視窗，請再試一次。';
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
  return raw || '操作失敗，請稍後再試。';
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

void testFirestoreConnection();
