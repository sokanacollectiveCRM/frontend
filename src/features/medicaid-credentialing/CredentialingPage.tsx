import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge } from '@/common/components/ui/badge';
import { Button } from '@/common/components/ui/button';
import { Input } from '@/common/components/ui/input';
import { Label } from '@/common/components/ui/label';
import {
  downloadRoster,
  fetchCredentialingView,
  previewRoster,
  saveCredentialingSettings,
  saveRosterStatus,
  type CredentialingRow,
  type CredentialingSettings,
  type CredentialingView,
  type ExportFilter,
  type ExportPreview,
  type RosterStatus,
} from './api';

const statusLabels: Record<RosterStatus, string> = {
  not_on_roster: 'Not on roster',
  submitted: 'Submitted',
  added: 'Added',
  dropped: 'Dropped',
};
const documentNames: Record<string, string> = {
  siu_med_certificate: 'SIU Med certificate',
  impact_approval_letter: 'IMPACT approval letter',
  liability_insurance_certificate: 'Liability insurance',
};
const gateLabels: Record<
  Exclude<keyof CredentialingSettings['medicaid_matching'], 'require_npi'>,
  string
> = {
  require_siu_and_impact: 'Require SIU and IMPACT',
  require_liability_insurance:
    'Require current liability insurance (ONB-03, pending decision)',
  require_medicaid_ready: 'Require Medicaid readiness',
};
const selectClass = 'min-h-10 rounded-md border bg-background px-2';

function SettingForm({
  settings,
  onSave,
}: {
  settings: CredentialingSettings;
  onSave: () => Promise<void>;
}) {
  const [draft, setDraft] = useState(settings);
  const [mcos, setMcos] = useState(settings.mcos.join('\n'));
  const [genders, setGenders] = useState(settings.gender_options.join('\n'));
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const lines = (value: string) =>
      value
        .split('\n')
        .map((item) => item.trim())
        .filter(Boolean);
    try {
      await saveCredentialingSettings({
        ...draft,
        mcos: lines(mcos),
        gender_options: lines(genders),
      });
      setMessage('Settings saved.');
      await onSave();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Could not save settings.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className='rounded-lg border p-4'>
      <summary className='cursor-pointer font-semibold'>
        Credentialing settings
      </summary>
      <form onSubmit={submit} className='mt-4 grid max-w-2xl gap-3'>
        <p className='text-sm text-muted-foreground'>
          Medicaid matching requires a valid National Provider Identifier (NPI).
        </p>
        {(Object.keys(gateLabels) as Array<keyof typeof gateLabels>).map(
          (key) => (
            <label key={key} className='flex items-center gap-2'>
              <input
                type='checkbox'
                checked={draft.medicaid_matching[key]}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    medicaid_matching: {
                      ...draft.medicaid_matching,
                      [key]: event.target.checked,
                    },
                  })
                }
              />
              {gateLabels[key]}
            </label>
          )
        )}
        <label className='flex items-center gap-2'>
          <input
            type='checkbox'
            checked={draft.medicaid_ready.require_doc_approval}
            onChange={(event) =>
              setDraft({
                ...draft,
                medicaid_ready: { require_doc_approval: event.target.checked },
              })
            }
          />{' '}
          Require document approval (ONB-07, pending decision)
        </label>
        <label>
          Roster gender options (ONB-04, pending provider fields)
          <textarea
            className='block w-full rounded border p-2'
            rows={3}
            value={genders}
            onChange={(event) => setGenders(event.target.value)}
          />
        </label>
        <label>
          MCO names (ONB-05, pending confirmed list)
          <textarea
            className='block w-full rounded border p-2'
            rows={3}
            value={mcos}
            onChange={(event) => setMcos(event.target.value)}
          />
        </label>
        <label>
          Expiration reminder days (ONB-08, pending decision)
          <Input
            type='number'
            required
            min={1}
            max={365}
            value={draft.credential_expiration_reminder_days}
            onChange={(event) =>
              setDraft({
                ...draft,
                credential_expiration_reminder_days: Number(event.target.value),
              })
            }
          />
        </label>
        <label>
          Coordinator notification email
          <Input
            type='email'
            required
            value={draft.coordinator_email}
            onChange={(event) =>
              setDraft({ ...draft, coordinator_email: event.target.value })
            }
          />
        </label>
        <div>
          <Button type='submit' disabled={busy}>
            Save Settings
          </Button>
        </div>
        <p role='status'>{message}</p>
      </form>
    </details>
  );
}

