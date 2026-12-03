// ── 스켈레톤 ───────────────────────────────────────────────────────────────

const SkeletonPost = () => (
  <div className="bg-white dark:bg-[#2c2c2e] rounded-2xl p-5 border border-gray-100 dark:border-white/8 flex flex-col gap-3">
    <div className="skeleton h-4 w-2/3 rounded-full" />
    <div className="skeleton h-3 w-full rounded-full" />
    <div className="skeleton h-3 w-1/2 rounded-full" />
    <div className="flex gap-3 mt-1">
      <div className="skeleton h-3 w-16 rounded-full" />
      <div className="skeleton h-3 w-16 rounded-full" />
    </div>
  </div>
);

export default SkeletonPost;
