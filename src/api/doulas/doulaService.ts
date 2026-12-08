import {
  GUSTO_DOULA_DOCUMENT_TYPES,
  REQUIRED_DOULA_DOCUMENT_TYPES,
  UPLOADABLE_DOULA_DOCUMENT_TYPES,
  PORTAL_DOULA_DOCUMENT_TYPES,
  isRequiredDocument,
} from '@/domain/documentPolicy';
export {
  REQUIRED_DOULA_DOCUMENT_TYPES,
  OPTIONAL_DOULA_DOCUMENT_TYPES,
  PORTAL_DOULA_DOCUMENT_TYPES,
} from '@/domain/documentPolicy';
import { validateDocumentFile } from '@/common/utils/documentUpload';
// API service functions for Doula Dashboard
// Base URL: http://localhost:5050/api
import { buildUrl, fetchWithAuth } from '@/api/http';
import { logHttpFailure } from '@/utils/safeLog';
import { apiBaseUrl } from '@/config/env';
import {
  normalizeHourType,
  type HourType,
} from '@/features/hours/data/hour-types';

const API_BASE = `${apiBaseUrl}/api`;

// ============================================
// 1. Doula Profile Management
// ============================================

export interface Certification {
  name: string;
  issuingOrganization: string;
  expiration_date: string | null;
  no_expiration: boolean;
  /** Historical data retained without an editable field. */
  year?: string;
}
export async function submitDoulaProfile(): Promise<{
  profile_submitted_at: string;
}> {
  const response = await fetchWithAuth(`${API_BASE}/doulas/profile/submit`, {
    method: 'POST',
    credentials: 'include',
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error || 'Could not submit profile.');
  return result;
}

export interface DoulaProfile {
  date_of_birth?: string | null;
  npi?: string | null;
  business_name?: string | null;
  first_session_completed_at?: string | null;
  phone_number?: string | null;
  certifications?: Certification[];
  profile_submitted_at?: string | null;
  profile_review_status?:
    | 'draft'
    | 'submitted'
    | 'changes_requested'
    | 'approved';
  profile_review_reason?: string | null;
  profile_review_version?: number;
  id: string;
  email: string;
  firstname: string;
  lastname: string;
  fullName: string;
  role: string;
  address: string;
  unit_number?: string | null;
  city: string;
  state: string;
  country: string;
  zip_code: number | string;
  profile_picture: string | null;
  account_status: string;
  business: string;
  bio: string;
  scheduling_url?: string;
  availability_status?: string;
  availability_note?: string;
  unavailable_from?: string;
  unavailable_until?: string;
  gender?: string;
  pronouns?: string;
  race_ethnicity?: string[];
  /**
   * Languages spoken other than English.
   * Stored as an array of strings for readability in exports/reports.
   */
  languages_other_than_english?: string[];
  race_ethnicity_other?: string;
  other_demographic_details?: string;
  created_at: string;
  updatedAt: string;
}

export async function getDoulaProfile(): Promise<DoulaProfile> {
  const response = await fetchWithAuth(`${API_BASE}/doulas/profile`, {
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
  });

  if (!response.ok) {
    const error = await response
      .json()
      .catch(() => ({ error: 'Failed to fetch profile' }));
    throw new Error(error.error || 'Failed to fetch profile');
  }

  const result = await response.json();
  // Handle both {success: true, profile: {...}} and direct profile object
  return result.profile || result;
}

export interface UpdateProfileData {
  date_of_birth?: string;
  npi?: string;
  business_name?: string;
  medicaid_gender?: string;
  phone_number?: string;
  certifications?: Certification[];
  firstname?: string;
  lastname?: string;
  address?: string;
  unit_number?: string;
  city?: string;
  state?: string;
  country?: string;
  zip_code?: string;
  business?: string;
  bio?: string;
  scheduling_url?: string;
  availability_status?: string;
  availability_note?: string;
  unavailable_from?: string;
  unavailable_until?: string;
  gender?: string;
  pronouns?: string;
  race_ethnicity?: string[];
  languages_other_than_english?: string[];
  race_ethnicity_other?: string;
  other_demographic_details?: string;
}

export interface DoulaAvailabilityRecord {
  id: string;
  doulaId: string;
  startAt: string;
  endAt: string;
  availabilityStatus: 'available' | 'unavailable';
  reason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DoulaAvailabilitySummary {
  status: 'available' | 'unavailable';
  reason: string | null;
  startAt: string | null;
  endAt: string | null;
}

export interface DoulaAvailabilityResponse {
  availabilityStatus: DoulaAvailabilitySummary;
  records: DoulaAvailabilityRecord[];
}

export interface SaveDoulaAvailabilityData {
  startAt: string;
  endAt: string;
  availabilityStatus: 'available' | 'unavailable';
  reason?: string | null;
}

/**
 * Upload doula profile picture (headshot)
 * POST /api/doulas/profile/picture
 */
export async function uploadDoulaProfilePicture(
  file: File
): Promise<DoulaProfile> {
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Invalid file type. Allowed: JPEG, PNG, WebP');
  }
  const maxSize = 5 * 1024 * 1024; // 5MB
  if (file.size > maxSize) {
    throw new Error('File size exceeds 5MB limit');
  }

  const formData = new FormData();
  formData.append('profile_picture', file);

  const response = await fetchWithAuth(`${API_BASE}/doulas/profile/picture`, {
    method: 'POST',
    credentials: 'include',
    body: formData,
  });

  if (!response.ok) {
    const errorData = await response
      .json()
      .catch(() => ({ error: 'Failed to upload profile picture' }));
    throw new Error(errorData.error || 'Failed to upload profile picture');
  }

  const result = await response.json();
  return result.profile || result;
}

export async function updateDoulaProfile(
  data: UpdateProfileData,
  options: { autosave?: boolean } = {}
): Promise<DoulaProfile> {
  // Log the payload being sent

  const response = await fetchWithAuth(`${API_BASE}/doulas/profile`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(options.autosave ? { 'X-Profile-Autosave': 'true' } : {}),
    },
    credentials: 'include', // Ensure cookies are sent
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const errorText = await response.text();
    logHttpFailure('doula-api', 'update_doula_profile', response.status);
    let error;
    try {
      error = JSON.parse(errorText);
    } catch {
      error = { error: 'Failed to update profile' };
    }
    throw new Error(error.error || error.message || 'Failed to update profile');
  }

  const result = await response.json();

  // Handle both {success: true, profile: {...}} and direct profile object
  const profile = result.profile || result;

  return profile;
}

