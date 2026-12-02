import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import { auth, db, googleProvider } from '../lib/firebase';
import { ensureUserProfile, updateUserProfile } from '../services/firestoreService';
import { withShoppingStatuses } from '../types/domain';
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
  dataError: string | null;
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
  const [dataError, setDataError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [people, setPeople] = useState<PersonProfile[]>([]);
  const [collections, setCollections] = useState<EventCollection[]>([]);
  const [gifts, setGifts] = useState<GiftIdea[]>([]);
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>([]);

  const displayedGifts = useMemo(() => withShoppingStatuses(gifts, shoppingItems), [gifts, shoppingItems]);
  const theme: AppTheme = profile?.theme || 'christmas';

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'christmas' ? '#143A29' : '#2B453A');
    }
  }, [theme]);

  useEffect(() => {
    let endSession = () => {};
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      endSession();
      let active = true;
      const listeners: Array<() => void> = [];
      endSession = () => {
        active = false;
        listeners.forEach((unsubscribe) => unsubscribe());
      };

      setFirebaseUser(user);
      setProfile(null);
      setPeople([]);
      setCollections([]);
      setGifts([]);
      setShoppingItems([]);
      setDataError(null);
      setDataLoading(Boolean(user));
      setAuthReady(true);
      if (!user) return;

      const uid = user.uid;
      const isCurrent = () => active && auth.currentUser?.uid === uid;
      const fail = () => {
        if (!isCurrent()) return;
        endSession();
        setProfile(null);
        setPeople([]);
        setCollections([]);
        setGifts([]);
        setShoppingItems([]);
        setDataError('Could not load your Under Wraps account. Refresh to try again.');
        setDataLoading(false);
      };

      void ensureUserProfile(user).then(() => {
        if (!isCurrent()) return;
        const pending = new Set(['profile', 'people', 'collections', 'gifts', 'shoppingItems']);
        const ready = (name: string) => {
          pending.delete(name);
          if (pending.size === 0) setDataLoading(false);
        };

        listeners.push(onSnapshot(doc(db, 'users', uid), { includeMetadataChanges: true }, (snap) => {
          if (!isCurrent() || snap.metadata.fromCache) return;
          if (!snap.exists()) {
            fail();
            return;
          }
          setProfile(snap.data() as UserProfile);
          ready('profile');
        }, fail));

        const listen = <T,>(name: string, order: ReturnType<typeof orderBy>, setItems: (items: T[]) => void) => {
          listeners.push(onSnapshot(query(collection(db, 'users', uid, name), order), {
            includeMetadataChanges: true,
          }, (snap) => {
            if (!isCurrent()) return;
            if (pending.has(name) && snap.metadata.fromCache) return;
            setItems(snap.docs.map((entry) => entry.data() as T));
            ready(name);
          }, fail));
        };

        listen('people', orderBy('name', 'asc'), setPeople);
        listen('collections', orderBy('createdAt', 'desc'), setCollections);
        listen('gifts', orderBy('createdAt', 'desc'), setGifts);
        listen('shoppingItems', orderBy('createdAt', 'desc'), setShoppingItems);
      }).catch(fail);
    });

    return () => {
      unsubscribeAuth();
      endSession();
    };
  }, []);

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
        dataError,
        people,
        collections,
        gifts: displayedGifts,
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
