import { isRequiredDocument } from '@/domain/documentPolicy';
import { BackgroundCheckStatus } from '@/common/components/BackgroundCheckStatus';
import type { BackgroundCheck } from '@/api/doulas/doulaService';
import { formatAddress } from '@/common/utils/formatAddress';
import {
  DocumentPreview,
  type DocumentPreviewSource,
} from '@/common/components/DocumentPreview';
import { formatPhone } from '@/features/doula-dashboard/phone';
import CertificationsList from '@/features/doula-dashboard/components/CertificationsList';
import type { Certification } from '@/api/doulas/doulaService';
import { Textarea } from '@/common/components/ui/textarea';
import { Badge } from '@/common/components/ui/badge';
import { logFailure } from '@/utils/safeLog';
import { Button } from '@/common/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/common/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/common/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu';
import { Input } from '@/common/components/ui/input';
import { Label } from '@/common/components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/common/components/ui/popover';
import { UserContext } from '@/common/contexts/UserContext';
import {
  DOCUMENT_TYPE_LABELS,
  getAdminDoulaDocuments,
  getDoulaDocumentUrl,
  partitionDoulaDocuments,
  type DocumentCompletenessItem,
} from '@/api/doulas/doulaService';
import { buildUrl, fetchWithAuth } from '@/api/http';
import UserAvatar from '@/common/components/user/UserAvatar';
import {
  Download,
  FileText,
  Mail,
  MoreHorizontal,
  Phone,
  Search,
  UserPlus,
} from 'lucide-react';
import { useContext, useEffect, useState } from 'react';
import { toast } from 'sonner';

interface TeamMember {
  //Team member interface
  id: string;
  firstname: string;
  lastname: string;
  role: string;
  email: string;
  npi?: string | null;
  bio: string;
  address: string;
  profile_picture?: string | null;
  invitation_status?: string;
  account_status: string;
  profile_submitted_at: string | null;
  profile_review_status: string;
  profile_review_reason: string | null;
  profile_review_version: number;
  city: string;
  state: string;
  zip_code: string;
  unit_number: string;
  phone_number: string;
  certifications: Certification[];
}

const ALLOWED_TEAM_ROLES = new Set(['admin', 'doula', 'hr']);

const normalizeTeamRole = (value: unknown): string =>
  String(value ?? '')
    .toLowerCase()
    .trim();

const toTeamMember = (member: any): TeamMember => ({
  firstname: String(member?.firstname ?? member?.first_name ?? '').trim(),
  lastname: String(member?.lastname ?? member?.last_name ?? '').trim(),
  role: normalizeTeamRole(member?.role),
  invitation_status: member?.invitation_status,
  email: String(member?.email ?? '')
    .trim()
    .toLowerCase(),
  id: String(member?.id ?? member?.user_id ?? member?.email ?? ''),
  bio: String(member?.bio ?? ''),
  address: String(member?.address ?? '').trim(),
  profile_picture: member?.profile_picture ?? null,
  account_status: member?.account_status ?? 'pending',
  profile_submitted_at: member?.profile_submitted_at ?? null,
  profile_review_status:
    member?.profile_review_status ??
    (member?.account_status === 'approved'
      ? 'approved'
      : member?.profile_submitted_at
        ? 'submitted'
        : 'draft'),
  profile_review_reason: member?.profile_review_reason ?? null,
  profile_review_version: member?.profile_review_version ?? 0,
  city: member?.city ?? '',
  state: member?.state ?? '',
  zip_code: member?.zip_code ?? '',
  unit_number: member?.unit_number ?? '',
  phone_number: member?.phone_number ?? '',
  certifications: Array.isArray(member?.certifications)
    ? member.certifications
    : [],
});

