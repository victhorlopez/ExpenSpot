import type { ActiveWorkoutStore } from '../../../application/ports/out';
import type { ActiveWorkout } from '../../../domain/training';

/** Saved at every change, so a workout goes on after closing the page or losing the connection. */
export class LocalActiveWorkoutStore implements ActiveWorkoutStore {
  constructor(private readonly key: string) {}

  get(): ActiveWorkout | undefined {
    try {
      return (JSON.parse(localStorage.getItem(this.key) ?? 'null') as ActiveWorkout | null) ?? undefined;
    } catch {
      return undefined;
    }
  }

  set(active: ActiveWorkout | undefined): void {
    if (active) localStorage.setItem(this.key, JSON.stringify(active));
    else localStorage.removeItem(this.key);
  }
}