function mapDoulaAvailabilityRecord(
  input: Record<string, unknown>
): DoulaAvailabilityRecord {
  return {
    id: String(input.id ?? ''),
    doulaId: String(input.doulaId ?? input.doula_id ?? ''),
    startAt: String(input.startAt ?? input.start_at ?? ''),
    endAt: String(input.endAt ?? input.end_at ?? ''),
    availabilityStatus:
      String(
        input.availabilityStatus ?? input.availability_status ?? 'available'
      ) === 'unavailable'
        ? 'unavailable'
        : 'available',
    reason:
      input.reason === null || input.reason === undefined
        ? null
        : String(input.reason),
    createdAt: String(input.createdAt ?? input.created_at ?? ''),
    updatedAt: String(input.updatedAt ?? input.updated_at ?? ''),
  };
}

export async function getDoulaAvailability(): Promise<DoulaAvailabilityResponse> {
  const response = await fetchWithAuth(buildUrl('/api/doulas/availability'), {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    throw new Error(errorText || 'Failed to fetch availability');
  }

  const raw = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  const summary =
    raw.availabilityStatus && typeof raw.availabilityStatus === 'object'
      ? (raw.availabilityStatus as Record<string, unknown>)
      : {};
  const records = Array.isArray(raw.records) ? raw.records : [];

  return {
    availabilityStatus: {
      status:
        String(summary.status ?? 'available') === 'unavailable'
          ? 'unavailable'
          : 'available',
      reason:
        summary.reason === null || summary.reason === undefined
          ? null
          : String(summary.reason),
      startAt:
        summary.startAt === null || summary.startAt === undefined
          ? null
          : String(summary.startAt),
      endAt:
        summary.endAt === null || summary.endAt === undefined
          ? null
          : String(summary.endAt),
    },
    records: records
      .filter(
        (entry): entry is Record<string, unknown> =>
          !!entry && typeof entry === 'object'
      )
      .map(mapDoulaAvailabilityRecord),
  };
}

export async function createDoulaAvailability(
  data: SaveDoulaAvailabilityData
): Promise<DoulaAvailabilityRecord> {
  const response = await fetchWithAuth(buildUrl('/api/doulas/availability'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    throw new Error(errorText || 'Failed to create availability');
  }

  const raw = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  const record =
    raw.record && typeof raw.record === 'object'
      ? (raw.record as Record<string, unknown>)
      : raw;
  return mapDoulaAvailabilityRecord(record);
}

export async function updateDoulaAvailability(
  availabilityId: string,
  data: SaveDoulaAvailabilityData
): Promise<DoulaAvailabilityRecord> {
  const response = await fetchWithAuth(
    buildUrl(`/api/doulas/availability/${encodeURIComponent(availabilityId)}`),
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }
  );

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    throw new Error(errorText || 'Failed to update availability');
  }

  const raw = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  const record =
    raw.record && typeof raw.record === 'object'
      ? (raw.record as Record<string, unknown>)
      : raw;
  return mapDoulaAvailabilityRecord(record);
}

export async function deleteDoulaAvailability(
  availabilityId: string
): Promise<void> {
  const response = await fetchWithAuth(
    buildUrl(`/api/doulas/availability/${encodeURIComponent(availabilityId)}`),
    {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
    }
  );

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    throw new Error(errorText || 'Failed to delete availability');
  }
}

// ============================================
// 2. Document Management (Mandatory Doula Documents)
// ============================================

export type RequiredDocumentType =
  (typeof REQUIRED_DOULA_DOCUMENT_TYPES)[number];

export const RETIRED_DOULA_DOCUMENT_TYPES = [] as const;

export type PortalDocumentType = (typeof PORTAL_DOULA_DOCUMENT_TYPES)[number];

export type DocumentType =
  | (typeof UPLOADABLE_DOULA_DOCUMENT_TYPES)[number]
  | (typeof GUSTO_DOULA_DOCUMENT_TYPES)[number]
  | (typeof RETIRED_DOULA_DOCUMENT_TYPES)[number];

export interface DoulaDocumentMeta {
  label: string;
  required: boolean;
  helperText?: string;
  multiple?: boolean;
  retired?: boolean;
}

const DOCUMENT_META: Record<
  DocumentType,
  Omit<DoulaDocumentMeta, 'required'>
