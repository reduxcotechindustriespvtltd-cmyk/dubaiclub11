import { GameScreenSkeleton } from '@/components/skeleton';

/**
 * Shown the moment a game tile is tapped, for every game route. The artwork header,
 * board and controls appear as blocks in the right places, so the screen fills in rather
 * than jumping about once the round and the limits arrive.
 */
export default function GameLoading() {
  return <GameScreenSkeleton />;
}