function RosterEditor({
  id,
  entry,
  onSave,
}: {
  id: string;
  entry: CredentialingRow['rosters'][number];
  onSave: () => Promise<void>;
}) {
  const [status, setStatus] = useState(entry.status);
  const [note, setNote] = useState(entry.note ?? '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function update(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await saveRosterStatus(id, entry.mco, status, note);
      setMessage('Roster status saved.');
      await onSave();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Could not save roster status.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={update}
      className='grid items-end gap-2 rounded border p-3 sm:grid-cols-[1fr_1fr_1fr_auto]'
    >
      <div>
        <p className='font-medium'>{entry.mco}</p>
        {entry.status_changed_at && (
          <p className='text-sm'>
            {new Date(entry.status_changed_at).toLocaleDateString()}
          </p>
        )}
      </div>
      <label className='flex flex-col text-sm'>
        Roster status
        <select
          className={selectClass}
          value={status}
          onChange={(event) => setStatus(event.target.value as RosterStatus)}
        >
          {Object.entries(statusLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className='text-sm'>
        Note
        <Input
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <Button type='submit' size='sm' variant='outline' disabled={busy}>
        Save Roster Status
      </Button>
      {message && (
        <p role='status' className='text-sm sm:col-span-full'>
          {message}
        </p>
      )}
    </form>
  );
}

export default function CredentialingPage() {
  const [params, setParams] = useSearchParams();
  const focused = params.get('doula');
  const [view, setView] = useState<CredentialingView | null>(null);
  const [scope, setScope] = useState('all');
  const [filter, setFilter] = useState('all');
  const [rosterFilter, setRosterFilter] = useState('all');
  const [change, setChange] = useState<ExportFilter>('full');
  const [preview, setPreview] = useState<ExportPreview | null>(null);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);

  const load = useCallback(async () => {
    try {
      setView(await fetchCredentialingView());
      setError('');
      setPreview(null);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Could not load credentials.'
      );
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    setPreview(null);
  }, [scope, change]);

  async function exportCsv(download: boolean) {
    const mco = view?.settings?.mcos.includes(scope) ? scope : 'all';
    setWorking(true);
    setError('');
    try {
      if (download) {
        await downloadRoster(mco, change);
        setPreview(null);
      } else {
        setPreview(await previewRoster(mco, change));
      }
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Could not export the roster.'
      );
    } finally {
      setWorking(false);
    }
  }

  const settings = view?.settings;
  const rows = view?.rows.filter((row) => {
    if (focused && row.profile.id !== focused) return false;
    if (
      rosterFilter !== 'all' &&
      !row.rosters.some(
        (entry) =>
          (scope === 'all' || entry.mco === scope) &&
          entry.status === rosterFilter
      )
    )
      return false;
    if (filter === 'complete')
      return Boolean(
        row.docs_completed_at &&
          Date.now() - Date.parse(row.docs_completed_at) <= 7 * 86_400_000
      );
    if (filter === 'expired')
      return row.expirations.some((item) => item.date <= view.today);
    if (filter === 'expiring')
      return row.expirations.some((item) => {
        const days =
          (Date.parse(item.date) - Date.parse(view.today)) / 86_400_000;
        return (
          days > 0 &&
          days <= (settings?.credential_expiration_reminder_days ?? 30)
        );
      });
    return true;
  });

  return (
    <main className='space-y-5 p-4 sm:p-6'>
      <h1 className='text-2xl font-semibold'>Medicaid Credentialing</h1>
      {error && (
        <p role='alert' className='text-red-800'>
          {error}
        </p>
      )}
      {!view && !error && <p role='status'>Loading credentials</p>}
      {view && (
        <>
          {settings && (
            <>
              <div className='flex flex-wrap items-end gap-3 rounded-lg border p-4'>
                <label className='flex flex-col gap-1 text-sm'>
                  MCO
                  <select
                    className={selectClass}
                    value={scope}
                    onChange={(event) => setScope(event.target.value)}
                  >
                    <option value='all'>All MCOs</option>
                    {settings.mcos.map((mco) => (
                      <option key={mco}>{mco}</option>
                    ))}
                  </select>
                </label>
                <label className='flex flex-col gap-1 text-sm'>
                  Credentials
                  <select
                    className={selectClass}
                    value={filter}
                    onChange={(event) => setFilter(event.target.value)}
                  >
                    <option value='all'>All credentials</option>
                    <option value='complete'>
                      Documents completed in the last 7 days
                    </option>
                    <option value='expiring'>
                      Expiring within{' '}
                      {settings.credential_expiration_reminder_days} days
                    </option>
                    <option value='expired'>Expired</option>
                  </select>
                </label>
                <label className='flex flex-col gap-1 text-sm'>
                  Roster status
                  <select
                    className={selectClass}
                    value={rosterFilter}
                    onChange={(event) => setRosterFilter(event.target.value)}
                  >
                    <option value='all'>All statuses</option>
                    {Object.entries(statusLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                {focused && (
                  <Button variant='outline' onClick={() => setParams({})}>
                    Show All Doulas
                  </Button>
                )}
              </div>
              <section
                className='space-y-3 rounded-lg border p-4'
                aria-label='Roster export'
              >
                <h2 className='font-semibold'>Roster Export</h2>
                <div className='flex flex-wrap items-end gap-3'>
                  <div>
                    <Label htmlFor='roster-export-filter'>
                      Export population
                    </Label>
                    <select
                      id='roster-export-filter'
                      className={'block ' + selectClass}
                      value={change}
                      onChange={(event) =>
                        setChange(event.target.value as ExportFilter)
                      }
                    >
                      <option value='full'>All Medicaid-ready doulas</option>
                      <option value='added'>Added since last export</option>
                      <option value='dropped'>Dropped since last export</option>
                      <option value='both'>
                        Added and dropped since last export
                      </option>
                    </select>
                  </div>
                  <Button
                    variant='outline'
                    disabled={working}
                    onClick={() => void exportCsv(false)}
                  >
                    Preview
                  </Button>
                  <Button
                    disabled={working || !preview}
                    onClick={() => void exportCsv(true)}
                  >
                    Download CSV
                  </Button>
                </div>
                {preview && (
                  <p role='status' className='text-sm'>
                    {preview.rowCount} rows. {preview.added} added and{' '}
                    {preview.dropped} dropped since{' '}
                    {preview.lastExportedAt
                      ? new Date(preview.lastExportedAt).toLocaleString()
                      : 'roster tracking began'}
                    .
                  </p>
                )}
              </section>
              <SettingForm settings={settings} onSave={load} />
            </>
          )}
          {!rows?.length && <p>No doulas match these filters.</p>}
          {rows?.map((row) => (
            <article
              key={row.profile.id}
              className='space-y-3 rounded-lg border p-4'
            >
              <div className='flex flex-wrap items-center gap-2'>
                <h2 className='text-lg font-semibold'>
                  {row.profile.full_name}
                </h2>
                <Badge variant='outline' title={row.reasons.join(', ')}>
                  {row.medicaid_ready ? 'Medicaid ready' : 'Not Medicaid ready'}
                </Badge>
                <span className='text-sm'>
                  {[
                    row.profile.email,
                    row.profile.phone,
                    row.profile.npi && 'NPI ' + row.profile.npi,
                  ]
                    .filter(Boolean)
                    .join(' | ')}
                </span>
              </div>
              {!!row.reasons.length && (
                <p className='text-sm'>{row.reasons.join(' ? ')}</p>
              )}
              <ul className='text-sm'>
                {row.documents.map((doc) => (
                  <li key={doc.document_type}>
                    {documentNames[doc.document_type]} ? {doc.status}{' '}
                    {doc.uploaded_at &&
                      '? Uploaded ' + String(doc.uploaded_at).slice(0, 10)}
                    {doc.expires_at && ' ? Expires ' + doc.expires_at}
                  </li>
                ))}
                {row.expirations
                  .filter((item) => item.label === 'Listed certification')
                  .map((entry, index) => (
                    <li key={index}>
                      {entry.label} ? Expires {entry.date}
                    </li>
                  ))}
              </ul>
              {row.rosters
                .filter((entry) => scope === 'all' || entry.mco === scope)
                .map((entry) => (
                  <RosterEditor
                    key={entry.mco + String(entry.status_changed_at)}
                    id={row.profile.id}
                    entry={entry}
                    onSave={load}
                  />
                ))}
            </article>
          ))}
        </>
      )}
    </main>
  );
}
