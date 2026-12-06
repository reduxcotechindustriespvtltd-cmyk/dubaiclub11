'use client';

import { SlotScreen } from '@/components/slot-screen';

/**
 * What each symbol looks like on the reels, in the order the API lists them.
 *
 * The three card ranks are letters rather than emoji on purpose: 🇰 and 🇶 are regional
 * indicators, which a phone draws as a dotted box when they are not part of a flag pair,
 * and 🅰️ comes out as a red tile that reads as a different symbol entirely.
 */
const FACES = ['7️⃣', '💎', '👑', '🪔', '🐪', 'A', 'K', 'Q'];

export default function DesertGoldPage() {
  return (
    <SlotScreen
      game="desert-gold"
      title="Desert Gold"
      subtitle="Five reels and ten lines. One stake covers every line on the machine."
      faces={FACES}
    />
  );
}
