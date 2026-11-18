'use client';

import { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { isMuted, play, setMuted } from '@/lib/feedback';

export function SoundToggle() {
  const [off, setOff] = useState(false);

  useEffect(() => setOff(isMuted()), []);

  return (
    <button
      type="button"
      onClick={() => {
        const next = !off;
        setOff(next);
        setMuted(next);
        if (!next) play('tap');
      }}
      aria-label={off ? 'Turn sound on' : 'Turn sound off'}
      aria-pressed={!off}
      className="grid h-9 w-9 place-items-center rounded-full border border-line bg-surface-raised text-ink-muted transition-colors active:scale-95"
    >
      {off ? <VolumeX className="h-[18px] w-[18px]" /> : <Volume2 className="h-[18px] w-[18px]" />}
    </button>
  );
}
