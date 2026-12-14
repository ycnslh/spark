const LOGO_WIDTH = 960;
const LOGO_HEIGHT = 209;

/**
 * En-tête de marque : logo complet centré, sur le fond unique `#050b10`.
 * Plus de bandeau distinct ni d’en-tête collant : le logo reste en haut de page.
 */
export function BrandBanner() {
  return (
    <header>
      <div className="mx-auto flex w-full max-w-6xl justify-center px-4 pt-6 pb-2 sm:pt-9 sm:pb-3">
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
    </header>
  );
}