> = {
  siu_med_certificate: { label: 'SIU Med certificate' },
  impact_approval_letter: { label: 'IMPACT approval letter' },
  cpr: { label: 'CPR' },
  hipaa: { label: 'HIPAA' },
  training_certificate: {
    label: 'Doula training certificate',
  },
  liability_insurance_certificate: {
    label: 'Liability insurance',
    helperText: 'Collected for Medicaid rosters. Matching rules are pending.',
  },
  illinois_medicaid_certification: {
    label: 'Illinois Medicaid certification',
  },
  miscellaneous: {
    label: 'Miscellaneous documents',
    multiple: true,
  },
  license: {
    label: 'License',
  },
  other: {
    label: 'Other',
  },
  background_check: {
    label: 'Background check',
    retired: true,
  },
  w9: {
    label: 'W-9',
  },
  direct_deposit_form: {
    label: 'Direct deposit form',
  },
};

export const DOULA_DOCUMENT_META = Object.fromEntries(
  Object.entries(DOCUMENT_META).map(([type, meta]) => [
    type,
    { ...meta, required: isRequiredDocument(type) },
  ])
) as Record<DocumentType, DoulaDocumentMeta>;

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> =
  Object.fromEntries(
    Object.entries(DOULA_DOCUMENT_META).map(([type, meta]) => [
      type,
      meta.label,
    ])
  ) as Record<DocumentType, string>;

export function isRetiredDoulaDocumentType(type: string): boolean {
  return (RETIRED_DOULA_DOCUMENT_TYPES as readonly string[]).includes(type);
}

export const DOCUMENT_STATUS_LABELS: Record<string, string> = {
  missing: 'Missing',
  uploaded: 'Uploaded',
  approved: 'Approved',
  rejected: 'Rejected',
  pending: 'Uploaded',
};

export const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024; // 10MB
export const ALLOWED_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
];

export interface DoulaDocument {
  id: string;
  documentType: DocumentType;
  fileName: string;
  fileUrl: string | null;
  fileSize: number;
  mimeType?: string;
  uploadedAt: string;
  expirationDate?: string | null;
  status: 'missing' | 'uploaded' | 'approved' | 'rejected' | 'pending';
  notes?: string | null;
  rejectionReason?: string | null;
}

export interface DocumentCompletenessItem {
  document_type: string;
  status: string;
  document_id?: string;
  file_name?: string;
  uploaded_at?: string;
  rejection_reason?: string;
}

export interface DocumentCompleteness {
  total_required: number;
  total_complete: number;
  missing_types: string[];
  has_all_required_documents: boolean;
  can_be_active: boolean;
  items: DocumentCompletenessItem[];
}

function readDocumentField(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

function parseDoulaDocumentRow(raw: unknown): DocumentCompletenessItem | null {
  const doc = (raw ?? {}) as Record<string, unknown>;
  const documentType = readDocumentField(doc.document_type ?? doc.documentType);
  if (!documentType) return null;
  const documentId = doc.id ?? doc.document_id ?? doc.documentId;
  const fileName = doc.file_name ?? doc.fileName;
  const uploadedAt = doc.uploaded_at ?? doc.uploadedAt ?? doc.created_at;
  const rejectionReason = doc.rejection_reason ?? doc.rejectionReason;
  return {
    document_type: documentType,
    status: typeof doc.status === 'string' ? doc.status : 'uploaded',
    document_id: typeof documentId === 'string' ? documentId : undefined,
    file_name: typeof fileName === 'string' ? fileName : undefined,
    uploaded_at: typeof uploadedAt === 'string' ? uploadedAt : undefined,
    rejection_reason:
      typeof rejectionReason === 'string' ? rejectionReason : undefined,
  };
}

export function partitionDoulaDocuments(data: {
  documents?: unknown[] | null;
  completeness?: Partial<DocumentCompleteness> | null;
  visibleDocumentTypes?: string[];
}): {
  active: DocumentCompletenessItem[];
  archived: DocumentCompletenessItem[];
  canBeActive: boolean;
  totalComplete: number;
  totalRequired: number;
} {
  const documents = (data.documents ?? [])
    .map(parseDoulaDocumentRow)
    .filter((row): row is DocumentCompletenessItem => row !== null);
  const completenessItems = (data.completeness?.items ?? [])
    .map(parseDoulaDocumentRow)
    .filter((row): row is DocumentCompletenessItem => row !== null);
  const completenessByType = new Map(
    completenessItems.map((item) => [item.document_type, item])
  );
  const portalTypes = new Set<string>(PORTAL_DOULA_DOCUMENT_TYPES);
  const active: DocumentCompletenessItem[] = [];

  for (const type of PORTAL_DOULA_DOCUMENT_TYPES.filter(
    (type) =>
      !data.visibleDocumentTypes || data.visibleDocumentTypes.includes(type)
  )) {
    const matches = documents.filter((doc) => doc.document_type === type);
    const meta = DOULA_DOCUMENT_META[type];
    if (meta.multiple) {
      active.push(
        ...(matches.length > 0
          ? matches
          : [{ document_type: type, status: 'missing' }])
      );
      continue;
    }
    const document = matches[0];
    const completeness = completenessByType.get(type);
    if (document) {
      active.push({
        ...completeness,
        ...document,
        document_type: type,
        status: document.status || completeness?.status || 'uploaded',
      });
    } else {
      active.push(
        completeness ?? {
          document_type: type,
          status: 'missing',
        }
      );
    }
  }

  for (const document of documents) {
    if (portalTypes.has(document.document_type)) continue;
    if (isRetiredDoulaDocumentType(document.document_type)) continue;
    active.push(document);
  }

  return {
    active,
    archived: documents.filter((doc) =>
      isRetiredDoulaDocumentType(doc.document_type)
    ),
    canBeActive: data.completeness?.can_be_active ?? false,
    totalComplete: data.completeness?.total_complete ?? 0,
    totalRequired:
      data.completeness?.total_required ?? REQUIRED_DOULA_DOCUMENT_TYPES.length,
  };
}

export type BackgroundCheckOutcome = 'not_cleared' | 'cleared' | 'rejected';

export interface BackgroundCheck {
  status:
    | BackgroundCheckOutcome
    | 'form_needed'
    | 'form_received'
    | 'sent_to_state';
  setAt: string | null;
  setBy: string | null;
}
export async function setDoulaBackgroundCheck(
  doulaId: string,
  status: BackgroundCheckOutcome
): Promise<void> {
  const response = await fetchWithAuth(
    buildUrl(
      `/api/admin/doulas/${encodeURIComponent(doulaId)}/background-check`
    ),
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    }
  );
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || 'Could not update background check.');
  }
}
export interface DocumentsResponse {
  backgroundCheck?: BackgroundCheck;
  canManageBackgroundCheck?: boolean;
  visibleDocumentTypes?: string[];
  documents: DoulaDocument[];
  completeness?: DocumentCompleteness;
}

