export function AmbientBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden z-0"
    >
      {/* Top radial glow */}
      <div className="absolute -top-[20%] left-1/2 -translate-x-1/2 w-[1100px] h-[650px] bg-gradient-to-b from-blue-200/40 via-indigo-100/30 to-transparent dark:from-blue-600/20 dark:via-indigo-600/10 dark:to-transparent blur-[130px] dark:blur-[140px] rounded-full" />
      {/* Left accent glow */}
      <div className="absolute top-[35%] -left-[180px] w-[550px] h-[550px] bg-sky-200/30 dark:bg-sky-500/10 blur-[140px] dark:blur-[150px] rounded-full" />
      {/* Right accent glow */}
      <div className="absolute top-[60%] -right-[180px] w-[600px] h-[600px] bg-indigo-100/40 dark:bg-indigo-500/10 blur-[140px] dark:blur-[150px] rounded-full" />
      {/* Architectural 32px precision grid */}
      <div className="absolute inset-0 grid-bg-light dark:grid-bg-dark opacity-80 dark:opacity-75" />
    </div>
  );
}
