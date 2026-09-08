import AdminDashboard from '@/components/admin/AdminDashboard';

// 권한 검사는 (admin)/layout.tsx의 AdminGate가 담당한다
const AdminPage = () => <AdminDashboard />;

export default AdminPage;
