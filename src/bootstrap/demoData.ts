import type { Account } from '../domain/account';
import { ALL_SPENDING_ID, type CategoryAlert } from '../domain/categoryAlerts';
import type { Expense } from '../domain/expense';
import type { HealthProfile, WeighIn } from '../domain/health';
import { money } from '../domain/money';
import { addDays, plannedDay, startWorkout, type Routine, type TrainingSession } from '../domain/training';
import { templateWorkouts } from '../domain/trainingTemplates';
import { receiptDescription, type ReceiptLineRecord } from '../domain/receipt';

/** Deterministic pseudo-random numbers so the demo looks the same on every load. */
const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 2 ** 32;
  return seed / 2 ** 32;
};

const PRODUCTS: [string, string, number][] = [
  ['Bananen', 'produce', 129], ['Äpfel Elstar', 'produce', 249], ['Tomaten', 'produce', 199], ['Gurke', 'produce', 69],
  ['H-Milch 3,5%', 'dairy', 109], ['Gouda jung', 'dairy', 229], ['Joghurt Natur', 'dairy', 79], ['Eier 10er', 'dairy', 299],
  ['Hähnchenbrust', 'meat-fish', 649], ['Lachsfilet', 'meat-fish', 499], ['Salami', 'meat-fish', 189],
  ['Vollkornbrot', 'bakery', 179], ['Brötchen', 'bakery', 39], ['Croissant', 'bakery', 59],
  ['Mineralwasser', 'drinks', 49], ['Apfelsaft', 'drinks', 129], ['Kaffee Bohnen', 'drinks', 799], ['Pfand', 'deposit', 25], ['Leergut', 'deposit', -25],
  ['Schokolade', 'snacks', 149], ['Chips Paprika', 'snacks', 179], ['Gummibärchen', 'snacks', 99],
  ['Spülmittel', 'household', 95], ['Toilettenpapier', 'household', 349], ['Duschgel', 'household', 145],
  ['Nudeln', 'other', 99], ['Reis', 'other', 189], ['Olivenöl', 'other', 699],
];
const STORES = ['Lidl', 'REWE', 'EDEKA'];

/** About 14 months of plausible data, ending today. Never saved anywhere. */
export const demoData = (today: Date) => {
  const rand = rng(42);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
  const accounts: Account[] = [
    { id: 'demo-giro', name: 'comdirect', bankId: 'comdirect', type: 'giro' },
    { id: 'demo-cash', name: 'Cash' },
  ];
  const expenses: Expense[] = [];
  const lines: ReceiptLineRecord[] = [];
  let n = 0;
  const id = () => `demo-${++n}`;
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const add = (date: Date, description: string, cents: number, categoryId: string, merchant?: string) => {
    const e: Expense = { id: id(), date: iso(date), description, merchant, amount: money(cents), categoryId, source: 'manual', accountId: description.startsWith('Cafe') ? 'demo-cash' : 'demo-giro' };
    expenses.push(e);
    return e;
  };

  for (let back = 13; back >= 0; back--) {
    const y = today.getFullYear();
    const m = today.getMonth() - back;
    const day = (d: number) => new Date(Date.UTC(y, m, d));
    const lastDay = back === 0 ? today.getDate() : new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const on = (d: number) => d <= lastDay;

    if (on(1)) add(day(1), 'Miete', -95000, 'housing', 'Hausverwaltung');
    if (on(1)) add(day(1), 'Gehalt', 310000, 'income', 'Arbeitgeber GmbH');
    if (on(2)) add(day(2), 'Sparen Tagesgeld', -40000, 'transfer');
    if (back % 4 === 0 && on(18)) add(day(18), 'Zalando Rückerstattung', 3995, 'shopping', 'Zalando');
    if (on(5)) add(day(5), 'Vattenfall Strom', -6800, 'housing', 'Vattenfall');
    if (on(8)) add(day(8), 'NETFLIX', -1399, 'subscriptions', 'Netflix');
    if (on(12)) add(day(12), 'SPOTIFY', -1099, 'subscriptions', 'Spotify');
    if (on(3)) add(day(3), 'BVG Monatskarte', -4900, 'transport', 'BVG');
    for (let i = 0; i < 3; i++) {
      const d = 1 + Math.floor(rand() * 27);
      if (on(d)) add(day(d), pick(['Restaurant Da Mario', 'Lieferando', 'Cafe Liebling']), -Math.round(1200 + rand() * 4000), 'eating-out', undefined);
    }
    if (rand() > 0.4) {
      const d = 1 + Math.floor(rand() * 27);
      if (on(d)) add(day(d), pick(['Amazon', 'IKEA', 'Zalando']), -Math.round(1500 + rand() * 12000), 'shopping');
    }
    if (rand() > 0.7) {
      const d = 1 + Math.floor(rand() * 27);
      if (on(d)) add(day(d), 'Uber', -Math.round(900 + rand() * 2000), 'transport', 'Uber');
    }

    // Weekly-ish supermarket tickets, with lines.
    for (let d = 2 + Math.floor(rand() * 4); on(d); d += 4 + Math.floor(rand() * 4)) {
      const store = pick(STORES);
      const count = 6 + Math.floor(rand() * 10);
      const ticketLines: ReceiptLineRecord[] = [];
      const e = add(day(d), receiptDescription(store), 0, 'groceries', store);
      for (let i = 0; i < count; i++) {
        const [name, cat, base] = pick(PRODUCTS);
        const qty = rand() > 0.8 ? 2 : 1;
        ticketLines.push({
          id: id(), expenseId: e.id, date: e.date, merchant: store, lineNo: i + 1, description: name,
          amountCents: Math.round(base * qty * (0.9 + rand() * 0.25)), currency: 'EUR',
          quantity: qty > 1 ? qty : undefined, productCategoryId: cat,
        });
      }
      const total = ticketLines.reduce((s, l) => s + l.amountCents, 0);
      expenses[expenses.length - 1] = { ...e, amount: money(-total), source: 'receipt', accountId: undefined };
      lines.push(...ticketLines);
    }
  }
  const budget = (categoryId: string, limitCents: number): CategoryAlert => ({
    id: id(), categoryId, period: 'month', limitCents, warnAt: 0.8, createdAt: today.toISOString(),
  });
  const alerts = [budget(ALL_SPENDING_ID, 180000), budget('eating-out', 10000), budget('groceries', 40000)];
  return { accounts, expenses, lines, alerts, ...demoTraining(isoToday(today)), ...demoHealth(today) };
};

