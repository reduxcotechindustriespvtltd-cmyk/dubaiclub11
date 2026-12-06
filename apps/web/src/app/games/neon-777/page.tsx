'use client';

import { SlotScreen } from '@/components/slot-screen';

/** The neon cabinet's seven symbols, in the order the API lists them. */
const FACES = ['7️⃣', '💎', '⭐', '🎰', '🔔', '🍒', '🍋'];

export default function Neon777Page() {
  return (
    <SlotScreen
      game="neon-777"
      title="Neon 777"
      subtitle="Five reels, four rows, ten lines. Most spins pay nothing; the ones that do are large."
      faces={FACES}
    />
  );
}
