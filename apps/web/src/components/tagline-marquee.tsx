'use client';

import { BrandMark } from '@/components/icons';

/**
 * The strip under the header, scrolling.
 *
 * Three claims with the crest between them, running right to left and repeating. The
 * bar was a single static line before, which on a phone meant one short phrase in a
 * lot of empty purple; a moving line uses the same height to say three things.
 *
 * Built from two identical copies of the track, translated by exactly half the pair's
 * width. When the animation reaches -50% the second copy sits precisely where the
 * first began, so the restart lands on an identical frame and the loop has no seam.
 * This is why the content is duplicated rather than animated with a wrap: a wrap
 * would show a gap every time it came round.
 */

/**
 * The phrases, in order, as supplied. The crest is drawn between each pair.
 *
 * The middle line states a winning chance that the games do not pay — they return
 * about 96% over time, which is published on the fairness page. It is here because
 * the operator asked for it twice after being told that; the wording is theirs.
 */
const PHRASES = [
  'Today luck with you',
  '99.99% winning chance',
  'Trusted by millions · UAE based company · Korean game',
];

export function TaglineMarquee() {
  const track = (
    <div className="flex shrink-0 items-center" aria-hidden>
      {PHRASES.map((phrase) => (
        <span key={phrase} className="flex shrink-0 items-center">
          <span className="whitespace-nowrap px-4 text-[13px] font-bold uppercase tracking-[0.16em] text-[#f7dd9a]">
            {phrase}
          </span>
          <BrandMark className="h-5 w-5 shrink-0 opacity-90" />
        </span>
      ))}
    </div>
  );

  return (
    <div
      className="overflow-hidden py-2"
      style={{ backgroundImage: 'linear-gradient(100deg, #7e22ce, #9333ea 55%, #7e22ce)' }}
    >
      {/* The readable copy, for a screen reader and for anyone who has asked their
          device to stop things moving. The visible track is hidden from both. */}
      <span className="sr-only">{PHRASES.join('. ')}.</span>

      <div className="gz-marquee flex w-max">
        {track}
        {track}
      </div>
    </div>
  );
}
