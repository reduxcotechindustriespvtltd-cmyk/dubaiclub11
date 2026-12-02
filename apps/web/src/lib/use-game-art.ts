'use client';

import { useEffect, useState } from 'react';
import { api } from './api';
import { assetUrl } from './config';

interface CatalogueArt {
  games: Array<{ slug: string; imgUrl: string | null; imgUrl2: string | null }>;
}

/**
 * Artwork an operator uploaded for a game, if there is any.
 *
 * The lobby tile already prefers an uploaded image over the drawn cover; this lets a
 * game's own screen do the same, so a banner uploaded in the admin panel appears in both
 * places. The catalogue is fetched once per page load and shared by every caller: a game
 * screen should not cost an extra request just to decide what its header looks like, and
 * a failed fetch simply leaves the drawn cover in place.
 */
let pending: Promise<Map<string, string | null>> | null = null;

function catalogueArt(): Promise<Map<string, string | null>> {
  pending ??= api<CatalogueArt>('/content/catalogue')
    .then(
      (data) =>
        new Map(
          data.games.map((game) => [game.slug, game.imgUrl2 ?? game.imgUrl] as const),
        ),
    )
    .catch(() => new Map<string, string | null>());
  return pending;
}

export function useGameArt(slug: string): string | undefined {
  const [url, setUrl] = useState<string | undefined>(undefined);

  useEffect(() => {
    let live = true;
    void catalogueArt().then((art) => {
      if (live) setUrl(assetUrl(art.get(slug)));
    });
    return () => {
      live = false;
    };
  }, [slug]);

  return url;
}
