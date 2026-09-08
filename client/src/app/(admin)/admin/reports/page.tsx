import ReportListClient from '@/components/admin/ReportListClient';

// 권한 검사는 (admin)/layout.tsx의 AdminGate가 담당한다
const AdminReportsPage = () => <ReportListClient />;

export default AdminReportsPage;
