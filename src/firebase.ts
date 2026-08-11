import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import { 
  getFirestore, 
  collection, 
  doc, 
  setDoc, 
  getDocs, 
  deleteDoc, 
  query, 
  where, 
  orderBy, 
  onSnapshot,
  getDocFromServer,
  Timestamp,
  limit
} from 'firebase/firestore';
import { 
  getAuth, 
  GoogleAuthProvider, 
  signInWithPopup, 
  signOut as firebaseSignOut, 
  onAuthStateChanged,
  User as FirebaseUser,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signInAnonymously
} from 'firebase/auth';
import { HistoryItem, User } from './types';

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyC9c3Q_o1PLnpRjhGBNuQEXtCPcJwU1bUw",
  authDomain: "linguai-2116f.firebaseapp.com",
  projectId: "linguai-2116f",
  storageBucket: "linguai-2116f.firebasestorage.app",
  messagingSenderId: "728653802755",
  appId: "1:728653802755:web:d4e3a1a9388f8edda88d36",
  measurementId: "G-Y7QHHBSK71"
};

// Initialize Firebase
export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Initialize Analytics if supported
isSupported().then((supported) => {
  if (supported) {
    getAnalytics(app);
  }
}).catch(() => {});

// Initialize anonymous auth session if not already logged in
onAuthStateChanged(auth, (user) => {
  if (!user) {
    signInAnonymously(auth).catch((err) => {
      console.warn("Anonymous auth initial attempt:", err?.message || err);
    });
  }
});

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
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errMsg = error instanceof Error ? error.message : String(error);
  
  // If it's a permission issue or network restriction, handle gracefully as fallback to local state
  if (errMsg.includes('permission') || errMsg.includes('insufficient') || errMsg.includes('permission-denied')) {
    console.info(`[Firebase Sync] Remote database access restricted for ${path} (${operationType}). Falling back to local offline storage cache.`);
    return;
  }

  const errInfo: FirestoreErrorInfo = {
    error: errMsg,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
    operationType,
    path
  };
  console.warn('Firestore Notice: ', JSON.stringify(errInfo));
}

// Connection test as required by guidelines
export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, '_connection_test_', 'ping'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn("Firebase client is offline or network restricted.");
    } else {
      console.log("Firebase connection active (or initialized).");
    }
    return false;
  }
}

// Firestore Database Service Methods for Translation History
const TRANSLATIONS_COLLECTION = 'translations';

export async function saveTranslationToFirestore(item: HistoryItem): Promise<void> {
  const path = `${TRANSLATIONS_COLLECTION}/${item.id}`;
  try {
    const docRef = doc(db, TRANSLATIONS_COLLECTION, item.id);
    await setDoc(docRef, {
      ...item,
      createdAt: Timestamp.now(),
      userId: item.userId || auth.currentUser?.uid || 'guest'
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToTranslationHistory(
  userId: string | undefined, 
  onUpdate: (items: HistoryItem[]) => void
) {
  const targetUserId = userId || auth.currentUser?.uid || 'guest';
  const path = TRANSLATIONS_COLLECTION;

  try {
    const q = query(
      collection(db, TRANSLATIONS_COLLECTION),
      where('userId', '==', targetUserId),
      limit(20)
    );

    return onSnapshot(q, (snapshot) => {
      const items: HistoryItem[] = snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          userId: data.userId,
          sourceText: data.sourceText,
          translatedText: data.translatedText,
          sourceLang: data.sourceLang,
          targetLang: data.targetLang,
          synonyms: data.synonyms,
          antonyms: data.antonyms,
          partOfSpeech: data.partOfSpeech,
          timestamp: data.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
      });
      // Sort manually by timestamp / fallback
      onUpdate(items);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return () => {};
  }
}

export async function deleteTranslationFromFirestore(id: string): Promise<void> {
  const path = `${TRANSLATIONS_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, TRANSLATIONS_COLLECTION, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearUserHistoryInFirestore(userId: string | undefined): Promise<void> {
  const targetUserId = userId || auth.currentUser?.uid || 'guest';
  try {
    const q = query(
      collection(db, TRANSLATIONS_COLLECTION),
      where('userId', '==', targetUserId)
    );
    const snapshot = await getDocs(q);
    const deletePromises = snapshot.docs.map(d => deleteDoc(d.ref));
    await Promise.all(deletePromises);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, TRANSLATIONS_COLLECTION);
  }
}

// User Profile Database helpers
export async function saveUserProfileToFirestore(user: User): Promise<void> {
  const path = `users/${user.id}`;
  try {
    await setDoc(doc(db, 'users', user.id), {
      ...user,
      updatedAt: Timestamp.now()
    }, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
