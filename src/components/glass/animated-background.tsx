/**
 * Degradado suave + orbes (violeta, azul, turquesa). Decorativo.
 * Rendimiento: sin filter: blur ni animación del degradado; en móvil los orbes son estáticos y en
 * escritorio flotan solo con `transform` (se resuelve en la GPU, sin repintar).
 */
export function AnimatedBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-violet-100 via-sky-100 to-teal-100 dark:from-[#0c0a2e] dark:via-[#0a1740] dark:to-[#052b33]" />
      <div className="orb orb-violet -left-40 -top-40 h-[34rem] w-[34rem] md:animate-orb-float md:will-change-transform" />
      <div className="orb orb-blue -right-48 top-1/4 h-[38rem] w-[38rem] md:animate-orb-float md:will-change-transform [animation-delay:-6s]" />
      <div className="orb orb-teal -bottom-44 left-1/4 h-[36rem] w-[36rem] md:animate-orb-float md:will-change-transform [animation-delay:-12s]" />
    </div>
  );
}
