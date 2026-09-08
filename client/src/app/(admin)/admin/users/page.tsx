import UserListClient from '@/components/admin/UserListClient';

// 권한 검사는 (admin)/layout.tsx의 AdminGate가 담당한다
const AdminUsersPage = () => <UserListClient />;

export default AdminUsersPage;
