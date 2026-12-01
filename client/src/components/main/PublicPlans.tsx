import PublicPlanSlider from '@/components/plans/PublicPlanSlider';

// 메인 — 다른 여행자가 공개한 일정. 서비스로 만든 결과물을 바로 보여준다.
// 공개 일정이 없으면 PublicPlanSlider가 null을 돌려 섹션째 사라진다(여백까지)
const PublicPlans = () => (
  <div className="bg-[#F6F8FB] dark:bg-[#252527]">
    <div className="max-w-7xl mx-auto px-4">
      <PublicPlanSlider
        title="다른 여행자의 공개 일정"
        className="py-20 gap-8"
        headingClassName="text-3xl md:text-4xl font-extrabold tracking-tight"
      />
    </div>
  </div>
);

export default PublicPlans;
