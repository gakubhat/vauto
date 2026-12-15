import { config } from '../config';
import { supabaseAdmin } from '../supabase/client';
import { getDriverById, type Driver } from '../state/queries';

export type ApprovalAction = 'approve' | 'reject' | 'suspend';

export type ApprovalResult =
  | { ok: true; driver: Driver }
  | { ok: false; status: number; error: string };

/**
 * The office's approve / reject / suspend.
 *
 * Approval requires a town (D-028). Dispatch is scoped to the trip's town, so
 * an approved driver with no `area_id` sits in no pool at all: he silently
 * receives nothing and the office is never told a town is missing. Refusing is
 * the only version of this the office cannot forget (S9,
 * docs/reviews/ux-emulator-2026-12-15.md).
 */
export async function setDriverApproval(
  driverId: string,
  action: ApprovalAction,
): Promise<ApprovalResult> {
  const driver = await getDriverById(driverId);
  if (!driver) return { ok: false, status: 404, error: 'Not found' };

  const patch: Record<string, unknown> = {
    approval_status: action === 'approve' ? 'approved' : 'suspended',
  };
  if (action === 'approve') {
    if (!driver.area_id) {
      return {
        ok: false,
        status: 400,
        error:
          'Set a town on the Coverage panel first: a driver with no town is never offered a trip.',
      };
    }
    patch.kyc_verified_by = config.adminPhone;
    patch.kyc_verified_at = new Date().toISOString();
    patch.trial_ends_at = new Date(Date.now() + 30 * 86_400_000).toISOString();
    patch.subscription_until = new Date(Date.now() + 30 * 86_400_000).toISOString();
  }

  const { data, error } = await supabaseAdmin
    .from('drivers')
    .update(patch)
    .eq('id', driverId)
    .select()
    .single();
  if (error) return { ok: false, status: 400, error: error.message };
  return { ok: true, driver: data as Driver };
}
