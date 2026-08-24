import AdminGate from '@/components/admin/AdminGate';
import ReportListClient from '@/components/admin/ReportListClient';

const AdminReportsPage = () => (
  <AdminGate>
    <ReportListClient />
  </AdminGate>
);

export default AdminReportsPage;
