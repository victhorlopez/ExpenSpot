import type { ActiveWorkoutStore } from '../../../application/ports/out';
import type { ActiveWorkout } from '../../../domain/training';

export class InMemoryActiveWorkoutStore implements ActiveWorkoutStore {
  private active: ActiveWorkout | undefined;

  get(): ActiveWorkout | undefined {
    return this.active;
  }

  set(active: ActiveWorkout | undefined): void {
    this.active = active;
  }
}
