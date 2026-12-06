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

/** Until the first image reports its own shape, reserve a landscape strip. */
const FALLBACK_RATIO = 16 / 9;

/**
 * The promotion carousel.
 *
 * One banner per view, full width, advancing on its own and swipeable.
 *
 * The frame takes its shape from the first banner that loads rather than from a ratio
 * written in here. Operators upload whatever their designer cut — these have been
 * landscape and portrait at different times — and a fixed frame crops the difference
 * off, which costs the banner exactly the words it was made to say. Measuring instead
 * means a 9:16 creative and a 16:9 one each render whole.
 */
export function BannerCarousel({ banners }: { banners: Banner[] }) {
  const [index, setIndex] = useState(0);
  const [ratio, setRatio] = useState(FALLBACK_RATIO);
  const rail = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  /** Set while we are scrolling the rail ourselves, so onScroll does not fight back. */
  const steering = useRef(false);

  // Advance on a timer, unless there is nothing to advance to or a finger is down.
  useEffect(() => {
    if (banners.length < 2) return;
    const timer = setInterval(() => {
      if (!held.current) setIndex((current) => (current + 1) % banners.length);
    }, ADVANCE_MS);
    return () => clearInterval(timer);
  }, [banners.length]);

  // Follow the index. A smooth scroll fires a run of scroll events, and letting those
  // set the index again turns one advance into a tug of war, so the handler is muted
  // for the length of the animation.
  useEffect(() => {
    const node = rail.current;
    const slide = node?.children[index] as HTMLElement | undefined;
    if (!node || !slide) return;

    steering.current = true;
    node.scrollTo({ left: slide.offsetLeft, behavior: 'smooth' });
    const settled = setTimeout(() => {
      steering.current = false;
    }, 600);
    return () => clearTimeout(settled);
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
        onPointerCancel={() => {
          held.current = false;
        }}
        onScroll={(event) => {
          if (steering.current) return;
          // Whichever slide sits nearest the left edge is the one on show.
          const node = event.currentTarget;
          const at = Math.round(node.scrollLeft / Math.max(1, node.clientWidth));
          if (at !== index && at >= 0 && at < banners.length) setIndex(at);
        }}
        className="rail snap-x snap-mandatory gap-0 rounded-xl"
        style={{ scrollbarWidth: 'none' }}
      >
        {banners.map((banner, at) => (
          <Slide
            key={banner.id}
            banner={banner}
            ratio={ratio}
            // Only the first banner sets the frame; the rest fill it. Mixed shapes in
            // one carousel cannot all be whole, and the first is the one on screen
            // before anybody swipes.
            onRatio={at === 0 ? setRatio : undefined}
          />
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

function Slide({
  banner,
  ratio,
  onRatio,
}: {
  banner: Banner;
  ratio: number;
  onRatio?: (ratio: number) => void;
}) {
  const image = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={assetUrl(banner.imageUrl)}
      alt={banner.title}
      className="h-full w-full object-cover"
      // Eager, not lazy: this is the first thing under the fold line on a phone, and a
      // lazy banner is the one image on the lobby guaranteed to be wanted immediately.
      onLoad={(event) => {
        const { naturalWidth, naturalHeight } = event.currentTarget;
        if (onRatio && naturalWidth > 0 && naturalHeight > 0) {
          onRatio(naturalWidth / naturalHeight);
        }
      }}
    />
  );

  return (
    <div className="w-full shrink-0 snap-start">
      <div
        className="overflow-hidden rounded-xl bg-surface-raised"
        style={{ aspectRatio: String(ratio) }}
      >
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
