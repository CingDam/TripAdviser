import AdminGate from '@/components/admin/AdminGate';
import UserListClient from '@/components/admin/UserListClient';

const AdminUsersPage = () => (
  <AdminGate>
    <UserListClient />
  </AdminGate>
);

export default AdminUsersPage;