export interface UploadDocumentResponse {
  success: boolean;
  document: DoulaDocument;
}

export interface UpdateDoulaDocumentMetadataData {
  fileName?: string;
  documentType?: DocumentType;
}

export async function uploadDocument(
  file: File,
  documentType: DocumentType,
  notes?: string,
  expirationDate?: string
): Promise<UploadDocumentResponse> {
  await validateDocumentFile(file);

  const formData = new FormData();
  // Backend expects: 'file' for the file, 'document_type' (snake_case) for the type
  formData.append('file', file);
  formData.append('document_type', documentType);
  if (expirationDate) formData.append('expires_at', expirationDate);
  if (notes && notes.trim()) {
    formData.append('notes', notes);
  }

  const response = await fetchWithAuth(`${API_BASE}/doulas/documents`, {
    method: 'POST',
    credentials: 'include',
    body: formData,
  });

  if (!response.ok) {
    const errorData = await response
      .json()
      .catch(() => ({ error: 'Failed to upload document' }));
    logHttpFailure('doula-api', 'upload_doula_document', response.status);
    throw new Error(
      errorData.error || errorData.message || 'Failed to upload document'
    );
  }

  return response.json();
}

export async function getDoulaDocuments(): Promise<DocumentsResponse> {
  const response = await fetchWithAuth(`${API_BASE}/doulas/documents`, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
  });

  if (!response.ok) {
    const error = await response
      .json()
      .catch(() => ({ error: 'Failed to fetch documents' }));
    throw new Error(error.error || 'Failed to fetch documents');
  }

  const data = await response.json();
  const documents: DoulaDocument[] = Array.isArray(data.documents)
    ? data.documents
    : Array.isArray(data)
      ? data
      : (data?.documents ?? data?.data ?? []);
  const completeness = data?.completeness ?? null;

  return {
    documents: documents.map((d: any) => ({
      id: d.id,
      documentType: d.documentType ?? d.document_type,
      fileName: d.fileName ?? d.file_name,
      fileUrl: d.fileUrl ?? d.file_url ?? null,
      fileSize: d.fileSize ?? d.file_size ?? 0,
      mimeType: d.mimeType ?? d.mime_type,
      uploadedAt: d.uploadedAt ?? d.uploaded_at ?? d.created_at,
      expirationDate: (d.expiresAt ?? d.expires_at)?.slice(0, 10) ?? null,
      status: d.status === 'pending' ? 'uploaded' : (d.status ?? 'missing'),
      notes: d.notes ?? null,
      rejectionReason: d.rejectionReason ?? d.rejection_reason ?? null,
    })),
    completeness: completeness || undefined,
    backgroundCheck: data.backgroundCheck,
  };
}

export async function deleteDoulaDocument(documentId: string): Promise<void> {
  const response = await fetchWithAuth(
    `${API_BASE}/doulas/documents/${documentId}`,
    {
      method: 'DELETE',
      credentials: 'include',
    }
  );

  if (!response.ok) {
    const error = await response
      .json()
      .catch(() => ({ error: 'Failed to delete document' }));
    throw new Error(error.error || 'Failed to delete document');
  }
}

