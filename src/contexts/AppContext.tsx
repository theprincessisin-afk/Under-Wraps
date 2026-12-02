import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { ensureUserProfile, updateUserProfile } from '../services/firestoreService';
import type {
  AppTheme,
  EventCollection,
  GiftIdea,
  PersonProfile,
  ShoppingItem,
  UserProfile,
} from '../types/domain';

interface AppContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  dataLoading: boolean;
  authError: string | null;
  people: PersonProfile[];
  collections: EventCollection[];
  gifts: GiftIdea[];
  shoppingItems: ShoppingItem[];
  theme: AppTheme;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  setTheme: (theme: AppTheme) => Promise<void>;
  clearAuthError: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [people, setPeople] = useState<PersonProfile[]>([]);
  const [collections, setCollections] = useState<EventCollection[]>([]);
  const [gifts, setGifts] = useState<GiftIdea[]>([]);
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>([]);

  const theme: AppTheme = profile?.theme || 'christmas';

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'christmas' ? '#143A29' : '#2B453A');
    }
  }, [theme]);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setPeople([]);
        setCollections([]);
        setGifts([]);
        setShoppingItems([]);
        setDataLoading(false);
        setAuthReady(true);
        return;
      }

      setDataLoading(true);
      try {
        const ensured = await ensureUserProfile(user);
        setProfile(ensured);
      } catch (err) {
        console.error('Failed to ensure profile:', err);
        setAuthError('Could not initialise your Under Wraps account. Please check your connection.');
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const uid = firebaseUser.uid;

    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    );

    const unsubPeople = onSnapshot(
      query(collection(db, 'users', uid, 'people'), orderBy('name', 'asc')),
      (snap) => {
        setPeople(snap.docs.map((d) => d.data() as PersonProfile));
        setDataLoading(false);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/people`)
    );

    const unsubCollections = onSnapshot(
      query(collection(db, 'users', uid, 'collections'), orderBy('createdAt', 'desc')),
      (snap) => {
        setCollections(snap.docs.map((d) => d.data() as EventCollection));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/collections`)
    );

    const unsubGifts = onSnapshot(
      query(collection(db, 'users', uid, 'gifts'), orderBy('createdAt', 'desc')),
      (snap) => {
        setGifts(snap.docs.map((d) => d.data() as GiftIdea));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/gifts`)
    );

    const unsubShopping = onSnapshot(
      query(collection(db, 'users', uid, 'shoppingItems'), orderBy('createdAt', 'desc')),
      (snap) => {
        setShoppingItems(snap.docs.map((d) => d.data() as ShoppingItem));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/shoppingItems`)
    );

    return () => {
      unsubProfile();
      unsubPeople();
      unsubCollections();
      unsubGifts();
      unsubShopping();
    };
  }, [authReady, firebaseUser]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in could not be completed.';
      if (msg.includes('popup-closed-by-user')) {
        setAuthError('Sign-in popup was closed before completing.');
      } else {
        setAuthError('Google sign-in failed. Please allow popups and try again.');
      }
    }
  };

  const logout = async () => {
    await signOut(auth);
  };

  const setTheme = async (nextTheme: AppTheme) => {
    if (!firebaseUser) return;
    await updateUserProfile(firebaseUser.uid, { theme: nextTheme });
  };

  const clearAuthError = () => setAuthError(null);

  return (
    <AppContext.Provider
      value={{
        firebaseUser,
        profile,
        authReady,
        dataLoading,
        authError,
        people,
        collections,
        gifts,
        shoppingItems,
        theme,
        signInWithGoogle,
        logout,
        setTheme,
        clearAuthError,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
