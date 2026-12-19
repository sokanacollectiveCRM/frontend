import { Badge } from '@/common/components/ui/badge';
import { useState } from 'react';
import { Button } from '@/common/components/ui/button';
import {
  type BackgroundCheck,
  setDoulaBackgroundCheck,
} from '@/api/doulas/doulaService';
import { BACKGROUND_CHECK_REQUIRED } from '@/domain/documentPolicy';
import { toast } from 'sonner';

const STATUS_LABELS = {
  form_needed: 'Not cleared',
  form_received: 'Not cleared',
  sent_to_state: 'Not cleared',
  not_cleared: 'Not cleared',
  cleared: 'Completed',
  rejected: 'Rejected',
};

export function BackgroundCheckStatus({
  value,
  doulaId,
  canManage = false,
  onChanged,
  saveStatus,
}: {
  value?: BackgroundCheck;
  doulaId?: string;
  canManage?: boolean;
  onChanged?: () => void;
  saveStatus?: typeof setDoulaBackgroundCheck;
}) {
  const [busy, setBusy] = useState(false);
  if (!value) return null;
  const change = async (status: 'cleared' | 'rejected') => {
    if (!doulaId) return;
    setBusy(true);
    try {
      await (saveStatus ?? setDoulaBackgroundCheck)(doulaId, status);
      toast.success(
        status === 'cleared'
          ? 'Background check marked completed.'
          : 'Background check marked rejected.'
      );
      onChanged?.();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not save status.'
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <section
      aria-label='Background check'
      className={
        BACKGROUND_CHECK_REQUIRED && value.status !== 'cleared'
          ? 'rounded-md border-l-4 border-amber-500 p-4'
          : 'rounded-md border p-4'
      }
    >
      <p className='font-medium'>
        Background check{' '}
        {BACKGROUND_CHECK_REQUIRED ? (
          <Badge className='bg-red-50 text-red-600'>Clearance required</Badge>
        ) : (
          <Badge variant='outline'>Optional</Badge>
        )}
      </p>
      <p>Status: {STATUS_LABELS[value.status]}</p>
      {value.setAt && (
        <p className='text-sm text-gray-600'>
          Set {new Date(value.setAt).toLocaleString()} by {value.setBy}
        </p>
      )}
      <p className='text-sm text-gray-600'>
        HR/payroll records the result here. No file upload is required.
      </p>
      {canManage && doulaId && (
        <div className='mt-2 flex flex-wrap gap-2' aria-busy={busy}>
          <Button
            type='button'
            disabled={busy || value.status === 'cleared'}
            onClick={() => void change('cleared')}
          >
            Mark completed
          </Button>
          <Button
            type='button'
            variant='outline'
            disabled={busy || value.status === 'rejected'}
            onClick={() => void change('rejected')}
          >
            Mark rejected
          </Button>
        </div>
      )}
    </section>
  );
}
