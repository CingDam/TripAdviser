import AdminGate from '@/components/admin/AdminGate';
import AdminDashboard from '@/components/admin/AdminDashboard';

const AdminPage = () => (
  <AdminGate>
    <AdminDashboard />
  </AdminGate>
);

export default AdminPage;
