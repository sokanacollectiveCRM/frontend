import { buildUrl, fetchWithAuth } from '@/api/http';

export interface DoulaCredentialing {
  medicaid_ready: boolean;
  reasons: string[];
  gender_options: string[];
  medicaid_gender: string | null;
}

export type RosterStatus = 'not_on_roster' | 'submitted' | 'added' | 'dropped';
export type ExportFilter = 'full' | 'added' | 'dropped' | 'both';

export interface CredentialingSettings {
  medicaid_matching: {
    require_npi: boolean;
    require_siu_and_impact: boolean;
    require_liability_insurance: boolean;
    require_medicaid_ready: boolean;
  };
  medicaid_ready: { require_doc_approval: boolean };
  gender_options: string[];
  mcos: string[];
  coordinator_email: string;
  credential_expiration_reminder_days: number;
}

export interface CredentialingRow {
  profile: {
    id: string;
    full_name: string;
    email?: string | null;
    phone?: string | null;
    npi: string | null;
  };
  medicaid_ready: boolean;
  reasons: string[];
  docs_completed_at: string | null;
  documents: Array<{
    document_type: string;
    status: string;
    uploaded_at: string;
    expires_at: string | null;
  }>;
  expirations: Array<{ label: string; date: string }>;
  rosters: Array<{
    mco: string;
    status: RosterStatus;
    status_changed_at: string | null;
    note: string | null;
  }>;
}

export interface CredentialingView {
  settings: CredentialingSettings | null;
  rows: CredentialingRow[];
  today: string;
}

export interface ExportPreview {
  lastExportedAt: string | null;
  added: number;
  dropped: number;
  rowCount: number;
}

type RequestOptions = NonNullable<Parameters<typeof fetchWithAuth>[1]>;

async function request(path: string, options?: RequestOptions) {
  const response = await fetchWithAuth(buildUrl(path), options);
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(
      result.error || 'The credentialing request could not be completed.'
    );
  }
  return response;
}

function put(body: unknown): RequestOptions {
  return {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

const base = '/api/medicaid-credentialing';

export async function fetchDoulaCredentialing(): Promise<DoulaCredentialing> {
  return (await request('/api/doulas/profile/credentialing')).json();
}

export async function fetchCredentialingView(): Promise<CredentialingView> {
  return (await request(base)).json();
}

export async function saveCredentialingSettings(
  settings: CredentialingSettings
): Promise<void> {
  await request(base + '/settings', put(settings));
}

export async function saveRosterStatus(
  id: string,
  mco: string,
  status: RosterStatus,
  note: string
): Promise<void> {
  await request(
    base + '/roster/' + encodeURIComponent(id),
    put({ mco, status, note })
  );
}

export async function fetchMatchingCredentials(clientId: string): Promise<{
  medicaid: boolean;
  candidates: Array<{ id: string; reasons: string[] }>;
}> {
  return (
    await request(base + '/matching/' + encodeURIComponent(clientId))
  ).json();
}

function exportUrl(mco: string, change: ExportFilter, preview: boolean) {
  return (
    base +
    '/export?' +
    new URLSearchParams({ mco, change, preview: String(preview) }).toString()
  );
}

export async function previewRoster(
  mco: string,
  change: ExportFilter
): Promise<ExportPreview> {
  return (await request(exportUrl(mco, change, true))).json();
}

export async function downloadRoster(mco: string, change: ExportFilter) {
  const file = await (await request(exportUrl(mco, change, false))).blob();
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'medicaid-roster.csv';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
