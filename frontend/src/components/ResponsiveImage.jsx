import imageManifest from '@/data/imageManifest.json';

function toSrcSet(variants = []) {
  return variants.map(({ src, width }) => `${encodeURI(src)} ${width}w`).join(', ');
}

export default function ResponsiveImage({
  src,
  mobileSrc,
  alt = '',
  sizes = '100vw',
  width,
  height,
  loading = 'lazy',
  fetchPriority,
  ...rest
}) {
  const variants = imageManifest.images[src];
  const mobileVariants = mobileSrc ? imageManifest.images[mobileSrc] : null;
  if (!variants) {
    const image = (
      <img
        src={src}
        alt={alt}
        sizes={sizes}
        width={width}
        height={height}
        loading={loading}
        fetchPriority={fetchPriority}
        {...rest}
      />
    );
    if (!mobileSrc) return image;

    return (
      <picture>
        <source media="(max-width: 767px)" srcSet={mobileSrc} />
        {image}
      </picture>
    );
  }

  return (
    <picture>
      {mobileSrc && !mobileVariants && (
        <source media="(max-width: 767px)" srcSet={mobileSrc} />
      )}
      {mobileVariants && (
        <>
          <source
            media="(max-width: 767px)"
            type="image/avif"
            srcSet={toSrcSet(mobileVariants.avif)}
            sizes={sizes}
          />
          <source
            media="(max-width: 767px)"
            type="image/webp"
            srcSet={toSrcSet(mobileVariants.webp)}
            sizes={sizes}
          />
        </>
      )}
      <source type="image/avif" srcSet={toSrcSet(variants.avif)} sizes={sizes} />
      <source type="image/webp" srcSet={toSrcSet(variants.webp)} sizes={sizes} />
      <img
        src={src}
        srcSet={toSrcSet(variants.webp)}
        sizes={sizes}
        alt={alt}
        width={width || variants.width}
        height={height || variants.height}
        loading={loading}
        fetchPriority={fetchPriority}
        {...rest}
      />
    </picture>
  );
}
