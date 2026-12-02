import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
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
