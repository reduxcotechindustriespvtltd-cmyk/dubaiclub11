'use client';

import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

/**
 * A labelled input. The label carries an icon and sits above the field, and a password
 * field gets the usual reveal toggle.
 */
export function Field({
  label,
  value,
  onChange,
  type = 'text',
  autoComplete,
  placeholder,
  icon,
  inputMode,
  maxLength,
  problem,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  autoComplete?: string;
  placeholder?: string;
  icon?: React.ReactNode;
  inputMode?: 'text' | 'numeric' | 'tel' | 'email';
  maxLength?: number;
  /** What is wrong with what has been typed, in words the person can act on. */
  problem?: string | null;
  /** Standing guidance, shown while there is nothing wrong. */
  hint?: string;
}) {
  const [revealed, setRevealed] = useState(false);
  const password = type === 'password';

  return (
    <label className="block">
      <span className="field-label">
        {icon ? <span className="text-brand">{icon}</span> : null}
        {label}
      </span>
      <span className="relative block">
        <input
          type={password && revealed ? 'text' : type}
          value={value}
          autoComplete={autoComplete}
          placeholder={placeholder}
          inputMode={inputMode}
          maxLength={maxLength}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={problem ? true : undefined}
          className={`field ${password ? 'pr-11' : ''} ${
            problem ? 'border-game-red focus:border-game-red' : ''
          }`}
        />
        {password ? (
          <button
            type="button"
            onClick={() => setRevealed((current) => !current)}
            aria-label={revealed ? 'Hide password' : 'Show password'}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted"
          >
            {revealed ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
          </button>
        ) : null}
      </span>
      {/* The rule is stated before it is broken, and the breakage is named when it
          happens. Telling somebody "invalid username" after they have typed one is
          the slowest way to explain a rule they were never shown. */}
      {problem ? (
        <span className="mt-1.5 block text-[13px] font-semibold text-game-red">{problem}</span>
      ) : hint ? (
        <span className="mt-1.5 block text-[12px] text-ink-muted">{hint}</span>
      ) : null}
    </label>
  );
}
