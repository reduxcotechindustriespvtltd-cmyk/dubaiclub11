'use client';

import { SlotScreen } from '@/components/slot-screen';

/** The fruit machine's six symbols, in the order the API lists them. */
const FACES = ['7️⃣', '🔔', '🍉', '🍇', '🍊', '🍒'];

export default function FruitBlastPage() {
  return (
    <SlotScreen
      game="fruit-blast"
      title="Fruit Blast"
      subtitle="Three reels and five lines. Every win runs the whole line, so something pays often."
      faces={FACES}
    />
  );
}