export default function Teams() {
  const { user } = useContext(UserContext);
  const PAGE_SIZE = 10;
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]); //Team members state
  const [isLoading, setIsLoading] = useState(true); //Loading state
  const [searchQuery, setSearchQuery] = useState(''); //Search query state
  const [roleFilter, setRoleFilter] = useState<'doula' | 'admin' | 'hr'>(
    'doula'
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [inviteForm, setInviteForm] = useState({
    //Invite form data state
    email: '',
    firstname: '',
    lastname: '',
    role: 'doula',
  });
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    firstname: '',
    lastname: '',
    email: '',
    role: 'doula',
    bio: '',
    address: '',
  });
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [memberToDelete, setMemberToDelete] = useState<string | null>(null);
  const [invitePopoverOpen, setInvitePopoverOpen] = useState(false);
  const [isInviting, setIsInviting] = useState(false);
  const [resendingInvitationId, setResendingInvitationId] = useState<
    string | null
  >(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [backgroundCheck, setBackgroundCheck] = useState<BackgroundCheck>();
  const [canManageBackgroundCheck, setCanManageBackgroundCheck] =
    useState(false);
  const [documentsDialogOpen, setDocumentsDialogOpen] = useState(false);
  const [documentsMember, setDocumentsMember] = useState<TeamMember | null>(
    null
  );
  const [documentPreview, setDocumentPreview] =
    useState<DocumentPreviewSource | null>(null);
  const [documentsItems, setDocumentsItems] = useState<
    DocumentCompletenessItem[]
  >([]);
  const [archivedDocuments, setArchivedDocuments] = useState<
    DocumentCompletenessItem[]
  >([]);
  const [profileChangeReason, setProfileChangeReason] = useState('');
  const [documentRejection, setDocumentRejection] = useState<{
    documentId: string;
    label: string;
    reason: string;
  } | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewLinkOpened, setReviewLinkOpened] = useState(false);
  const [documentsLoaded, setDocumentsLoaded] = useState(false);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [downloadingDocumentId, setDownloadingDocumentId] = useState<
    string | null
  >(null);

  const fetchTeam = async () => {
    //function to fetch all team members
    setIsLoading(true);
    try {
      // Use shared API base (honors VITE_USE_CLOUD_RUN) + cookie/Bearer auth helpers.
      const teamResponse = await fetchWithAuth(buildUrl('/clients/team/all'), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!teamResponse.ok) {
        let message = 'Failed to fetch team members';
        try {
          const errorData = await teamResponse.json();
          message = errorData?.error || message;
        } catch {
          // Keep default message when response is not JSON
        }
        throw new Error(message);
      }

      const teamData = await teamResponse.json();
      const normalizedMembers = (Array.isArray(teamData) ? teamData : [])
        .map((member: any) => toTeamMember(member))
        .filter((member: TeamMember) => ALLOWED_TEAM_ROLES.has(member.role));
      setTeamMembers(normalizedMembers);
    } catch {
      logFailure('teams', 'error_fetching_team_members');
      toast.error('Failed to fetch team members');
    } finally {
      setIsLoading(false);
    }
  };

  const roleFilteredMembers = teamMembers.filter(
    (member) => member.role === roleFilter
  );

  const filteredMembers = searchQuery //function to use search query to get the desired team member
    ? roleFilteredMembers.filter(
        (member) =>
          `${member.firstname} ${member.lastname}`
            .toLowerCase()
            .includes(searchQuery.toLowerCase()) ||
          member.role.toLowerCase().includes(searchQuery.toLowerCase()) ||
          member.email.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : roleFilteredMembers;

  const totalPages = Math.max(1, Math.ceil(filteredMembers.length / PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedMembers = filteredMembers.slice(
    (safeCurrentPage - 1) * PAGE_SIZE,
    safeCurrentPage * PAGE_SIZE
  );

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    //handles change of search
    setSearchQuery(e.target.value);
  };

  const handleEditClick = (member: TeamMember) => {
    setEditingMember(member);
    setEditForm({
      firstname: member.firstname,
      lastname: member.lastname,
      email: member.email,
      role: member.role,
      bio: member.bio || '',
      address: member.address || '',
    });
    setEditDialogOpen(true);
  };

  const handleMessageClick = (member: TeamMember) => {
    if (!member.email) {
      toast.error('No email address available for this team member');
      return;
    }
    try {
      window.location.href = `mailto:${member.email}`;
    } catch {
      logFailure('teams', 'error_opening_email_client');
      toast.error('Failed to open email client. Please try again.');
    }
  };

  const handleDeleteClick = (memberId: string) => {
    setMemberToDelete(memberId);
    setDeleteConfirmOpen(true);
  };

  const handleDownloadHeadshot = async (member: TeamMember) => {
    const url = member.profile_picture;
    if (!url) return;
    try {
      const res = await fetch(url, { credentials: 'omit', mode: 'cors' });
      if (!res.ok) throw new Error('Failed to fetch image');
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = `${member.firstname}-${member.lastname}-headshot.${blob.type?.split('/')[1] || 'jpg'}`;
      a.click();
      URL.revokeObjectURL(objectUrl);
      toast.success('Headshot downloaded');
    } catch {
      toast.error('Could not download headshot');
    }
  };

  const handleOpenDocuments = async (member: TeamMember) => {
    if (member.role !== 'doula') return;
    setDocumentsMember(member);
    setBackgroundCheck(undefined);
    setCanManageBackgroundCheck(false);
    setProfileChangeReason('');
    setDocumentRejection(null);
    setDocumentsDialogOpen(true);
    setDocumentsLoading(true);
    setDocumentsLoaded(false);
    setDocumentsItems([]);
    setArchivedDocuments([]);
    try {
      const data = await getAdminDoulaDocuments(member.id);
      setBackgroundCheck(data.backgroundCheck);
      setCanManageBackgroundCheck(data.canManageBackgroundCheck === true);
      const view = partitionDoulaDocuments(data);
      setDocumentsItems(view.active);
      setArchivedDocuments(view.archived);
      setDocumentsLoaded(true);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Failed to load doula documents'
      );
    } finally {
      setDocumentsLoading(false);
    }
  };

  useEffect(() => {
    const reviewId = new URLSearchParams(window.location.search).get('review');
    if (user?.role !== 'admin' || reviewLinkOpened || !reviewId || isLoading)
      return;
    const member = teamMembers.find(
      (item) => item.id === reviewId && item.role === 'doula'
    );
    setReviewLinkOpened(true);
    if (member) void handleOpenDocuments(member);
  }, [teamMembers, isLoading, user?.role, reviewLinkOpened]);

  const handleReviewAction = async (
    documentId?: string,
    requestChanges = false,
    reason = ''
  ) => {
    if (!documentsMember || reviewBusy) return;
    if (requestChanges && !reason.trim()) {
      toast.error(
        documentId
          ? 'Enter a reason for rejecting this document.'
          : 'Enter the profile changes the doula needs to make.'
      );
      return;
    }
    setReviewBusy(true);
    try {
      const response = await fetchWithAuth(
        buildUrl(
          documentId
            ? `/api/admin/doulas/${documentsMember.id}/documents/${documentId}/review`
            : `/clients/team/${documentsMember.id}`
        ),
        {
          method: documentId ? 'PATCH' : 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            documentId
              ? {
                  status: requestChanges ? 'rejected' : 'approved',
                  rejection_reason: requestChanges ? reason.trim() : undefined,
                }
              : requestChanges
                ? {
                    review_action: 'changes_requested',
                    review_reason: reason.trim(),
                    profile_review_version:
                      documentsMember.profile_review_version,
                  }
                : {
                    account_status: 'approved',
                    profile_review_version:
                      documentsMember.profile_review_version,
                  }
          ),
        }
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || 'Could not approve. Please try again.');
      if (documentId) {
        await handleOpenDocuments(documentsMember);
        setDocumentRejection(null);
        toast.success(
          requestChanges
            ? 'Document rejected. The doula was notified.'
            : 'Document approved'
        );
      } else {
        const updatedMember = toTeamMember(data);
        setDocumentsMember(updatedMember);
        if (requestChanges) setProfileChangeReason('');
        else if (updatedMember.role === 'doula')
          await handleOpenDocuments(updatedMember);
        await fetchTeam();
        toast.success(
          requestChanges
            ? 'Changes requested. Notifications queued.'
            : 'Profile approved. Notifications queued for the doula and admin.'
        );
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Approval failed');
    } finally {
      setReviewBusy(false);
    }
  };

  const handleRequestProfileChanges = () =>
    handleReviewAction(undefined, true, profileChangeReason);

  const handleApproveProfile = () => handleReviewAction();

  const handleApproveDocument = (documentId: string) =>
    handleReviewAction(documentId);

  const handleRejectDocument = () => {
    if (!documentRejection) return;
    return handleReviewAction(
      documentRejection.documentId,
      true,
      documentRejection.reason
    );
  };

  const handlePreviewDocument = async (
    doulaId: string,
    documentId: string,
    fileName?: string
  ) => {
    try {
      const url = await getDoulaDocumentUrl(doulaId, documentId);
      setDocumentPreview({ url, fileName: fileName || 'Document' });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to open document'
      );
    }
  };

  const handleDownloadDocument = async (
    doulaId: string,
    documentId: string,
    fileName?: string
  ) => {
    setDownloadingDocumentId(documentId);
    try {
      const url = await getDoulaDocumentUrl(doulaId, documentId);
      const response = await fetch(url, {
        credentials: 'omit',
        mode: 'cors',
      });
      if (!response.ok) throw new Error('Failed to download document');
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = fileName?.trim() || 'doula-document';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(objectUrl);
      toast.success('Document downloaded');
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to download document'
      );
    } finally {
      setDownloadingDocumentId(null);
    }
  };

  const updateMember = async () => {
    if (!editingMember || isUpdating) return;

    // Validate form fields
    if (!editForm.firstname.trim() || !editForm.lastname.trim()) {
      toast.error('First name and last name are required');
      return;
    }

    if (!editForm.email.trim() || !editForm.email.includes('@')) {
      toast.error('Please enter a valid email address');
      return;
    }

    setIsUpdating(true);
    try {
      const response = await fetchWithAuth(
        buildUrl(`/clients/team/${editingMember.id}`),
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            firstname: editForm.firstname.trim(),
            lastname: editForm.lastname.trim(),
            email: editForm.email.trim(),
            role: editForm.role,
            bio: editForm.bio?.trim() || '',
            address: editForm.address?.trim() || '',
          }),
        }
      );

      if (!response.ok) {
        let errorMessage = 'Failed to update team member';
        try {
          // Read response as text first, then try to parse as JSON
          const errorText = await response.text();
          try {
            const errorData = JSON.parse(errorText);
            errorMessage = errorData.error || errorData.message || errorMessage;
          } catch {
            // If not JSON, use the text as error message
            errorMessage = errorText || errorMessage;
          }
        } catch {
          errorMessage = 'Failed to update team member';
        }
        throw new Error(errorMessage);
      }

      toast.success('Team member updated successfully');
      setEditDialogOpen(false);
      setEditingMember(null);
      fetchTeam(); // Refresh the list
    } catch (error: any) {
      logFailure('teams', 'error_updating_team_member');
      toast.error(error.message || 'Failed to update team member');
    } finally {
      setIsUpdating(false);
    }
  };

  const deleteMember = async () => {
    if (!memberToDelete || isDeleting) return;

    setIsDeleting(true);
    const abortController = new AbortController();
    const timeoutId = setTimeout(() => abortController.abort(), 30000); // 30 second timeout

    try {
      const response = await fetchWithAuth(
        buildUrl(`/clients/team/${memberToDelete}`),
        {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
          },
          signal: abortController.signal,
        }
      );
      clearTimeout(timeoutId);

      // Check if response is successful (any 2xx status)
      const isSuccess =
        response.ok ||
        response.status === 204 ||
        response.status === 200 ||
        (response.status >= 200 && response.status < 300);

      if (isSuccess) {
        // Success - member deleted
        // Update UI immediately (don't wait to read response body)
        setTeamMembers((prevMembers) =>
          prevMembers.filter((member) => member.id !== memberToDelete)
        );
        setDeleteConfirmOpen(false);
        setMemberToDelete(null);
        setIsDeleting(false); // Explicitly reset loading state
        toast.success('Team member removed successfully');
        return; // Exit early on success
      } else {
        // Error response
        let errorMessage = 'Failed to delete member';
        let errorText = '';
        try {
          // Read response as text first, then try to parse as JSON
          errorText = await response.text();
          try {
            const errorData = JSON.parse(errorText);
            errorMessage = errorData.error || errorData.message || errorMessage;
            errorText = errorMessage;
          } catch {
            // If not JSON, use the text as error message
            errorMessage = errorText || errorMessage;
          }
        } catch {
          errorMessage = 'Failed to delete member';
          errorText = errorMessage;
        }

        // Check for foreign key constraint violations
        if (
          errorText.toLowerCase().includes('foreign key constraint') ||
          errorText.toLowerCase().includes('violates foreign key') ||
          errorText.toLowerCase().includes('fkey') ||
          errorText.toLowerCase().includes('referenced')
        ) {
          // Extract which table is causing the constraint
          let relatedTable = 'related records';
          if (errorText.toLowerCase().includes('contract')) {
            relatedTable = 'contracts';
          } else if (errorText.toLowerCase().includes('note')) {
            relatedTable = 'notes';
          } else if (errorText.toLowerCase().includes('activit')) {
            relatedTable = 'notes or activities';
          } else if (errorText.toLowerCase().includes('client')) {
            relatedTable = 'clients';
          } else if (errorText.toLowerCase().includes('payment')) {
            relatedTable = 'payments';
          } else if (errorText.toLowerCase().includes('hour')) {
            relatedTable = 'hours';
          }

          const member = teamMembers.find((m) => m.id === memberToDelete);
          const memberName = member
            ? `${member.firstname} ${member.lastname}`
            : 'This team member';

          toast.error(
            `Cannot remove ${memberName}. They have ${relatedTable} associated with their account. Please remove or reassign these records first.`,
            {
              duration: 6000,
            }
          );
          throw new Error(errorMessage);
        }

        throw new Error(errorMessage);
      }
    } catch (error: any) {
      clearTimeout(timeoutId);
      logFailure('teams', 'error_deleting_member');

      // Handle abort/timeout errors
      if (error.name === 'AbortError' || error.message?.includes('aborted')) {
        toast.error('Request timed out. Please try again.');
        return;
      }

      // Handle network errors
      if (
        error.message?.includes('Failed to fetch') ||
        error.message?.includes('NetworkError')
      ) {
        toast.error(
          'Network error. Please check your connection and try again.'
        );
        return;
      }

      // Only show generic error if we haven't already shown a specific one
      if (
        !error.message?.toLowerCase().includes('foreign key') &&
        !error.message?.toLowerCase().includes('violates') &&
        !error.message?.toLowerCase().includes('referenced')
      ) {
        toast.error(error.message || 'Failed to delete team member');
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleResendInvitation = async (member: TeamMember) => {
    if (resendingInvitationId) return;

    setResendingInvitationId(member.id);
    try {
      const response = await fetchWithAuth(
        buildUrl(
          `/clients/team/${encodeURIComponent(member.id)}/resend-invite`
        ),
        { method: 'POST' }
      );
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.error || 'Failed to resend invitation.');
      }
      toast.success(`A new invitation was sent to ${member.email}.`);
    } catch (error) {
      logFailure('teams', 'error_resending_team_invitation');
      toast.error(
        error instanceof Error ? error.message : 'Failed to resend invitation.'
      );
    } finally {
      setResendingInvitationId(null);
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    //Function to handle click of invite team member button on teams page
    e.preventDefault();

    if (isInviting) return; // Prevent double submission

    setIsInviting(true);
    try {
      const response = await fetchWithAuth(buildUrl('/clients/team/add'), {
        //create new user in users table to allow them to sign in
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          firstname: `${inviteForm.firstname}`,
          lastname: `${inviteForm.lastname}`,
          email: `${inviteForm.email}`,
          role: `${inviteForm.role}`,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        const errorMessage = errorData.error || 'Failed to invite team member';
        toast.error(errorMessage);
        throw new Error(errorMessage);
      }

      const invitationResult = await response.json();
      if (invitationResult.invitation_status !== 'pending') {
        const emailResponse = await fetchWithAuth(
          buildUrl('/email/team-invite'),
          {
            //send the email invite after user is created
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              email: inviteForm.email,
              firstname: inviteForm.firstname,
              lastname: inviteForm.lastname,
              role: inviteForm.role,
            }),
          }
        );

        if (!emailResponse.ok) {
          const errorData = await emailResponse.json();
          const errorMessage = errorData.error || 'Failed to send invite email';
          logFailure('teams', 'failed_to_send_invite_email');
          toast.warning('Team member created but invite email failed to send');
          throw new Error(errorMessage);
        }
      }

      // Success - show notification
      toast.success(
        `Team member ${inviteForm.firstname} ${inviteForm.lastname} invited successfully!`
      );

      // Close popover after showing toast
      setTimeout(() => {
        setInvitePopoverOpen(false);
      }, 100);

      fetchTeam(); //Refresh to include new team & clear invite form
      setInviteForm({
        email: '',
        firstname: '',
        lastname: '',
        role: 'doula',
      });
    } catch (error: any) {
      logFailure('teams', 'error_inviting_team_member');
      // Only show error toast if it wasn't already shown above
      if (
        !error.message ||
        (!error.message.includes('Failed to invite') &&
          !error.message.includes('Failed to send invite email'))
      ) {
        toast.error(error.message || 'Failed to invite team member');
      }
    } finally {
      setIsInviting(false);
    }
  };

  useEffect(() => {
    fetchTeam();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, roleFilter]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  return (
    <div className='flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-gradient-to-br from-gray-50 to-gray-100'>
      {/* Header Section */}
      <div className='bg-white border-b border-gray-200 shadow-sm flex-shrink-0'>
        <div className='max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6'>
          <div className='flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4'>
            <div>
              <h1 className='text-3xl font-bold text-gray-900'>Team Members</h1>
              <p className='text-sm text-gray-500 mt-1'>
                Manage your team and collaborate effectively
              </p>
            </div>

            <div className='flex flex-col sm:flex-row gap-3 w-full sm:w-auto'>
              <div className='relative w-full sm:w-72'>
                <Search className='absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400' />
                <Input
                  placeholder='Search by name, email, or role...'
                  className='pl-10 h-10 bg-white border-gray-300 focus:border-green-600 focus:ring-green-600'
                  value={searchQuery}
                  onChange={handleSearchChange}
                />
              </div>
              <select
                className='h-10 rounded-md border border-gray-300 bg-white px-3 text-sm'
                value={roleFilter}
                onChange={(e) =>
                  setRoleFilter(e.target.value as 'doula' | 'admin' | 'hr')
                }
              >
                <option value='doula'>Doulas</option>
                <option value='admin'>Admins</option>
                <option value='hr'>HR</option>
              </select>

              <div className='flex gap-2'>
                <Popover
                  open={invitePopoverOpen}
                  onOpenChange={setInvitePopoverOpen}
                >
                  <PopoverTrigger asChild>
                    <Button className='flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white h-10 px-4'>
                      <UserPlus size={18} />
                      <span>Invite Member</span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className='w-96'>
                    <div className='mb-4'>
                      <h3 className='text-lg font-semibold text-gray-900'>
                        Invite Team Member
                      </h3>
                      <p className='text-sm text-gray-500'>
                        Send an invitation to join your team
                      </p>
                    </div>
                    <form onSubmit={handleInviteSubmit} className='space-y-4'>
                      <div className='space-y-2'>
                        <Label htmlFor='email' className='text-sm font-medium'>
                          Email Address
                        </Label>
                        <Input
                          id='email'
                          type='email'
                          placeholder='colleague@example.com'
                          value={inviteForm.email}
                          onChange={(e) =>
                            setInviteForm((prev) => ({
                              ...prev,
                              email: e.target.value,
                            }))
                          }
                          className='h-10'
                        />
                      </div>
                      <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                        <div className='space-y-2'>
                          <Label
                            htmlFor='firstname'
                            className='text-sm font-medium'
                          >
                            First Name
                          </Label>
                          <Input
                            id='firstname'
                            type='text'
                            placeholder='John'
                            value={inviteForm.firstname}
                            onChange={(e) =>
                              setInviteForm((prev) => ({
                                ...prev,
                                firstname: e.target.value,
                              }))
                            }
                            className='h-10'
                          />
                        </div>
                        <div className='space-y-2'>
                          <Label
                            htmlFor='lastname'
                            className='text-sm font-medium'
                          >
                            Last Name
                          </Label>
                          <Input
                            id='lastname'
                            type='text'
                            placeholder='Doe'
                            value={inviteForm.lastname}
                            onChange={(e) =>
                              setInviteForm((prev) => ({
                                ...prev,
                                lastname: e.target.value,
                              }))
                            }
                            className='h-10'
                          />
                        </div>
                      </div>
                      <div className='space-y-2'>
                        <Label htmlFor='role' className='text-sm font-medium'>
                          Role
                        </Label>
                        <select
                          id='role'
                          className='w-full rounded-md border border-input bg-background px-3 py-2 h-10'
                          value={inviteForm.role}
                          onChange={(e) =>
                            setInviteForm((prev) => ({
                              ...prev,
                              role: e.target.value,
                            }))
                          }
                        >
                          <option value='doula'>Doula</option>
                          <option value='admin'>Admin</option>
                          <option value='hr'>
                            HR — doula profiles, documents and background checks
                          </option>
                        </select>
                      </div>
                      <Button
                        type='submit'
                        className='w-full bg-green-600 hover:bg-green-700 h-10'
                        disabled={isInviting}
                      >
                        {isInviting ? 'Sending...' : 'Send Invitation'}
                      </Button>
                    </form>
                  </PopoverContent>
                </Popover>

                <Button
                  variant='outline'
                  className='flex items-center gap-2 h-10 px-4 border-gray-300 hover:bg-gray-50'
                >
                  <Download size={18} />
                  <span>Export</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Content Section */}
      <div className='flex-1 overflow-y-auto'>
        <div className='max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8'>
          {isLoading ? (
            <div className='space-y-4'>
              {[...Array(6)].map((_, i) => (
                <div
                  key={i}
                  className='bg-white rounded-xl border border-gray-200 p-5 animate-pulse'
                >
                  <div className='flex items-center gap-4 mb-3'>
                    <div className='h-14 w-14 rounded-full bg-gray-200'></div>
                    <div className='flex-1'>
                      <div className='h-4 bg-gray-200 rounded w-3/4 mb-2'></div>
                      <div className='h-3 bg-gray-200 rounded w-1/2'></div>
                    </div>
                  </div>
                  <div className='space-y-2 max-w-md'>
                    <div className='h-3 bg-gray-200 rounded'></div>
                    <div className='h-3 bg-gray-200 rounded'></div>
                  </div>
                </div>
              ))}
            </div>
          ) : filteredMembers.length > 0 ? (
            <div className='space-y-4'>
              {paginatedMembers.map((member) => (
                <Card
                  key={member.id}
                  className='group bg-white rounded-xl border border-gray-200 hover:border-green-300 hover:shadow-md transition-all duration-200'
                >
                  <CardHeader className='pb-3'>
                    <div className='flex items-center justify-between gap-4'>
                      <div className='flex items-center gap-4 min-w-0'>
                        <div className='relative'>
                          <UserAvatar
                            fullName={`${member?.firstname || ''} ${member?.lastname || ''}`}
                            className='h-14 w-14 ring-2 ring-gray-100 group-hover:ring-green-200 transition-all'
                            profile_picture={
                              member?.profile_picture ?? undefined
                            }
                          />
                          <div className='absolute -bottom-1 -right-1 h-5 w-5 bg-green-500 rounded-full border-2 border-white'></div>
                        </div>
                        <div className='min-w-0'>
                          <CardTitle className='text-lg font-semibold text-gray-900 mb-1 truncate'>
                            {member.firstname} {member.lastname}
                          </CardTitle>
                          <Badge
                            variant='outline'
                            className={`mt-1 font-medium text-xs ${
                              member.role === 'admin'
                                ? 'bg-purple-50 text-purple-700 border-purple-200'
                                : 'bg-blue-50 text-blue-700 border-blue-200'
                            }`}
                          >
                            {member.role.charAt(0).toUpperCase() +
                              member.role.slice(1)}
                          </Badge>
                          {member.role === 'doula' &&
                            member.invitation_status !== 'pending' && (
                              <p className='text-sm mt-2'>
                                Account: {member.account_status}. Profile:{' '}
                                {member.profile_review_status === 'approved'
                                  ? 'Approved'
                                  : member.profile_review_status ===
                                      'changes_requested'
                                    ? 'Changes requested'
                                    : member.profile_submitted_at
                                      ? 'Ready for review'
                                      : 'Profile incomplete'}
                              </p>
                            )}
                          {user?.role === 'admin' &&
                            member.role === 'doula' &&
                            member.invitation_status !== 'pending' &&
                            Boolean(member.profile_submitted_at) && (
                              <Button
                                variant='default'
                                size='sm'
                                className='mt-3 bg-teal-800 text-white hover:bg-teal-900 shadow-sm'
                                onClick={() => void handleOpenDocuments(member)}
                              >
                                Review profile &amp; documents
                              </Button>
                            )}
                        </div>
                      </div>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant='ghost'
                            size='sm'
                            className='h-8 w-8 p-0 opacity-60 group-hover:opacity-100 transition-opacity hover:bg-gray-100'
                            aria-label='Team member actions'
                          >
                            <MoreHorizontal className='h-4 w-4 text-gray-600' />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align='end' className='w-64'>
                          {user?.role === 'admin' &&
                            member.role === 'doula' &&
                            member.invitation_status === 'pending' && (
                              <DropdownMenuItem
                                disabled={resendingInvitationId !== null}
                                onSelect={() =>
                                  void handleResendInvitation(member)
                                }
                              >
                                {resendingInvitationId === member.id
                                  ? 'Sending?'
                                  : 'Resend invite'}
                              </DropdownMenuItem>
                            )}
                          {user?.role === 'admin' &&
                            member.role === 'doula' &&
                            member.invitation_status !== 'pending' &&
                            Boolean(member.profile_submitted_at) && (
                              <DropdownMenuItem
                                onClick={() => void handleOpenDocuments(member)}
                                className='cursor-pointer'
                              >
                                <FileText className='h-4 w-4 mr-2' />
                                <span>Review profile &amp; documents</span>
                              </DropdownMenuItem>
                            )}
                          {user?.role === 'admin' && member.profile_picture && (
                            <DropdownMenuItem
                              onClick={() => handleDownloadHeadshot(member)}
                              className='cursor-pointer'
                            >
                              <Download className='h-4 w-4 mr-2' />
                              <span>Download headshot</span>
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            disabled={member.invitation_status === 'pending'}
                            onClick={() => handleEditClick(member)}
                            className='cursor-pointer'
                          >
                            <span>Edit</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleMessageClick(member)}
                            className='cursor-pointer'
                          >
                            <span>Message</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className='text-red-600 cursor-pointer focus:text-red-600'
                            disabled={member.invitation_status === 'pending'}
                            onClick={() => handleDeleteClick(member.id)}
                          >
                            <span>Remove</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </CardHeader>

                  <CardContent className='pt-0'>
                    <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'>
                      <div className='flex items-center gap-3 text-sm text-gray-600 hover:text-gray-900 transition-colors'>
                        <div className='flex-shrink-0'>
                          <Mail className='h-4 w-4 text-gray-400' />
                        </div>
                        <a
                          href={`mailto:${member.email}`}
                          className='truncate hover:underline'
                        >
                          {member.email}
                        </a>
                      </div>
                      <div className='flex items-center gap-3 text-sm text-gray-500'>
                        <div className='flex-shrink-0'>
                          <Phone className='h-4 w-4 text-gray-400' />
                        </div>
                        <span className='text-gray-400 italic'>
                          No phone listed
                        </span>
                      </div>
                    </div>
                    {member.role === 'doula' && member.npi && (
                      <p className='mt-2 text-sm'>NPI {member.npi}</p>
                    )}
                    {member.bio && (
                      <div className='pt-2 border-t border-gray-100'>
                        <p className='text-xs text-gray-500 line-clamp-2'>
                          {member.bio}
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}

              <div className='flex items-center justify-between rounded-xl border bg-white px-4 py-3'>
                <p className='text-sm text-gray-600'>
                  Showing {(safeCurrentPage - 1) * PAGE_SIZE + 1}-
                  {Math.min(
                    safeCurrentPage * PAGE_SIZE,
                    filteredMembers.length
                  )}{' '}
                  of {filteredMembers.length}
                </p>
                <div className='flex items-center gap-3'>
                  <span className='text-sm text-gray-500'>10 / page</span>
                  <Button
                    variant='outline'
                    size='sm'
                    disabled={safeCurrentPage <= 1}
                    onClick={() =>
                      setCurrentPage((prev) => Math.max(1, prev - 1))
                    }
                  >
                    Prev
                  </Button>
                  <span className='text-sm font-medium text-gray-700'>
                    Page {safeCurrentPage} of {totalPages}
                  </span>
                  <Button
                    variant='outline'
                    size='sm'
                    disabled={safeCurrentPage >= totalPages}
                    onClick={() =>
                      setCurrentPage((prev) => Math.min(totalPages, prev + 1))
                    }
                  >
                    Next
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className='flex flex-col items-center justify-center py-20 text-center bg-white rounded-xl border border-gray-200'>
              <div className='rounded-full bg-gray-100 p-4 mb-4'>
                <Search className='h-8 w-8 text-gray-400' />
              </div>
              <h3 className='text-xl font-semibold text-gray-900 mb-2'>
                No team members found
              </h3>
              <p className='text-gray-500 max-w-md'>
                {searchQuery
                  ? "We couldn't find any matching team members. Try adjusting search or role filter."
                  : "Get started by inviting your first team member. Click 'Invite Member' to begin."}
              </p>
              {!searchQuery && (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button className='mt-6 bg-green-600 hover:bg-green-700'>
                      <UserPlus size={18} className='mr-2' />
                      Invite Your First Member
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className='w-96'>
                    <div className='mb-4'>
                      <h3 className='text-lg font-semibold text-gray-900'>
                        Invite Team Member
                      </h3>
                      <p className='text-sm text-gray-500'>
                        Send an invitation to join your team
                      </p>
                    </div>
                    <form onSubmit={handleInviteSubmit} className='space-y-4'>
                      <div className='space-y-2'>
                        <Label
                          htmlFor='email-empty'
                          className='text-sm font-medium'
                        >
                          Email Address
                        </Label>
                        <Input
                          id='email-empty'
                          type='email'
                          placeholder='colleague@example.com'
                          value={inviteForm.email}
                          onChange={(e) =>
                            setInviteForm((prev) => ({
                              ...prev,
                              email: e.target.value,
                            }))
                          }
                          className='h-10'
                        />
                      </div>
                      <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                        <div className='space-y-2'>
                          <Label
                            htmlFor='firstname-empty'
                            className='text-sm font-medium'
                          >
                            First Name
                          </Label>
                          <Input
                            id='firstname-empty'
                            type='text'
                            placeholder='John'
                            value={inviteForm.firstname}
                            onChange={(e) =>
                              setInviteForm((prev) => ({
                                ...prev,
                                firstname: e.target.value,
                              }))
                            }
                            className='h-10'
                          />
                        </div>
                        <div className='space-y-2'>
                          <Label
                            htmlFor='lastname-empty'
                            className='text-sm font-medium'
                          >
                            Last Name
                          </Label>
                          <Input
                            id='lastname-empty'
                            type='text'
                            placeholder='Doe'
                            value={inviteForm.lastname}
                            onChange={(e) =>
                              setInviteForm((prev) => ({
                                ...prev,
                                lastname: e.target.value,
                              }))
                            }
                            className='h-10'
                          />
                        </div>
                      </div>
                      <div className='space-y-2'>
                        <Label
                          htmlFor='role-empty'
                          className='text-sm font-medium'
                        >
                          Role
                        </Label>
                        <select
                          id='role-empty'
                          className='w-full rounded-md border border-input bg-background px-3 py-2 h-10'
                          value={inviteForm.role}
                          onChange={(e) =>
                            setInviteForm((prev) => ({
                              ...prev,
                              role: e.target.value,
                            }))
                          }
                        >
                          <option value='doula'>Doula</option>
                          <option value='admin'>Admin</option>
                          <option value='hr'>
                            HR — doula profiles, documents and background checks
                          </option>
                        </select>
                      </div>
                      <Button
                        type='submit'
                        className='w-full bg-green-600 hover:bg-green-700 h-10'
                      >
                        Send Invitation
                      </Button>
                    </form>
                  </PopoverContent>
                </Popover>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Edit Team Member Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Team Member</DialogTitle>
            <DialogDescription>
              Update the team member's information below.
            </DialogDescription>
          </DialogHeader>
          <div className='space-y-4 py-4'>
            <div className='space-y-2'>
              <Label htmlFor='edit-firstname'>First Name</Label>
              <Input
                id='edit-firstname'
                value={editForm.firstname}
                onChange={(e) =>
                  setEditForm((prev) => ({
                    ...prev,
                    firstname: e.target.value,
                  }))
                }
                placeholder='Enter first name'
              />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='edit-lastname'>Last Name</Label>
              <Input
                id='edit-lastname'
                value={editForm.lastname}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, lastname: e.target.value }))
                }
                placeholder='Enter last name'
              />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='edit-email'>Email</Label>
              <Input
                id='edit-email'
                type='email'
                value={editForm.email}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, email: e.target.value }))
                }
                placeholder='Enter email address'
              />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='edit-role'>Role</Label>
              <select
                disabled={editForm.role === 'hr'}
                id='edit-role'
                className='w-full rounded-md border border-input bg-background px-3 py-2'
                value={editForm.role}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, role: e.target.value }))
                }
              >
                <option value='doula'>Doula</option>
                <option value='admin'>Admin</option>
                {editForm.role === 'hr' && <option value='hr'>HR</option>}
              </select>
            </div>
            <div className='space-y-2'>
              <Label htmlFor='edit-address'>Address (Optional)</Label>
              <Input
                id='edit-address'
                type='text'
                value={editForm.address}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, address: e.target.value }))
                }
                placeholder='Enter address'
              />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='edit-bio'>Bio (Optional)</Label>
              <textarea
                id='edit-bio'
                className='w-full rounded-md border border-input bg-background px-3 py-2 min-h-[80px]'
                value={editForm.bio}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, bio: e.target.value }))
                }
                placeholder='Enter bio'
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant='outline'
              onClick={() => {
                setEditDialogOpen(false);
                setEditingMember(null);
              }}
              disabled={isUpdating}
            >
              Cancel
            </Button>
            <Button onClick={updateMember} disabled={isUpdating}>
              {isUpdating ? 'Saving...' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove Team Member</DialogTitle>
            <DialogDescription>
              Remove this member from this organization? Their platform login,
              memberships in other organizations, and this organization’s
              historical profile and documents will be kept. An invitation is
              required to return.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant='outline'
              onClick={() => {
                setDeleteConfirmOpen(false);
                setMemberToDelete(null);
              }}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant='destructive'
              onClick={deleteMember}
              disabled={isDeleting}
            >
              {isDeleting ? 'Removing...' : 'Remove'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DocumentPreview
        source={documentPreview}
        onClose={() => setDocumentPreview(null)}
      />
      <Dialog open={documentsDialogOpen} onOpenChange={setDocumentsDialogOpen}>
        <DialogContent className='max-w-2xl'>
          <DialogHeader>
            <DialogTitle>Review profile &amp; documents</DialogTitle>
            <DialogDescription>
              {documentsMember
                ? `${documentsMember.firstname} ${documentsMember.lastname}`
                : 'Uploaded doula documents'}
            </DialogDescription>
          </DialogHeader>
          <div className='space-y-3 py-2 max-h-[60vh] overflow-auto'>
            {documentsMember && (
              <section className='rounded-md border p-4 space-y-3'>
                <h3 className='font-semibold'>Profile</h3>
                <UserAvatar
                  fullName={`${documentsMember.firstname} ${documentsMember.lastname}`}
                  profile_picture={documentsMember.profile_picture ?? undefined}
                />
                <dl className='grid grid-cols-[7rem_minmax(0,1fr)] sm:grid-cols-[9rem_minmax(0,1fr)] gap-x-4 gap-y-3 text-sm [&>dt]:font-semibold [&>dt]:text-gray-600 [&>dd]:min-w-0 [&>dd]:break-words'>
                  <dt>Name</dt>
                  <dd>
                    {documentsMember.firstname} {documentsMember.lastname}
                  </dd>
                  <dt>Email</dt>
                  <dd>{documentsMember.email || 'Not provided'}</dd>
                  <dt>Phone</dt>
                  <dd>
                    {formatPhone(documentsMember.phone_number) ||
                      'Not provided'}
                  </dd>
                  <dt>Address</dt>
                  <dd>{formatAddress(documentsMember) || 'Not provided'}</dd>
                  <dt>Bio</dt>
                  <dd className='whitespace-pre-wrap'>
                    {documentsMember.bio || 'Not provided'}
                  </dd>
                  <dt>Certifications</dt>
                  <dd>
                    <CertificationsList
                      certifications={documentsMember.certifications}
                    />
                  </dd>
                  <dt>Account status</dt>
                  <dd className='capitalize'>
                    {documentsMember.account_status}
                  </dd>
                  <dt>Profile review</dt>
                  <dd>
                    {
                      {
                        draft: 'Profile incomplete',
                        submitted: 'Pending review',
                        changes_requested: 'Changes requested',
                        approved: 'Approved',
                      }[documentsMember.profile_review_status]
                    }
                  </dd>
                  <dt>Submitted</dt>
                  <dd>
                    {documentsMember.profile_submitted_at
                      ? new Date(
                          documentsMember.profile_submitted_at
                        ).toLocaleDateString()
                      : 'Not submitted yet'}
                  </dd>
                </dl>
                <p className='text-sm'>
                  Review the profile and documents below. Use “Approve profile”
                  to record your decision. If anything needs to be corrected,
                  enter the reason and send requested changes.
                </p>

                {documentsMember.profile_review_status ===
                  'changes_requested' && (
                  <div className='rounded border border-amber-300 bg-amber-50 p-3'>
                    <strong>Waiting for the doula to resolve:</strong>
                    <p className='whitespace-pre-wrap'>
                      {documentsMember.profile_review_reason}
                    </p>
                  </div>
                )}
                {documentsMember.profile_submitted_at ? (
                  documentsMember.profile_review_status !== 'approved' && (
                    <section
                      aria-label='Request profile changes'
                      className='space-y-2 rounded-md border border-amber-200 bg-amber-50 p-3'
                    >
                      <h4 className='font-medium text-amber-950'>
                        Request profile changes
                      </h4>
                      <p className='text-xs text-amber-900'>
                        Use this only for corrections to profile information. A
                        separate rejection reason is entered on each document.
                      </p>
                      <Label htmlFor='profile-change-reason'>
                        Profile change reason
                      </Label>
                      <Textarea
                        id='profile-change-reason'
                        value={profileChangeReason}
                        onChange={(e) => setProfileChangeReason(e.target.value)}
                        maxLength={2000}
                        placeholder='Explain which profile information needs to be corrected.'
                      />
                      <Button
                        variant='outline'
                        disabled={reviewBusy}
                        onClick={() => void handleRequestProfileChanges()}
                      >
                        {reviewBusy
                          ? 'Sending...'
                          : 'Send profile change request'}
                      </Button>
                    </section>
                  )
                ) : (
                  <p className='rounded border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900'>
                    This profile has not been submitted. Approval and requested
                    changes become available after onboarding is complete.
                  </p>
                )}
                {documentsMember.profile_submitted_at && (
                  <>
                    <Button
                      disabled={
                        reviewBusy ||
                        documentsLoading ||
                        !documentsLoaded ||
                        documentsMember.profile_review_status === 'approved'
                      }
                      onClick={() => void handleApproveProfile()}
                    >
                      {documentsMember.profile_review_status === 'approved'
                        ? 'Profile approved'
                        : reviewBusy
                          ? 'Saving...'
                          : 'Approve profile'}
                    </Button>
                    {documentsMember.profile_review_status !== 'approved' && (
                      <p className='text-xs text-muted-foreground'>
                        Approves profile information only. Background clearance
                        and required documents are reviewed separately; all
                        three must be approved to complete onboarding.
                      </p>
                    )}
                  </>
                )}
              </section>
            )}

            <BackgroundCheckStatus
              value={backgroundCheck}
              doulaId={documentsMember?.id}
              canManage={canManageBackgroundCheck}
              onChanged={() => {
                if (documentsMember) {
                  void handleOpenDocuments(documentsMember);
                  void fetchTeam();
                }
              }}
            />
            <div className='pt-1'>
              <h3 className='font-semibold'>Documents</h3>
              <p className='text-sm text-muted-foreground'>
                Approve each document or open its own rejection form below.
              </p>
            </div>
            {documentsLoading ? (
              <p className='text-sm text-gray-500'>Loading documents...</p>
            ) : documentsItems.length === 0 ? (
              <p className='text-sm text-gray-500'>
                No document status available.
              </p>
            ) : (
              documentsItems.map((item) => {
                const label =
                  (DOCUMENT_TYPE_LABELS as Record<string, string>)[
                    item.document_type
                  ] ?? item.document_type;
                const uploadedAt = item.uploaded_at
                  ? new Date(item.uploaded_at)
                  : null;
                const uploadedAtLabel =
                  uploadedAt && !Number.isNaN(uploadedAt.getTime())
                    ? uploadedAt.toLocaleDateString()
                    : null;

                return (
                  <div
                    key={`${item.document_type}-${item.document_id ?? 'missing'}`}
                    className={`rounded-md border border-gray-200 p-3 ${isRequiredDocument(item.document_type) && ['missing', 'rejected'].includes(item.status) ? 'border-l-4 border-l-amber-500' : ''}`}
                  >
                    <div className='flex flex-wrap items-start justify-between gap-3'>
                      <div className='min-w-0 w-full sm:w-auto sm:flex-1'>
                        <p className='text-sm font-medium text-gray-900'>
                          {label}{' '}
                          {isRequiredDocument(item.document_type) ? (
                            <Badge className='bg-red-50 text-red-600'>
                              Required
                            </Badge>
                          ) : (
                            <Badge variant='outline'>Optional</Badge>
                          )}
                        </p>
                        <p className='text-xs text-gray-500 capitalize'>
                          Status: {item.status}
                        </p>
                        {item.file_name && (
                          <p className='text-xs text-gray-500 truncate'>
                            File: {item.file_name}
                          </p>
                        )}
                        {uploadedAtLabel && (
                          <p className='text-xs text-gray-500'>
                            Uploaded: {uploadedAtLabel}
                          </p>
                        )}
                        {item.rejection_reason && (
                          <p className='text-xs text-red-600'>
                            Reason: {item.rejection_reason}
                          </p>
                        )}
                      </div>
                      {documentsMember?.profile_submitted_at &&
                        item.document_id &&
                        item.status !== 'approved' && (
                          <Button
                            size='sm'
                            variant='outline'
                            disabled={reviewBusy}
                            onClick={() =>
                              setDocumentRejection({
                                documentId: item.document_id!,
                                label,
                                reason: item.rejection_reason ?? '',
                              })
                            }
                          >
                            {item.status === 'rejected'
                              ? 'Update rejection'
                              : 'Reject document'}
                          </Button>
                        )}
                      {documentsMember?.profile_submitted_at &&
                        item.document_id &&
                        item.status !== 'approved' && (
                          <Button
                            size='sm'
                            disabled={reviewBusy}
                            onClick={() =>
                              void handleApproveDocument(item.document_id!)
                            }
                          >
                            Approve document
                          </Button>
                        )}
                      {documentsMember?.id && item.document_id && (
                        <Button
                          size='sm'
                          variant='outline'
                          onClick={() =>
                            void handlePreviewDocument(
                              documentsMember.id,
                              item.document_id!,
                              item.file_name
                            )
                          }
                        >
                          View
                        </Button>
                      )}
                      {documentsMember?.id && item.document_id && (
                        <Button
                          size='sm'
                          variant='outline'
                          disabled={downloadingDocumentId === item.document_id}
                          onClick={() =>
                            void handleDownloadDocument(
                              documentsMember.id,
                              item.document_id!,
                              item.file_name
                            )
                          }
                        >
                          <Download className='h-4 w-4 mr-1' />
                          {downloadingDocumentId === item.document_id
                            ? 'Downloading...'
                            : 'Download'}
                        </Button>
                      )}
                    </div>
                    {documentRejection &&
                      documentRejection.documentId === item.document_id && (
                        <div className='mt-3 space-y-2 rounded-md border border-red-200 bg-red-50 p-3'>
                          <Label
                            htmlFor={`document-rejection-${item.document_id}`}
                          >
                            Reason for rejecting {label}
                          </Label>
                          <Textarea
                            id={`document-rejection-${item.document_id}`}
                            value={documentRejection.reason}
                            maxLength={2000}
                            placeholder='Explain what is wrong with this document and what must be uploaded instead.'
                            onChange={(e) =>
                              setDocumentRejection((current) =>
                                current
                                  ? { ...current, reason: e.target.value }
                                  : current
                              )
                            }
                          />
                          <div className='flex flex-wrap gap-2'>
                            <Button
                              size='sm'
                              variant='destructive'
                              disabled={reviewBusy}
                              onClick={() => void handleRejectDocument()}
                            >
                              {reviewBusy
                                ? 'Rejecting...'
                                : item.status === 'rejected'
                                  ? 'Update document rejection'
                                  : 'Send document rejection'}
                            </Button>
                            <Button
                              size='sm'
                              variant='outline'
                              disabled={reviewBusy}
                              onClick={() => setDocumentRejection(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      )}
                  </div>
                );
              })
            )}
            {archivedDocuments.length > 0 && (
              <details className='rounded-md border border-gray-200 p-3'>
                <summary className='cursor-pointer text-sm font-medium text-gray-700'>
                  Archived documents
                </summary>
                <div className='mt-3 space-y-2'>
                  {archivedDocuments.map((item) => (
                    <div
                      key={`${item.document_type}-${item.document_id ?? 'archived'}`}
                      className='text-sm text-gray-700'
                    >
                      <p className='font-medium'>
                        {(DOCUMENT_TYPE_LABELS as Record<string, string>)[
                          item.document_type
                        ] ?? item.document_type}
                      </p>
                      {item.file_name && (
                        <p className='text-xs text-gray-500'>
                          {item.file_name}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
          <DialogFooter>
            <Button
              variant='outline'
              onClick={() => {
                setDocumentsDialogOpen(false);
                setDocumentsMember(null);
                setDocumentsItems([]);
                setArchivedDocuments([]);
                setProfileChangeReason('');
                setDocumentRejection(null);
              }}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
