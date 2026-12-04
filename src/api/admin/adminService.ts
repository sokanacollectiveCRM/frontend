import type { DoulaAssignmentRole } from '@/api/clients/doulaAssignments';
import { fetchWithAuth } from '@/api/http';
import { apiBaseUrl } from '@/config/env';

// Admin API service functions
const API_BASE = `${apiBaseUrl}/api`;

export interface MatchingClient {
  id: string;
  name: string;
  email: string;
  phoneNumber?: string;
  serviceNeeded?: string;
  status: string;
  dueDate?: string;
  hospital?: string;
  createdAt: string;
}

export interface MatchAssignmentResponse {
  success: boolean;
  message: string;
  data: {
    assignment: {
      id: string;
      clientId: string;
      doulaId: string;
      assignedAt: string;
      assignedBy: string;
      notes?: string;
      status: string;
      role?: DoulaAssignmentRole;
      category?: DoulaAssignmentRole;
    };
    client: {
      id: string;
      name: string;
      status: string;
    };
    doula: {
      id: string;
      name: string;
      email: string;
    };
  };
}

export interface MatchingClientsResponse {
  success: boolean;
  count: number;
  data: MatchingClient[];
}

/**
 * Get clients in matching phase
 */
export async function getMatchingClients(): Promise<MatchingClientsResponse> {
  const response = await fetchWithAuth(`${API_BASE}/admin/clients/matching`, {
    headers: {
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({
      error: 'Failed to fetch matching clients',
    }));
    throw new Error(error.error || 'Failed to fetch matching clients');
  }

  const data = await response.json();
  // Handle both {success: true, data: [...]} and direct array responses
  if (data.success && Array.isArray(data.data)) {
    return data;
  }
  if (Array.isArray(data)) {
    return { success: true, count: data.length, data };
  }
  if (data.data && Array.isArray(data.data)) {
    return { success: true, count: data.data.length, data: data.data };
  }

  return { success: true, count: 0, data: [] };
}

/**
 * Match doula with client
 */
export async function matchDoulaWithClient(
  clientId: string,
  doulaId: string,
  notes?: string,
  role?: DoulaAssignmentRole
): Promise<MatchAssignmentResponse> {
  const body: Record<string, string | undefined> = {
    clientId,
    doulaId,
    notes: notes?.trim() || undefined,
  };
  if (role) {
    body.role = role;
  }

  const response = await fetchWithAuth(`${API_BASE}/admin/assignments/match`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({
      error: 'Failed to match doula with client',
    }));
    throw new Error(
      Array.isArray(error.reasons)
        ? error.reasons.join('. ')
        : error.error || error.message || 'Failed to match doula with client'
    );
  }

  return response.json();
}
