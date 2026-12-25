import React, { useEffect, useState } from 'react';
import { FALLBACK_CARTOON_POSTER, FALLBACK_FILM_POSTER } from '../data/seedFilms';

interface FilmPosterProps {
  src?: string;
  alt: string;
  isCartoon?: boolean;
  className?: string;
  aspectClass?: string;
}

export const FilmPoster: React.FC<FilmPosterProps> = ({
  src,
  alt,
  isCartoon = false,
  className = '',
  aspectClass = 'aspect-[16/10]',
}) => {
  const fallbackSrc = isCartoon ? FALLBACK_CARTOON_POSTER : FALLBACK_FILM_POSTER;
  const [imgSrc, setImgSrc] = useState<string>(src && src.trim() ? src : fallbackSrc);

  useEffect(() => {
    setImgSrc(src && src.trim() ? src : fallbackSrc);
  }, [src, fallbackSrc]);

  return (
    <div
      className={`relative overflow-hidden bg-[#120d0a] ${aspectClass} ${className}`}
    >
      <img
        src={imgSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => {
          if (imgSrc !== fallbackSrc) {
            setImgSrc(fallbackSrc);
          }
        }}
        className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090706]/85 via-[#090706]/15 to-transparent" />
    </div>
  );
};
