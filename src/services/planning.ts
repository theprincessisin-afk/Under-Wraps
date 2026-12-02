import { collection, deleteDoc, doc, getDocsFromServer, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { makeId } from '../types/domain';
import type { BudgetInput, Budget } from '../types/planning';

function budgetCollection(uid: string) {
  if (auth.currentUser?.uid !== uid) throw new Error('Your signed-in account has changed.');
  return collection(db, 'users', uid, 'budgets');
}

export async function listBudgets(uid: string) {
  return (await getDocsFromServer(budgetCollection(uid))).docs.map((snapshot) => snapshot.data() as Budget);
}

export async function addBudget(uid: string, input: BudgetInput) {
  const id = makeId('budget');
  await setDoc(doc(budgetCollection(uid), id), {
    id, ownerId: uid, ...input, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
}

export async function removeBudget(uid: string, id: string) {
  await deleteDoc(doc(budgetCollection(uid), id));
}
