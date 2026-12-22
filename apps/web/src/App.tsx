import React from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useAppStore } from '@/store/useAppStore';
import { useLiveAuth } from '@/store/useLiveAuth';
import { AppShell, ROLE_HOME } from '@/components/layout';
import { useSession } from '@/lib/selectors';
import type { Role } from '@/lib/types';
import Landing from '@/pages/Landing';
import Login from '@/pages/Login';
import PortalLogin from '@/pages/PortalLogin';
import { AccessDenied } from '@/pages/AccessDenied';
import NotificationsPage from '@/pages/Notifications';
import SettingsPage from '@/pages/Settings';
import CustomerHome from '@/features/customer/Home';
import CustomerVehicles from '@/features/customer/Vehicles';
import VehicleShop from '@/features/customer/Shop';
import RaiseWizard from '@/features/customer/RaiseWizard';
import Emergency from '@/features/customer/Emergency';
import CustomerProfile from '@/features/customer/Profile';
import ComplaintList from '@/features/complaints/ComplaintList';
import ComplaintDetail from '@/features/complaints/ComplaintDetail';
import MessagesPage from '@/features/complaints/MessagesPage';
import DealershipDashboard from '@/features/dealership/Dashboard';
import DealershipInspections from '@/features/dealership/Inspections';
import DealershipEscalations from '@/features/dealership/Escalations';
import ReportsPage from '@/features/reports/ReportsPage';
import ManufacturerOverview from '@/features/manufacturer/Overview';
import ManufacturerDealerships from '@/features/manufacturer/Dealerships';
import ManufacturerWarranty from '@/features/manufacturer/Warranty';
import AnalyticsPage from '@/features/manufacturer/Analytics';
import AdminOverview from '@/features/admin/Overview';
import AdminUsers from '@/features/admin/Users';
import AdminOrganisations from '@/features/admin/Organisations';
import AdminCatalogue from '@/features/admin/Catalogue';
import AdminAudit from '@/features/admin/Audit';

/** Resets scroll position on navigation (keeps in-page anchor links working). */
function ScrollToTop() {
  const { pathname, hash } = useLocation();
  React.useEffect(() => {
    if (hash) return; // let the browser jump to the anchor
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname, hash]);
  return null;
}

/** Keeps Firebase auth in sync with the store (restores sessions, handles Google redirect returns). */
function LiveAuthBootstrap() {
  const bootstrap = useLiveAuth((s) => s.bootstrap);
  React.useEffect(() => bootstrap(), [bootstrap]);
  return null;
}

