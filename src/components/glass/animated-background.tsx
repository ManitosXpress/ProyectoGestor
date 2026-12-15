/** Degradado animado suave + orbes difuminados (violeta, azul, turquesa). Decorativo. */
export function AnimatedBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 animate-gradient-shift bg-gradient-to-br from-violet-100 via-sky-100 to-teal-100 bg-[length:300%_300%] dark:from-[#0c0a2e] dark:via-[#0a1740] dark:to-[#052b33]" />
      <div className="absolute -left-24 -top-24 h-[28rem] w-[28rem] animate-orb-float rounded-full bg-violet-500/30 blur-3xl dark:bg-violet-600/30" />
      <div className="absolute -right-32 top-1/4 h-[32rem] w-[32rem] animate-orb-float rounded-full bg-sky-500/30 blur-3xl [animation-delay:-6s] dark:bg-blue-600/25" />
      <div className="absolute -bottom-32 left-1/4 h-[30rem] w-[30rem] animate-orb-float rounded-full bg-teal-400/30 blur-3xl [animation-delay:-12s] dark:bg-teal-500/20" />
    </div>
  );
}
