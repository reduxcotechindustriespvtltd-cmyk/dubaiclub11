'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { assetUrl } from '@/lib/config';

export interface Banner {
  id: string;
  title: string;
  imageUrl: string;
  linkUrl: string | null;
}

const ADVANCE_MS = 5_000;

/**
 * The promotion carousel.
 *
 * Slides come from the banners an operator uploads, in the order they set. It advances
 * on its own, stops while a finger is on it, and can be swiped. With one banner it is
 * just a picture: no dots, no timer running for nothing.
 */
export function BannerCarousel({ banners }: { banners: Banner[] }) {
  const [index, setIndex] = useState(0);
  const rail = useRef<HTMLDivElement>(null);
  const held = useRef(false);

  // Advance on a timer, unless there is nothing to advance to or a finger is down.
  useEffect(() => {
    if (banners.length < 2) return;
    const timer = setInterval(() => {
      if (!held.current) setIndex((current) => (current + 1) % banners.length);
    }, ADVANCE_MS);
    return () => clearInterval(timer);
  }, [banners.length]);

  // Follow the index, and let a swipe move it the other way.
  useEffect(() => {
    const node = rail.current;
    if (!node) return;
    node.scrollTo({ left: node.clientWidth * index, behavior: 'smooth' });
  }, [index]);

  if (banners.length === 0) return null;

  return (
    <div className="px-4">
      <div
        ref={rail}
        onPointerDown={() => {
          held.current = true;
        }}
        onPointerUp={() => {
          held.current = false;
        }}
        onScroll={(event) => {
          const node = event.currentTarget;
          const at = Math.round(node.scrollLeft / node.clientWidth);
          if (at !== index) setIndex(at);
        }}
        className="rail snap-x snap-mandatory rounded-xl"
        style={{ scrollbarWidth: 'none' }}
      >
        {banners.map((banner) => (
          <Slide key={banner.id} banner={banner} />
        ))}
      </div>

      {banners.length > 1 ? (
        <div className="mt-2.5 flex justify-center gap-1.5">
          {banners.map((banner, at) => (
            <button
              key={banner.id}
              type="button"
              aria-label={`Show ${banner.title}`}
              onClick={() => setIndex(at)}
              className={`h-1.5 rounded-full transition-all ${
                at === index ? 'w-5 bg-brand' : 'w-1.5 bg-line'
              }`}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Slide({ banner }: { banner: Banner }) {
  const image = (
    // The operator's artwork, at whatever aspect they uploaded, cropped to the rail.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={assetUrl(banner.imageUrl)}
      alt={banner.title}
      className="h-full w-full object-cover"
      loading="lazy"
    />
  );

  return (
    <div className="w-full shrink-0 snap-center">
      <div className="h-40 overflow-hidden rounded-xl bg-surface-raised">
        {banner.linkUrl ? (
          <Link href={banner.linkUrl} aria-label={banner.title} className="block h-full">
            {image}
          </Link>
        ) : (
          image
        )}
      </div>
    </div>
  );
}
