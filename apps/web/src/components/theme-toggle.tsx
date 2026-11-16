'use client';

import { useEffect, useState } from 'react';

export function ThemeToggle() {
  const [light, setLight] = useState(false);

  useEffect(() => {
    setLight(document.documentElement.classList.contains('light'));
  }, []);

  function toggle() {
    const next = !light;
    setLight(next);
    document.documentElement.classList.toggle('light', next);
    try {
      localStorage.setItem('gz-theme', next ? 'light' : 'dark');
    } catch {
      // Private browsing with storage disabled: the theme just will not persist.
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={light ? 'Switch to dark theme' : 'Switch to light theme'}
      className="rounded-full bg-surface-raised px-2.5 py-1.5 text-sm"
    >
      {light ? '🌙' : '☀️'}
    </button>
  );
}