function SessionLoader({ label }: { label: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background">
      <span className="flex size-12 animate-pulse items-center justify-center rounded-2xl bg-navy-800 text-cyan-300 shadow-lift">
        <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z" />
        </svg>
      </span>
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

function PortalRoute() {
  const { portal } = useParams();
  if (portal !== 'customer' && portal !== 'dealership' && portal !== 'manufacturer' && portal !== 'admin') return <Navigate to="/login" replace />;
  return <PortalLogin portalKey={portal} />;
}

function Protected() {
  const { userId } = useSession();
  const liveStatus = useLiveAuth((s) => s.status);
  const location = useLocation();
  if (!userId) {
    // A live Firebase session may still be restoring (token → profile → RLS data).
    if (liveStatus === 'loading' || liveStatus === 'signing_in') return <SessionLoader label="Restoring your secure session…" />;
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

function RequireRole({ roles, children }: { roles: Role[]; children: React.ReactNode }) {
  const { role } = useSession();
  const location = useLocation();
  if (!role) return <Navigate to="/login" replace />;
  // Wrong role → explicit 403 screen (not a silent redirect) so access boundaries are visible.
  if (!roles.includes(role)) return <AccessDenied required={roles} resource={location.pathname} />;
  return <>{children}</>;
}

function HomeRedirect() {
  const { role } = useSession();
  if (!role) return <Navigate to="/login" replace />;
  return <Navigate to={ROLE_HOME[role]} replace />;
}

/** Demo helper: /app?as=u_admin signs straight into that demo workspace. */
function DemoAutoLogin() {
  const userId = useAppStore((s) => s.userId);
  const signIn = useAppStore((s) => s.signIn);
  const db = useAppStore((s) => s.db);
  const location = useLocation();
  const navigate = useNavigate();
  React.useEffect(() => {
    const params = new URLSearchParams(location.search);
    const as = params.get('as');
    const mode = useAppStore.getState().mode;
    if (as && !userId && mode === 'demo' && db.profiles.some((p) => p.id === as)) {
      signIn(as);
      params.delete('as');
      navigate({ pathname: location.pathname, search: params.toString() ? `?${params.toString()}` : '' }, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

export default function App() {
  return (
    <>
      <LiveAuthBootstrap />
      <ScrollToTop />
      <DemoAutoLogin />
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/login/:portal" element={<PortalRoute />} />

      <Route path="/app" element={<Protected />}>
        <Route index element={<HomeRedirect />} />

        {/* Shared */}
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="complaints/:complaintId" element={<ComplaintDetail />} />
        <Route path="messages" element={<MessagesPage />} />
        <Route path="settings" element={<SettingsPage />} />

        {/* Customer */}
        <Route path="home" element={<RequireRole roles={['customer']}><CustomerHome /></RequireRole>} />
        <Route path="vehicles" element={<RequireRole roles={['customer']}><CustomerVehicles /></RequireRole>} />
        <Route path="shop" element={<RequireRole roles={['customer']}><VehicleShop /></RequireRole>} />
        <Route path="raise" element={<RequireRole roles={['customer']}><RaiseWizard /></RequireRole>} />
        <Route path="emergency" element={<RequireRole roles={['customer']}><Emergency /></RequireRole>} />
        <Route path="profile" element={<RequireRole roles={['customer']}><CustomerProfile /></RequireRole>} />
        <Route path="complaints" element={<RequireRole roles={['customer']}><ComplaintList scope="customer" /></RequireRole>} />

        {/* Dealership */}
        <Route path="dealership" element={<RequireRole roles={['dealership_owner']}><DealershipDashboard /></RequireRole>} />
        <Route path="dealership/complaints" element={<RequireRole roles={['dealership_owner']}><ComplaintList scope="dealership" /></RequireRole>} />
        <Route path="dealership/inspections" element={<RequireRole roles={['dealership_owner']}><DealershipInspections /></RequireRole>} />
        <Route path="dealership/escalations" element={<RequireRole roles={['dealership_owner']}><DealershipEscalations /></RequireRole>} />
        <Route path="dealership/reports" element={<RequireRole roles={['dealership_owner']}><ReportsPage scope="dealership" /></RequireRole>} />

        {/* Manufacturer */}
        <Route path="manufacturer" element={<RequireRole roles={['manufacturer_owner']}><ManufacturerOverview /></RequireRole>} />
        <Route path="manufacturer/dealerships" element={<RequireRole roles={['manufacturer_owner']}><ManufacturerDealerships /></RequireRole>} />
        <Route path="manufacturer/complaints" element={<RequireRole roles={['manufacturer_owner']}><ComplaintList scope="manufacturer" /></RequireRole>} />
        <Route path="manufacturer/escalations" element={<RequireRole roles={['manufacturer_owner']}><DealershipEscalations mode="manufacturer" /></RequireRole>} />
        <Route path="manufacturer/warranty" element={<RequireRole roles={['manufacturer_owner']}><ManufacturerWarranty /></RequireRole>} />
        <Route path="manufacturer/analytics" element={<RequireRole roles={['manufacturer_owner']}><AnalyticsPage scope="manufacturer" /></RequireRole>} />
        <Route path="manufacturer/reports" element={<RequireRole roles={['manufacturer_owner']}><ReportsPage scope="manufacturer" /></RequireRole>} />

        {/* Super Admin */}
        <Route path="admin" element={<RequireRole roles={['super_admin']}><AdminOverview /></RequireRole>} />
        <Route path="admin/users" element={<RequireRole roles={['super_admin']}><AdminUsers /></RequireRole>} />
        <Route path="admin/manufacturers" element={<RequireRole roles={['super_admin']}><AdminOrganisations tab="manufacturers" /></RequireRole>} />
        <Route path="admin/dealerships" element={<RequireRole roles={['super_admin']}><AdminOrganisations tab="dealerships" /></RequireRole>} />
        <Route path="admin/vehicles" element={<RequireRole roles={['super_admin']}><AdminCatalogue /></RequireRole>} />
        <Route path="admin/complaints" element={<RequireRole roles={['super_admin']}><ComplaintList scope="admin" /></RequireRole>} />
        <Route path="admin/analytics" element={<RequireRole roles={['super_admin']}><AnalyticsPage scope="admin" /></RequireRole>} />
        <Route path="admin/audit" element={<RequireRole roles={['super_admin']}><AdminAudit /></RequireRole>} />
        <Route path="admin/settings" element={<RequireRole roles={['super_admin']}><SettingsPage /></RequireRole>} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  );
}
