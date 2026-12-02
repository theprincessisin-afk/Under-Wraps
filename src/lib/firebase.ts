import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, GoogleAuthProvider } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const useEmulators = import.meta.env.DEV && import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true';
if (useEmulators && !['localhost', '127.0.0.1'].includes(window.location.hostname)) {
  throw new Error('The demo emulators require a loopback browser origin.');
}

const app = initializeApp(useEmulators ? {
  projectId: 'demo-under-wraps', apiKey: 'demo-under-wraps-api-key', authDomain: 'localhost',
} : firebaseConfig);

export const db = getFirestore(app, useEmulators ? '(default)' : firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8787);
}
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export function handleFirestoreError(error: unknown, operation: OperationType, path: string): never {
  const code = error instanceof Error && 'code' in error ? error.code : 'unknown';
  // Only log the operation and collection. Paths can contain account and document IDs.
  console.error('Firestore operation failed', { operation, collection: path.split('/')[2] ?? 'users', code });
  throw error instanceof Error ? error : new Error('Could not complete the database operation.');
}