export async function updateDoulaDocumentMetadata(
  documentId: string,
  data: UpdateDoulaDocumentMetadataData
): Promise<DoulaDocument> {
  const payload: Record<string, string> = {};
  if (typeof data.fileName === 'string') {
    const trimmedName = data.fileName.trim();
    if (!trimmedName) {
      throw new Error('File name is required');
    }
    payload.file_name = trimmedName;
  }
  if (typeof data.documentType === 'string') {
    if (isRetiredDoulaDocumentType(data.documentType)) {
      throw new Error(
        `${DOULA_DOCUMENT_META[data.documentType].label} uploads are no longer accepted.`
      );
    }
    payload.document_type = data.documentType;
  }
  if (Object.keys(payload).length === 0) {
    throw new Error('No document metadata changes provided');
  }
  const response = await fetchWithAuth(
    `${API_BASE}/doulas/documents/${documentId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    }
  );

  if (!response.ok) {
    const error = await response
      .json()
      .catch(() => ({ error: 'Failed to update document' }));
    throw new Error(error.error || 'Failed to update document');
  }

  const dataJson = await response.json();
  const document = dataJson?.document ?? dataJson;
  return {
    id: document.id,
    documentType: document.documentType ?? document.document_type,
    fileName: document.fileName ?? document.file_name,
    fileUrl: document.fileUrl ?? document.file_url ?? null,
    fileSize: document.fileSize ?? document.file_size ?? 0,
    mimeType: document.mimeType ?? document.mime_type,
    uploadedAt:
      document.uploadedAt ?? document.uploaded_at ?? document.created_at,
    status:
      document.status === 'pending'
        ? 'uploaded'
        : (document.status ?? 'missing'),
    notes: document.notes ?? null,
    rejectionReason:
      document.rejectionReason ?? document.rejection_reason ?? null,
  };
}

// Admin document APIs
export async function getAdminDoulaDocuments(
  doulaId: string
): Promise<DocumentsResponse> {
  const url = buildUrl(
    `/api/admin/doulas/${encodeURIComponent(doulaId)}/documents`
  );
  const response = await fetchWithAuth(url, {
    headers: { 'Content-Type': 'application/json' },
  });
  if (!response.ok) {
    const error = await response
      .json()
      .catch(() => ({ error: 'Failed to fetch documents' }));
    throw new Error(
      (error as { error?: string }).error || 'Failed to fetch documents'
    );
  }
  const data = await response.json();
  return {
    documents: data.documents ?? [],
    backgroundCheck: data.backgroundCheck,
    canManageBackgroundCheck: data.canManageBackgroundCheck,
    visibleDocumentTypes: data.visibleDocumentTypes,
    completeness: data.completeness,
  };
}

export async function reviewDoulaDocument(
  doulaId: string,
  documentId: string,
  status: 'approved' | 'rejected',
  rejectionReason?: string
): Promise<void> {
  const url = buildUrl(
    `/api/admin/doulas/${encodeURIComponent(doulaId)}/documents/${encodeURIComponent(documentId)}/review`
  );
  const response = await fetchWithAuth(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      status,
      rejection_reason: rejectionReason || undefined,
    }),
  });
  if (!response.ok) {
    const error = await response
      .json()
      .catch(() => ({ error: 'Failed to review document' }));
    throw new Error(
      (error as { error?: string }).error || 'Failed to review document'
    );
  }
}

export async function getDoulaDocumentUrl(
  doulaId: string,
  documentId: string
): Promise<string> {
  const url = buildUrl(
    `/api/admin/doulas/${encodeURIComponent(doulaId)}/documents/${encodeURIComponent(documentId)}/url`
  );
  const response = await fetchWithAuth(url);
  if (!response.ok) {
    const error = await response
      .json()
      .catch(() => ({ error: 'Failed to get document URL' }));
    throw new Error(
      (error as { error?: string }).error || 'Failed to get document URL'
    );
  }
  const data = await response.json();
  return data.url;
}

// ============================================
// 3. Assigned Clients
// ============================================

export interface AssignedClientLite {
  id: string;
  firstname: string;
  lastname: string;
  email: string;
  phone: string;
  dueDate: string;
  status: string;
}

export interface AssignedClientDetailed extends AssignedClientLite {
  address?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  healthHistory?: string;
  allergies?: string;
  hospital?: string;
  birthOutcomesInduction?: boolean;
  birthOutcomesDeliveryType?: string;
  birthOutcomesMedicationsUsed?: string[];
  // ... more fields as needed
}

export async function getAssignedClients(
  detailed = false
): Promise<AssignedClientLite[] | AssignedClientDetailed[]> {
  const url = `${API_BASE}/doulas/clients?detailed=${detailed}`;

  const response = await fetchWithAuth(url, {
    headers: {
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    logHttpFailure('doula-api', 'get_assigned_clients', response.status);
    let error;
    try {
      error = JSON.parse(errorText);
    } catch {
      error = { error: 'Failed to fetch clients' };
    }
    throw new Error(error.error || error.message || 'Failed to fetch clients');
  }

  const data = await response.json();

  // Handle multiple response formats
  let clientsArray: any[] = [];

  if (data?.success && Array.isArray(data.data)) {
    clientsArray = data.data;
  } else if (data?.success && Array.isArray(data.clients)) {
    clientsArray = data.clients;
  } else if (Array.isArray(data)) {
    clientsArray = data;
  } else if (data?.data && Array.isArray(data.data)) {
    clientsArray = data.data;
  } else if (data?.clients && Array.isArray(data.clients)) {
    clientsArray = data.clients;
  } else {
    console.warn('Unexpected response format:', data);
    return [];
  }

  // Transform the response to match the expected interface
  // Backend returns {id, user: {firstname, lastname, email, ...}, status, ...}
  // We need to flatten it to {id, firstname, lastname, email, status, ...}
  const transformedClients = clientsArray.map((client) => {
    // If client has a nested user object, flatten it
    if (client.user) {
      return {
        id: client.id,
        firstname: client.user.firstname || client.user.firstName || '',
        lastname: client.user.lastname || client.user.lastName || '',
        email: client.user.email || '',
        phone:
          client.user.phone || client.user.phoneNumber || client.phone || '',
        dueDate:
          client.user.due_date || client.dueDate || client.due_date || '',
        status: client.status || client.user.status || 'matching',
        // Detailed fields
        address: client.user.address || client.address || '',
        city: client.user.city || client.city || '',
        state: client.user.state || client.state || '',
        zipCode:
          client.user.zip_code || client.zipCode || client.zip_code || '',
        healthHistory: client.user.health_history || client.healthHistory || '',
        allergies: client.user.allergies || client.allergies || '',
        hospital: client.user.hospital || client.hospital || '',
        birthOutcomesInduction:
          client.user.birth_outcomes_induction ??
          client.user.birthOutcomesInduction ??
          client.birth_outcomes_induction ??
          client.birthOutcomesInduction ??
          undefined,
        birthOutcomesDeliveryType:
          client.user.birth_outcomes_delivery_type ||
          client.user.birthOutcomesDeliveryType ||
          client.birth_outcomes_delivery_type ||
          client.birthOutcomesDeliveryType ||
          '',
        birthOutcomesMedicationsUsed:
          client.user.birth_outcomes_medications_used ||
          client.user.birthOutcomesMedicationsUsed ||
          client.birth_outcomes_medications_used ||
          client.birthOutcomesMedicationsUsed ||
          [],
        serviceNeeded: client.serviceNeeded || client.user.service_needed || '',
      };
    }
    // If already flattened, return as is
    return {
      id: client.id,
      firstname: client.firstname || client.firstName || '',
      lastname: client.lastname || client.lastName || '',
      email: client.email || '',
      phone: client.phone || client.phoneNumber || '',
      dueDate: client.dueDate || client.due_date || '',
      status: client.status || 'matching',
      address: client.address || '',
      city: client.city || '',
      state: client.state || '',
      zipCode: client.zipCode || client.zip_code || '',
      healthHistory: client.healthHistory || client.health_history || '',
      allergies: client.allergies || '',
      hospital: client.hospital || '',
      birthOutcomesInduction:
        client.birthOutcomesInduction ??
        client.birth_outcomes_induction ??
        undefined,
      birthOutcomesDeliveryType:
        client.birthOutcomesDeliveryType ||
        client.birth_outcomes_delivery_type ||
        '',
      birthOutcomesMedicationsUsed:
        client.birthOutcomesMedicationsUsed ||
        client.birth_outcomes_medications_used ||
        [],
      serviceNeeded: client.serviceNeeded || client.service_needed || '',
    };
  });

  return transformedClients;
}

export async function getAssignedClientDetails(
  clientId: string,
  detailed = false
): Promise<AssignedClientLite | AssignedClientDetailed> {
  const response = await fetchWithAuth(
    `${API_BASE}/doulas/clients/${clientId}?detailed=${detailed}`,
    {
      headers: {
        'Content-Type': 'application/json',
      },
    }
  );

  if (!response.ok) {
    const error = await response
      .json()
      .catch(() => ({ error: 'Failed to fetch client details' }));
    throw new Error(error.error || 'Failed to fetch client details');
  }

  const payload = await response.json();
  const raw = payload?.data ?? payload;
  const source = raw?.user && typeof raw.user === 'object' ? raw.user : raw;

  return {
    id: String(raw?.id ?? source?.id ?? clientId),
    firstname: String(source?.firstname ?? source?.first_name ?? ''),
    lastname: String(source?.lastname ?? source?.last_name ?? ''),
    email: String(source?.email ?? ''),
    phone: String(
      source?.phone ?? source?.phoneNumber ?? source?.phone_number ?? ''
    ),
    dueDate: String(source?.dueDate ?? source?.due_date ?? ''),
    status: String(raw?.status ?? source?.status ?? 'matching'),
    address: String(source?.address ?? source?.address_line1 ?? ''),
    city: String(source?.city ?? ''),
    state: String(source?.state ?? ''),
    zipCode: String(source?.zipCode ?? source?.zip_code ?? ''),
    healthHistory: String(
      source?.healthHistory ?? source?.health_history ?? ''
    ),
    allergies: String(source?.allergies ?? ''),
    hospital: String(source?.hospital ?? ''),
    birthOutcomesInduction:
      source?.birthOutcomesInduction ??
      source?.birth_outcomes_induction ??
      undefined,
    birthOutcomesDeliveryType: String(
      source?.birthOutcomesDeliveryType ??
        source?.birth_outcomes_delivery_type ??
        ''
    ),
    birthOutcomesMedicationsUsed: Array.isArray(
      source?.birthOutcomesMedicationsUsed ??
        source?.birth_outcomes_medications_used
    )
      ? ((source?.birthOutcomesMedicationsUsed ??
          source?.birth_outcomes_medications_used) as string[])
      : [],
  };
}

// ============================================
// 4. Hours Logging
// ============================================

export interface HoursEntry {
  id: string;
  client: {
    id: string;
    firstname: string;
    lastname: string;
  };
  startTime: string;
  endTime: string;
  hours: number;
  type: HourType;
  note: string | null;
  createdAt: string;
}

export interface LogHoursData {
  clientId: string;
  startTime: string; // ISO 8601 format
  endTime: string; // ISO 8601 format
  type: Exclude<HourType, 'unknown'>;
  note?: string;
}

export type UpdateHoursData = Partial<LogHoursData>;

export async function logHours(data: LogHoursData): Promise<HoursEntry> {
  const response = await fetchWithAuth(`${API_BASE}/doulas/hours`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const error = await response
      .json()
      .catch(() => ({ error: 'Failed to log hours' }));
    throw new Error(error.error || 'Failed to log hours');
  }

  return response.json();
}

export async function updateHours(
  hourId: string,
  data: UpdateHoursData
): Promise<HoursEntry> {
  const response = await fetchWithAuth(`${API_BASE}/doulas/hours/${hourId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const error = await response
      .json()
      .catch(() => ({ error: 'Failed to update hours' }));
    throw new Error(error.error || 'Failed to update hours');
  }

  return response.json();
}

export async function getDoulaHours(): Promise<HoursEntry[]> {
  // Bust browser conditional caching to avoid 304 + empty-body parsing issues.
  const url = `${API_BASE}/doulas/hours?_=${Date.now()}`;
  const response = await fetchWithAuth(url, {
    cache: 'no-store',
  });

  if (response.status === 304) {
    return [];
  }

  if (!response.ok) {
    const error = await response
      .json()
      .catch(() => ({ error: 'Failed to fetch hours' }));
    throw new Error(error.error || 'Failed to fetch hours');
  }

  const data = await response.json();

  let hoursArray: any[] = [];
  if (Array.isArray(data)) {
    hoursArray = data;
  } else if (data?.success && Array.isArray(data.hours)) {
    hoursArray = data.hours;
  } else if (Array.isArray(data?.hours)) {
    hoursArray = data.hours;
  } else if (data?.success && Array.isArray(data?.data)) {
    hoursArray = data.data;
  } else if (Array.isArray(data?.data)) {
    hoursArray = data.data;
  } else {
    return [];
  }

  return hoursArray.map((entry) => {
    const startTime = entry.startTime || entry.start_time || '';
    const endTime = entry.endTime || entry.end_time || '';
    const type = normalizeHourType(
      entry.type || entry.hour_type || entry.hourType
    );
    const start = startTime ? new Date(startTime) : null;
    const end = endTime ? new Date(endTime) : null;
    const computedHours =
      start &&
      end &&
      !Number.isNaN(start.getTime()) &&
      !Number.isNaN(end.getTime())
        ? Math.max(
            0,
            Math.round(
              ((end.getTime() - start.getTime()) / (1000 * 60 * 60)) * 10
            ) / 10
          )
        : 0;

    return {
      id: entry.id,
      client: {
        id: entry.client?.id || entry.client_id || '',
        firstname:
          entry.client?.firstname || entry.client?.user?.firstname || '',
        lastname: entry.client?.lastname || entry.client?.user?.lastname || '',
      },
      startTime,
      endTime,
      hours: typeof entry.hours === 'number' ? entry.hours : computedHours,
      type,
      note: entry.note || null,
      createdAt:
        entry.createdAt ||
        entry.created_at ||
        entry.startTime ||
        entry.start_time ||
        new Date().toISOString(),
    } as HoursEntry;
  });
}

// ============================================
// 5. Client Activities
// ============================================

export type ActivityType = 'note' | 'call' | 'visit' | 'email' | 'other';

export interface ClientActivity {
  id: string;
  clientId: string;
  type: ActivityType;
  description: string;
  metadata?: Record<string, any>;
  createdAt: string;
  createdBy: string;
  createdByRole?: string;
  /** When true, the client can see this entry in their portal. */
  visibleToClient?: boolean;
}

export interface AddActivityData {
  type: ActivityType;
  description: string;
  metadata?: Record<string, any>;
  /** When true, share this activity with the client in their portal. Default false. */
  visibleToClient?: boolean;
}

/** True if string is a UUID the backend can use in Cloud SQL `id = $1::uuid`. */
export function isClientActivityUuid(id: string | undefined | null): boolean {
  if (!id || typeof id !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    id.trim()
  );
}

function messageFromBackendErrorBody(
  text: string,
  status: number,
  fallback: string
): string {
  if (!text.trim()) {
    return `${fallback} (HTTP ${status})`;
  }
  try {
    const parsed = JSON.parse(text) as { error?: string; message?: string };
    return parsed.error || parsed.message || `${fallback} (HTTP ${status})`;
  } catch {
    const snippet = text.slice(0, 120).trim();
    return snippet
      ? `${fallback} (HTTP ${status}): ${snippet}`
      : `${fallback} (HTTP ${status})`;
  }
}

async function readJsonResponse<T>(
  response: Response,
  errorFallback: string
): Promise<T> {
  const text = await response.text();
  if (!response.ok) {
    throw new Error(
      messageFromBackendErrorBody(text, response.status, errorFallback)
    );
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`${errorFallback}: invalid response from server`);
  }
}

