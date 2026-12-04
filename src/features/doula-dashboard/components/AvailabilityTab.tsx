import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/common/components/ui/button';
import { Input } from '@/common/components/ui/input';
import { Label } from '@/common/components/ui/label';
import {
  createDoulaAvailability,
  getDoulaAvailability,
  updateDoulaAvailability,
  type DoulaAvailabilityRecord,
} from '@/api/doulas/doulaService';

function dateInput(value?: string | Date | null) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

export default function AvailabilityTab() {
  const [status, setStatus] = useState<'available' | 'unavailable'>(
    'available'
  );
  const [note, setNote] = useState('');
  const [from, setFrom] = useState('');
  const [until, setUntil] = useState('');
  const [records, setRecords] = useState<DoulaAvailabilityRecord[]>([]);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const load = async () => {
    const data = await getDoulaAvailability();
    setRecords(data.records);
    const effective = data.records.find(
      (record) => Date.parse(record.endAt) > Date.now()
    );
    setStatus(effective?.availabilityStatus ?? data.availabilityStatus.status);
    setNote(effective?.reason ?? data.availabilityStatus.reason ?? '');
    setFrom(dateInput(effective?.startAt ?? data.availabilityStatus.startAt));
    setUntil(dateInput(effective?.endAt ?? data.availabilityStatus.endAt));
    setReady(true);
  };

  useEffect(() => {
    void load().catch(() => setMessage('Could not load availability.'));
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const now = new Date();
      const today = dateInput(now);
      const desired = {
        availabilityStatus: status,
        reason: note.trim() || null,
        startAt: new Date(
          (status === 'unavailable' ? from : today) + 'T00:00:00'
        ).toISOString(),
        endAt:
          status === 'unavailable'
            ? new Date(until + 'T23:59:59.999').toISOString()
            : '9999-12-31T00:00:00.000Z',
      };
      const current = records.filter((record) => new Date(record.endAt) >= now);
      if (current[0]) await updateDoulaAvailability(current[0].id, desired);
      else await createDoulaAvailability(desired);
      await load();
      setMessage('Availability saved.');
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Could not save availability.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className='max-w-xl space-y-3'>
      <h2 className='text-xl font-semibold'>Availability</h2>
      <p className='text-sm'>
        Families see your scheduling information when your profile is approved
        and active.
      </p>
      <form onSubmit={save} className='space-y-4 rounded-lg border p-4'>
        <div>
          <Label htmlFor='availability_status'>Availability Status</Label>
          <select
            id='availability_status'
            className='block min-h-10 w-full rounded-md border bg-background px-3'
            value={status}
            onChange={(event) => setStatus(event.target.value as typeof status)}
          >
            <option value='available'>Available</option>
            <option value='unavailable'>Unavailable</option>
          </select>
        </div>
        <div>
          <Label htmlFor='availability_note'>Availability Note</Label>
          <Input
            id='availability_note'
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
        {status === 'unavailable' && (
          <div className='grid gap-3 sm:grid-cols-2'>
            <label>
              Unavailable from
              <Input
                type='date'
                required
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </label>
            <label>
              Unavailable until
              <Input
                type='date'
                required
                min={from}
                value={until}
                onChange={(event) => setUntil(event.target.value)}
              />
            </label>
          </div>
        )}
        <Button type='submit' disabled={!ready || saving}>
          Save Availability
        </Button>
        <p role='status'>{message}</p>
      </form>
    </section>
  );
}
