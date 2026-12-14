const LOGO_WIDTH = 960;
const LOGO_HEIGHT = 209;

/**
 * Bandeau de marque pleine largeur, toujours sur fond sombre `#050b10` (#night).
 * Le logo complet y remplace le symbole et le mot « Spark » de l’en-tête.
 */
export function BrandBanner() {
  return (
    <div className="bg-night">
      <div className="mx-auto flex w-full max-w-6xl justify-center px-4 py-5 sm:py-8">
        <img
          src="/spark-logo-480.webp"
          srcSet="/spark-logo-480.webp 480w, /spark-logo-960.webp 960w"
          sizes="(min-width: 640px) 480px, 288px"
          width={LOGO_WIDTH}
          height={LOGO_HEIGHT}
          alt="Spark, Network Wake Systems"
          fetchPriority="high"
          decoding="async"
          className="h-auto w-72 sm:w-[480px]"
        />
      </div>
    </div>
  );
}