function normalizeClientActivity(
  activity: any,
  clientId: string,
  index: number
): ClientActivity {
  const meta =
    activity.metadata &&
    typeof activity.metadata === 'object' &&
    !Array.isArray(activity.metadata)
      ? activity.metadata
      : {};
  const formatName = (raw: unknown): string => {
    if (!raw) return '';
    if (typeof raw === 'string') return raw.trim();
    if (typeof raw === 'object' && !Array.isArray(raw)) {
      const obj = raw as Record<string, unknown>;
      const first = String(
        obj.first_name ?? obj.firstName ?? obj.firstname ?? ''
      ).trim();
      const last = String(
        obj.last_name ?? obj.lastName ?? obj.lastname ?? ''
      ).trim();
      const full = `${first} ${last}`.trim();
      if (full) return full;
      const name = String(obj.name ?? '').trim();
      if (name) return name;
      const email = String(obj.email ?? '').trim();
      if (email) return email;
    }
    return '';
  };

  const createdByDisplay =
    formatName(activity.display_name) ||
    formatName(activity.created_by_display_name) ||
    formatName(activity.createdByDisplayName) ||
    formatName(activity.createdByName) ||
    formatName(activity.created_by_name) ||
    formatName(activity.created_by_email) ||
    formatName(activity.createdByEmail) ||
    formatName(activity.authorName) ||
    formatName(activity.author_name) ||
    formatName(meta.display_name) ||
    formatName(meta.created_by_display_name) ||
    formatName(meta.createdByDisplayName) ||
    formatName(meta.createdByName) ||
    formatName(meta.created_by_name) ||
    formatName(meta.created_by_email) ||
    formatName(meta.createdByEmail) ||
    formatName(meta.authorName) ||
    formatName(meta.author_name) ||
    formatName(activity.createdBy) ||
    formatName(activity.created_by) ||
    formatName(activity.author);
  const createdByRole = String(
    activity.createdByRole ??
      activity.created_by_role ??
      activity.authorRole ??
      activity.author_role ??
      meta.createdByRole ??
      meta.created_by_role ??
      ''
  ).trim();

  const createdAt =
    activity.createdAt ||
    activity.created_at ||
    activity.timestamp ||
    new Date().toISOString();
  const visibleFromMeta =
    meta.visibleToClient === true ||
    meta.visible_to_client === true ||
    activity.visible_to_client === true ||
    activity.visibleToClient === true;
  const rawId = activity.id ?? activity.activity_id;
  const id =
    rawId != null && String(rawId).trim() !== ''
      ? String(rawId)
      : `${clientId}-${index}-${createdAt}`;
  return {
    id,
    clientId: activity.clientId || activity.client_id || clientId,
    type: (activity.type || 'note') as ActivityType,
    description: activity.description || activity.content || '',
    metadata: meta,
    createdAt,
    createdBy: createdByDisplay,
    ...(createdByRole ? { createdByRole } : {}),
    visibleToClient: visibleFromMeta,
  };
}

