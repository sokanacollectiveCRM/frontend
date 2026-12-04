import HrWorkspace from './features/hr/HrWorkspace';
import StaffPermissionsPage from './features/staff-permissions/StaffPermissionsPage';
import NavLayout from '@/common/layouts/NavLayout';
import { AuthPublicRoutes, AuthRoutes } from '@/features/auth/AuthRoutes';
import ClientLogin from '@/features/auth/ClientLogin';
import RequestPasswordReset from '@/features/auth/RequestPasswordReset';
import AcceptInvite from '@/features/auth/AcceptInvite';
import ChooseOrganization from '@/features/auth/ChooseOrganization';
import SetPassword from '@/features/auth/SetPassword';
import VerifyEmail from '@/features/auth/VerifyEmail';
import { EmailVerifiedRoute } from '@/common/components/routes/EmailVerifiedRoute';
import ClientRoutes from '@/features/clients/ClientRoutes';
import Home from '@/features/dashboard-home/Home';
import ClientDashboard from '@/features/client-dashboard/ClientDashboard';
import NotFound from '@/features/not-found/NotFound';
import PipelineRoutes from '@/features/pipeline/PipelineRoutes';
import RequestRoutes from '@/features/request/RequestRoutes';
import { Route, Routes } from 'react-router-dom';
import {
  BillingPortalRoute,
  ClientPortalRoute,
  NonBillingOnlyRoute,
  MedicaidCredentialingRoute,
  PrivateRoute,
  PublicOnlyRoute,
  StaffCrmRoute,
} from './common/components/routes/ProtectedRoutes';
import DashboardLayout from './common/layouts/DashboardLayout';
import { DemographicsRoute } from './features/demographics/DemographicsRoute';
import { FinancialRoute } from './features/financial/FinancialRoute';
import CreateCustomerRoutes from './features/clients/create-customer/createCustomerRoute';
import ContractRoutes from './features/contracts/ContractRoutes';
import HoursRoutes from './features/hours/HoursRoute';
import InboxRoutes from './features/inbox/InboxRoutes';
import QuickBooksRoutes from './features/integrations/QuickBooksRoutes';
import InvoiceRoute from './features/InvoicesPage/InvoiceRoute';
import IntakeFormSettingsPage from './features/intake-form/IntakeFormSettingsPage';
import IntakeFormClientPreview from './features/intake-form/IntakeFormClientPreview';
import MyAccountRoutes from './features/my-account/MyAccountRoutes';
import PaymentsRoute from './features/payments/PaymentsRoute';
import ProfileRoutes from './features/profiles/ProfileRoutes';
import TeamRoutes from './features/teams/teamRoutes';
import DoulaDashboardRoutes from './features/doula-dashboard/DoulaDashboardRoutes';
import CredentialingPage from './features/medicaid-credentialing/CredentialingPage';
import ContractSignedPage from './pages/ContractSignedPage';
import BillingPortalRoutes from './features/billing-portal/BillingPortalRoutes';
import {
  LegacySigningRedirect,
  PublicSigningEntry,
} from './features/public-signing/PublicSigningEntry';

const AppRoutes = () => (
  <Routes>
    {/* Client Portal Auth Routes - Must be first, No Sidebar, Always Accessible */}
    {/* These routes are completely standalone, outside all wrappers */}
    <Route path='/auth/set-password' element={<SetPassword />} />
    <Route path='/auth/verify-email' element={<VerifyEmail />} />
    <Route path='/auth/client-login' element={<ClientLogin />} />
    <Route path='/accept-invite' element={<AcceptInvite />} />
    <Route path='/choose-organization' element={<ChooseOrganization />} />
    <Route path='/signing/:token' element={<LegacySigningRedirect />} />
    <Route path='/signing' element={<PublicSigningEntry />} />

    {/* Public org-branded intake — no platform Cove NavBar */}
    {RequestRoutes()}

    <Route>
      <Route element={<NavLayout />}>
        <Route path='forgot-password' element={<RequestPasswordReset />} />
        <Route element={<PublicOnlyRoute />}>
          {AuthRoutes()}
          {AuthPublicRoutes()}
        </Route>
      </Route>
    </Route>

    {/* Contract Signed Success Page - No Sidebar, No Auth */}
    <Route path='/contract-signed' element={<ContractSignedPage />} />

    <Route element={<PrivateRoute />}>
      <Route
        path='/settings/intake-form/preview'
        element={<IntakeFormClientPreview />}
      />
    </Route>

    <Route>
      <Route element={<DashboardLayout />}>
        <Route element={<PrivateRoute />}>
          <Route element={<EmailVerifiedRoute />}>
            <Route element={<MedicaidCredentialingRoute />}>
              <Route
                path='/medicaid-credentialing'
                element={<CredentialingPage />}
              />
            </Route>
            <Route path='/hr/*' element={<HrWorkspace />} />
            <Route
              path='/settings/intake-form'
              element={<IntakeFormSettingsPage />}
            />
            <Route element={<BillingPortalRoute />}>
              {BillingPortalRoutes()}
            </Route>
            <Route element={<NonBillingOnlyRoute />}>
              <Route index element={<Home />} />
              {MyAccountRoutes()}
              <Route element={<ClientPortalRoute />}>
                <Route
                  path='/profile'
                  element={<ClientDashboard view='profile' />}
                />
                <Route
                  path='/billing'
                  element={<ClientDashboard view='billing' />}
                />
              </Route>
              <Route element={<StaffCrmRoute />}>
                <Route
                  path='/settings/staff-permissions'
                  element={<StaffPermissionsPage />}
                />
                {ContractRoutes()}
                {PipelineRoutes()}
                {ClientRoutes()}
                {PaymentsRoute()}
                {HoursRoutes()}
                {ProfileRoutes()}
                {TeamRoutes()}
                {InboxRoutes()}
                {QuickBooksRoutes()}
                {CreateCustomerRoutes()}
                {InvoiceRoute()}
                {FinancialRoute()}
                {DemographicsRoute()}
                {DoulaDashboardRoutes()}
              </Route>
            </Route>
          </Route>
        </Route>
      </Route>
    </Route>

    <Route path='*' element={<NotFound />} />
  </Routes>
);

export default AppRoutes;
