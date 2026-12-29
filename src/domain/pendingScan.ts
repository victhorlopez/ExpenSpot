/** A ticket photo kept on this device because it could not be read yet. */
export interface PendingScan {
  readonly id: string;
  /** ISO timestamp of when the photo was saved. */
  readonly createdAt: string;
  readonly sizeBytes: number;
  /** Why the last attempt failed, shown next to the photo. */
  readonly reason?: string;
}

export const MAX_PENDING_SCANS = 20;
export const PENDING_SCAN_MAX_AGE_DAYS = 30;

export const isPendingScanExpired = (scan: PendingScan, now: Date): boolean =>
  now.getTime() - Date.parse(scan.createdAt) > PENDING_SCAN_MAX_AGE_DAYS * 86_400_000;
