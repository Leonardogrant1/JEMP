import { computeReplayEligibility } from '@/lib/replay-eligibility';
import { storage, StorageKeys } from '@/lib/storage';

export function persistHasPaidEntitlement(hasPaid: boolean): void {
    storage.set(StorageKeys.REPLAY_HAS_PAID, hasPaid);
}

export function persistUserCreatedAt(createdAtISO: string): void {
    storage.set(StorageKeys.REPLAY_USER_CREATED_AT, createdAtISO);
}

export function isReplayEligible(): boolean {
    return computeReplayEligibility({
        hasPaidEntitlement: storage.getBoolean(StorageKeys.REPLAY_HAS_PAID) ?? null,
        userCreatedAt: storage.getString(StorageKeys.REPLAY_USER_CREATED_AT) ?? null,
    });
}