export async function addClientActivity(
  clientId: string,
  data: AddActivityData
): Promise<ClientActivity> {
  const { visibleToClient, ...rest } = data;
  const url = buildUrl(
    `/api/doulas/clients/${encodeURIComponent(clientId)}/activities`
  );
  const response = await fetchWithAuth(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      ...rest,
      ...(visibleToClient !== undefined ? { visibleToClient } : {}),
    }),
  });

  const raw = await readJsonResponse<Record<string, unknown>>(
    response,
    'Failed to add activity'
  );
  const rawData =
    raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)
      ? (raw.data as Record<string, unknown>)
      : undefined;
  const act = raw.activity ?? rawData?.activity ?? rawData;
  if (!act || typeof act !== 'object') {
    throw new Error('Invalid response from server when adding activity');
  }
  return normalizeClientActivity(act, clientId, 0);
}

export async function patchClientActivityVisibility(
  clientId: string,
  activityId: string,
  visibleToClient: boolean
): Promise<ClientActivity> {
  if (!isClientActivityUuid(activityId)) {
    throw new Error(
      'This entry has no valid activity id (cannot update). Refresh the page or redeploy the latest API.'
    );
  }
  const url = buildUrl(
    `/api/doulas/clients/${encodeURIComponent(clientId)}/activities/${encodeURIComponent(activityId)}`
  );
  const response = await fetchWithAuth(url, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ visibleToClient }),
  });

  const raw = await readJsonResponse<Record<string, unknown>>(
    response,
    'Failed to update activity'
  );
  const rawData =
    raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)
      ? (raw.data as Record<string, unknown>)
      : undefined;
  const act = raw.activity ?? rawData?.activity ?? rawData;
  if (!act || typeof act !== 'object') {
    throw new Error('Invalid response when updating activity');
  }
  return normalizeClientActivity(act, clientId, 0);
}

