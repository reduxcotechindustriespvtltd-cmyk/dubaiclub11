'use client';

import { SlotScreen } from '@/components/slot-screen';

/**
 * The temple's nine symbols, in the order the API lists them.
 *
 * The four card ranks are letters for the same reason Desert Gold's are: the regional
 * indicator emoji a phone would otherwise draw read as something else entirely.
 */
const FACES = ['🗿', '🐅', '🐍', '🎭', '🪙', 'A', 'K', 'Q', 'J'];

export default function TempleRichesPage() {
  return (
    <SlotScreen
      game="temple-riches"
      title="Temple Riches"
      subtitle="Five reels and twenty lines. A spin covers nearly the whole board at once."
      faces={FACES}
    />
  );
}
