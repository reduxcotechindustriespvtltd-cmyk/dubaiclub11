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
 *
 * Artwork is 9:16 portrait, so a slide is a tall card rather than a letterbox strip. It
 * is deliberately narrower than the rail: the next card showing at the edge is what
 * tells a thumb there is more to swipe to, and a full-width 9:16 slide would be taller
 * than the phone it is read on.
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

  // Follow the index, and let a swipe move it the other way. Measured off the slide
  // itself rather than the rail's width, because a slide is narrower than the rail.
  useEffect(() => {
    const node = rail.current;
    const slide = node?.children[index] as HTMLElement | undefined;
    if (!node || !slide) return;
    node.scrollTo({ left: slide.offsetLeft, behavior: 'smooth' });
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
          // Whichever slide starts nearest the left edge is the one on show.
          const node = event.currentTarget;
          const slides = Array.from(node.children) as HTMLElement[];
          let at = 0;
          let best = Infinity;
          slides.forEach((slide, position) => {
            const distance = Math.abs(slide.offsetLeft - node.scrollLeft);
            if (distance < best) {
              best = distance;
              at = position;
            }
          });
          if (at !== index) setIndex(at);
        }}
        className="rail snap-x snap-mandatory gap-3"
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
    // The operator's artwork, cropped to the 9:16 frame the creatives are cut for.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={assetUrl(banner.imageUrl)}
      alt={banner.title}
      className="h-full w-full object-cover"
      loading="lazy"
    />
  );

  return (
    // snap-start, not snap-center: a card narrower than the rail should come to rest
    // against the left edge, with the next one peeking in on the right.
    <div className="w-[58%] max-w-[260px] shrink-0 snap-start">
      <div className="aspect-[9/16] overflow-hidden rounded-xl bg-surface-raised">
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