export async function getClientActivities(
  clientId: string
): Promise<ClientActivity[]> {
  const url = buildUrl(
    `/api/doulas/clients/${encodeURIComponent(clientId)}/activities`,
    {
      _: Date.now(),
    }
  );
  const response = await fetchWithAuth(url, {
    cache: 'no-store',
  });

  if (response.status === 304) {
    return [];
  }

  if (!response.ok) {
    // If 404 or empty, return empty array instead of throwing
    if (response.status === 404) {
      return [];
    }
    const error = await response
      .json()
      .catch(() => ({ error: 'Failed to fetch activities' }));
    throw new Error(error.error || 'Failed to fetch activities');
  }

  const data = await response.json();

  let activitiesArray: any[] = [];

  // Handle different response formats
  if (Array.isArray(data)) {
    activitiesArray = data;
  } else if (data?.success && Array.isArray(data.activities)) {
    activitiesArray = data.activities;
  } else if (data?.success && Array.isArray(data.data)) {
    activitiesArray = data.data;
  } else if (data?.data?.activities && Array.isArray(data.data.activities)) {
    activitiesArray = data.data.activities;
  } else if (data?.activities && Array.isArray(data.activities)) {
    activitiesArray = data.activities;
  } else if (data?.data && Array.isArray(data.data)) {
    activitiesArray = data.data;
  } else {
    console.warn('getClientActivities - Unexpected response format:', data);
    return [];
  }

  const normalizedActivities = activitiesArray.map((activity, index) =>
    normalizeClientActivity(activity, clientId, index)
  );

  return normalizedActivities;
}
