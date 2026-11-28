export function AdminBackdrop() {
  return (
    <div aria-hidden="true" className="fixed inset-0 pointer-events-none overflow-hidden z-0 admin-canvas">
      <div className="absolute -top-40 -left-32 h-[520px] w-[520px] rounded-full bg-blue-400/20 dark:bg-blue-600/18 blur-[120px]" />
      <div className="absolute top-1/4 -right-32 h-[480px] w-[480px] rounded-full bg-sky-300/25 dark:bg-indigo-600/15 blur-[130px]" />
      <div className="absolute -bottom-36 left-1/3 h-[460px] w-[460px] rounded-full bg-indigo-300/20 dark:bg-blue-500/12 blur-[130px]" />
    </div>
  );
}
