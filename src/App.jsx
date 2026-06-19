import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth }        from './context/AuthContext'
import { ToastProvider }               from './context/ToastContext'
import { NotificationProvider }        from './context/NotificationContext'
import { OfflineQueueProvider }        from './context/OfflineQueueContext'

import ProtectedRoute             from './components/common/ProtectedRoute'
import LoginPage                  from './pages/auth/LoginPage'
import WaiterDashboard            from './pages/waiter/WaiterDashboard'
import CreateOrderPage            from './pages/waiter/CreateOrderPage'
import OrderDetailPage            from './pages/waiter/OrderDetailPage'
import EditOrderPage              from './pages/waiter/EditOrderPage'
import WaiterNotificationsPage    from './pages/waiter/WaiterNotificationsPage'
import ChefDashboard              from './pages/chef/ChefDashboard'
import FoodAvailabilityPage       from './pages/chef/FoodAvailabilityPage'
import ChefNotificationsPage      from './pages/chef/ChefNotificationsPage'
import BillingDashboard           from './pages/cashier/BillingDashboard'
import GenerateBillPage           from './pages/cashier/GenerateBillPage'
import PaymentConfirmPage         from './pages/cashier/PaymentConfirmPage'
import ReceiptViewPage            from './pages/cashier/ReceiptViewPage'
import SettingsPage               from './pages/cashier/SettingsPage'
import MenuManagementPage         from './pages/cashier/MenuManagementPage'
import CategoryManagementPage     from './pages/cashier/CategoryManagementPage'
import TableManagementPage        from './pages/cashier/TableManagementPage'
import StaffManagementPage        from './pages/cashier/StaffManagementPage'
import DailyReportsPage           from './pages/cashier/DailyReportsPage'
import MonthlyReportsPage         from './pages/cashier/MonthlyReportsPage'
import EndOfDayReportPage         from './pages/cashier/EndOfDayReportPage'
import AuditLogsPage              from './pages/cashier/AuditLogsPage'

const ROLE_HOME = {
  waiter:  '/waiter',
  chef:    '/chef',
  cashier: '/cashier',
}

function RootRedirect() {
  const { session, profile, loading } = useAuth()
  if (loading || (session && !profile)) return null
  if (!session) return <Navigate to="/login" replace />
  const home = ROLE_HOME[profile?.roles?.name] ?? '/login'
  return <Navigate to={home} replace />
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/"      element={<RootRedirect />} />

      <Route element={<ProtectedRoute allowedRoles={['waiter']} />}>
        <Route path="/waiter"                      element={<WaiterDashboard />} />
        <Route path="/waiter/new"                  element={<CreateOrderPage />} />
        <Route path="/waiter/order/:id"            element={<OrderDetailPage />} />
        <Route path="/waiter/order/:id/edit"       element={<EditOrderPage />} />
        <Route path="/waiter/notifications"        element={<WaiterNotificationsPage />} />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['chef']} />}>
        <Route path="/chef"                    element={<ChefDashboard />} />
        <Route path="/chef/availability"       element={<FoodAvailabilityPage />} />
        <Route path="/chef/notifications"      element={<ChefNotificationsPage />} />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['cashier']} />}>
        <Route path="/cashier"                          element={<BillingDashboard />} />
        <Route path="/cashier/order/:id/bill"           element={<GenerateBillPage />} />
        <Route path="/cashier/order/:id/payment"        element={<PaymentConfirmPage />} />
        <Route path="/cashier/order/:id/receipt"        element={<ReceiptViewPage />} />
        <Route path="/cashier/settings"                 element={<SettingsPage />} />
        <Route path="/cashier/menu"                     element={<MenuManagementPage />} />
        <Route path="/cashier/categories"               element={<CategoryManagementPage />} />
        <Route path="/cashier/tables"                   element={<TableManagementPage />} />
        <Route path="/cashier/staff"                    element={<StaffManagementPage />} />
        <Route path="/cashier/reports/daily"            element={<DailyReportsPage />} />
        <Route path="/cashier/reports/monthly"          element={<MonthlyReportsPage />} />
        <Route path="/cashier/reports/eod"              element={<EndOfDayReportPage />} />
        <Route path="/cashier/reports/audit"            element={<AuditLogsPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <OfflineQueueProvider>
            <NotificationProvider>
              <AppRoutes />
            </NotificationProvider>
          </OfflineQueueProvider>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