const isoToday = (d: Date) => new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).toISOString().slice(0, 10);

/** Push/Pull/Legs, three days on and one off, done up to yesterday. */
const demoTraining = (today: string): { routine: Routine; trainingLog: TrainingSession[] } => {
  const routine: Routine = {
    id: 'routine', startDate: addDays(today, -57), trainDays: 3, restDays: 1, extraRestDates: [], skippedDates: [],
    workouts: templateWorkouts('ppl-ab').map((w) => ({ ...w, exercises: w.exercises.map((e, i) => ({ ...e, weight: String(50 - i * 5) })) })),
  };
  const trainingLog: TrainingSession[] = [];
  for (let date = routine.startDate; date < today; date = addDays(date, 1)) {
    const day = plannedDay(routine, date);
    if (day.kind !== 'workout') continue;
    const { workoutId, workoutName, exercises } = startWorkout(day.workout, date, trainingLog);
    // More reps one time, more weight the next.
    const times = trainingLog.filter((s) => s.workoutId === workoutId).length;
    const heavier = times > 0 && times % 2 === 0;
    trainingLog.push({
      id: date, date, workoutId, workoutName,
      exercises: exercises.map(({ name, weight }) => ({ name, weight: String(Number(weight) + (heavier ? 2.5 : 0)), reps: times % 2 ? ['10', '10', '9'] : ['10', '8', '7'] })),
    });
  }
  return { routine, trainingLog };
};

/** A year on the scale, most mornings, losing slowly. */
const demoHealth = (today: Date): { weighIns: WeighIn[]; healthProfile: HealthProfile } => {
  const rand = rng(7);
  const round = (n: number) => Math.round(n * 10) / 10;
  const weighIns: WeighIn[] = [];
  for (let back = 365; back >= 0; back--) {
    const wobble = rand() - 0.5;
    if (rand() > 0.6 && back > 0) continue;
    const kg = round(78 + 6 * (back / 365) ** 1.4 + wobble * 1.2);
    const fatPct = round(18 + 5 * (back / 365) + wobble);
    const time = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back, 7, 30).toISOString();
    weighIns.push({
      id: `demo-weight-${back}`, time, kg, fatPct, waterPct: round((100 - fatPct) * 0.69), muscleKg: round(kg * (1 - fatPct / 100) * 0.95),
      boneKg: 3.2, visceralFat: Math.round(8 + 3 * (back / 365)), basalKcal: Math.round(370 + 21.6 * kg * (1 - fatPct / 100)),
    });
  }
  return { weighIns, healthProfile: { id: 'profile', heightCm: 178, goalKg: 75 } };
};
