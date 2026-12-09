/**
 * What went wrong, said once, in red, where the person is looking.
 *
 * Forms here used to render their failures in the brand colour, which on a page whose
 * headings, buttons and offers are all that same purple reads as one more piece of
 * marketing rather than the reason nothing happened. Red, boxed, and announced to a
 * screen reader instead.
 *
 * `role="alert"` matters more than it looks: somebody who has just pressed a button
 * is usually looking at the button, not at the space above it.
 */
export function FormError({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p
      role="alert"
      className="mt-4 rounded-lg border border-game-red/40 bg-game-red/10 px-3.5 py-3 text-sm font-semibold text-game-red"
    >
      {children}
    </p>
  );
}
