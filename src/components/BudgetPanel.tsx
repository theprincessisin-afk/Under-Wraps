import { useEffect, useState, type FormEvent } from 'react';
import { useApp } from '../contexts/AppContext';
import { addBudget, listBudgets, removeBudget } from '../services/planning';
import { CURRENCIES, formatMoney } from '../types/domain';
import { spendingAgainst, type Budget, type BudgetInput } from '../types/planning';

const inputStyle = 'block w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3 py-2 text-sm';
const buttonStyle = 'min-h-10 rounded-xl border border-[var(--uw-border)] px-3 text-sm font-semibold';

export function BudgetPanel() {
  const { firebaseUser, collections, people, profile, shoppingItems } = useApp();
  const uid = firebaseUser?.uid;
  const [open, setOpen] = useState(false);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [scope, setScope] = useState<BudgetInput['scope']>('collection');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !uid) return;
    let active = true;
    void listBudgets(uid).then((data) => { if (active) setBudgets(data); })
      .catch(() => { if (active) setError('Could not load budgets.'); });
    return () => { active = false; };
  }, [uid, open]);

  const change = async (operation: () => Promise<void>) => {
    if (!uid || busy) return;
    setBusy(true);
    setError('');
    try {
      await operation();
      setBudgets(await listBudgets(uid));
    } catch {
      setError('Could not update the budget. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!uid) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const label = String(data.get('label') ?? '').trim();
    const amount = Number(data.get('amount'));
    const currency = String(data.get('currency'));
    const peopleIds = data.getAll('person').map(String);
    const target = scope === 'collection' ? { collectionId: String(data.get('collection')) }
      : scope === 'person' ? { personId: peopleIds[0] } : { groupPersonIds: peopleIds };
    if (!label || !Number.isFinite(amount) || amount < 0 || (scope === 'group' && peopleIds.length < 2)) {
      setError('Enter a budget name, valid amount, and at least two people for a group.');
      return;
    }
    void change(async () => {
      await addBudget(uid, { label, amount, currency, scope, ...target });
      form.reset();
    });
  };

  return <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}
    className="rounded-2xl border border-[var(--uw-border)] bg-[var(--uw-surface)] p-4">
    <summary className="cursor-pointer font-bold">Budgets</summary>
    {open && <div className="mt-4 space-y-4">
      {error && <p role="alert" className="text-sm">{error}</p>}
      {budgets.map((budget) => {
        const spent = spendingAgainst(budget, shoppingItems);
        return <section key={budget.id} className="rounded-xl bg-[var(--uw-bg)] p-3 space-y-1 text-sm">
          <h3 className="font-bold">{budget.label} · {formatMoney(budget.amount, budget.currency)}</h3>
          <p>Known purchased {formatMoney(spent.purchased, budget.currency)} · Planned {formatMoney(spent.planned, budget.currency)}</p>
          {spent.unknown > 0 && <p>{spent.unknown} {spent.unknown === 1 ? 'item needs' : 'items need'} a price, allocation or currency equivalent.</p>}
          <button type="button" className={buttonStyle} disabled={busy} onClick={() => uid && void change(() => removeBudget(uid, budget.id))}>Remove budget</button>
        </section>;
      })}
      <form onSubmit={save} className="grid gap-3 sm:grid-cols-2 text-sm">
        <label>Budget name<input name="label" required maxLength={120} className={inputStyle} /></label>
        <label>Limit<input name="amount" type="number" required min="0" max="10000000" step="0.01" className={inputStyle} /></label>
        <label>Currency<select name="currency" defaultValue={profile?.preferredCurrency ?? 'NZD'} className={inputStyle}>
          {CURRENCIES.map((currency) => <option key={currency.code}>{currency.code}</option>)}
        </select></label>
        <label>Scope<select value={scope} onChange={(event) => setScope(event.target.value as BudgetInput['scope'])} className={inputStyle}>
          <option value="collection">Event</option><option value="person">Person</option><option value="group">Group</option>
        </select></label>
        {scope === 'collection' ? <label>Event<select name="collection" className={inputStyle} required defaultValue="">
          <option disabled value="">Choose event</option>
          {collections.map((event) => <option key={event.id} value={event.id}>{event.name}</option>)}
        </select></label> : scope === 'person' ? <label>Person<select name="person" className={inputStyle} required defaultValue="">
          <option disabled value="">Choose person</option>
          {people.filter((person) => !person.archived).map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select></label> : <fieldset className="sm:col-span-2">
          <legend>People (up to twenty)</legend>
          <div className="flex flex-wrap gap-3">{people.filter((person) => !person.archived).map((person) =>
            <label key={person.id}><input type="checkbox" name="person" value={person.id} /> {person.name}</label>)}</div>
        </fieldset>}
        <div className="self-end"><button className={buttonStyle} disabled={busy}>Add budget</button></div>
      </form>
    </div>}
  </details>;
}
