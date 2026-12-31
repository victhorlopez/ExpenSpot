import { rng } from '../../shared/bootstrap/rng';
import type { Food } from '../domain/diet';
import { STARTER_FOODS, STARTER_NAMES, type StarterFood } from '../domain/starterFoods';
import { STARTER_INSTEAD, STARTER_MEALS, type MealPreset, type StarterMeal } from '../domain/mealPresets';
import type { HealthProfile, WeighIn } from '../domain/health';
import { addDays, plannedDay, startWorkout, type Routine, type TrainingSession } from '../domain/training';
import { templateWorkouts } from '../domain/trainingTemplates';

/** Two months of training and a year of weigh-ins, ending today. Never saved anywhere. */
export const demoData = (today: Date) => ({ ...demoTraining(isoToday(today)), ...demoHealth(today), foods: demoFoods(), mealPresets: demoPresets() });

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
  return { weighIns, healthProfile: { id: 'profile', heightCm: 178, goalKg: 75, diet: { sex: 'male', birthDate: '1994-05-20', target: 'lose' } } };
};

/** A day that comes close to the target. */
const demoFoods = (): Food[] => {
  const amounts: Partial<Record<StarterFood, number>> = { chicken: 250, rice: 180, egg: 3, bread: 4, whey: 30, oliveOil: 15, nuts: 20, lentils: 150 };
  return (Object.keys(STARTER_FOODS) as StarterFood[]).map((k) => ({ id: `demo-${k}`, name: STARTER_NAMES[k], ...STARTER_FOODS[k], amount: amounts[k] ?? 0 }));
};

const demoPresets = (): MealPreset[] => {
  const names: Record<StarterMeal, string> = { chicken: 'Chicken Meal', cod: 'Cod Meal', salmon: 'Salmon Meal' };
  return (Object.keys(STARTER_MEALS) as StarterMeal[]).map((meal) => ({
    id: `demo-${meal}`,
    name: names[meal],
    items: (Object.entries(STARTER_MEALS[meal]) as [StarterFood, number][]).map(([food, amount]) => {
      const instead = STARTER_INSTEAD[food];
      return { foodId: `demo-${food}`, amount, ...(instead && { insteadId: `demo-${instead}` }) };
    }),
  }));
};
