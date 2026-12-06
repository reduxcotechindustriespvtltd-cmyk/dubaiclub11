// lib/upi.ts
// Shared UPI helpers for /wallet/deposit and /wallet/upi.
// Env:  NEXT_PUBLIC_UPI_ID=yourid@bank   NEXT_PUBLIC_UPI_NAME="Name on that bank account"

/** Where the money goes. Payers always see the bank-registered name for this ID. */
export const UPI_ID = process.env.NEXT_PUBLIC_UPI_ID ?? '';
export const UPI_NAME = process.env.NEXT_PUBLIC_UPI_NAME ?? '';

export const MIN_DEPOSIT = 110;
/**
 * One crore, the operator's ceiling on a single deposit.
 *
 * UPI itself caps most person-to-person payments far below this — ₹1,00,000 on a
 * typical bank, more on some — so an amount over that limit will be refused by the
 * payer's own app rather than here. The screen says so next to the figure instead of
 * letting a payment fail with no explanation.
 */
export const MAX_DEPOSIT = 1_00_00_000;
/** The amount above which a payer's UPI app is likely to refuse the transfer. */
export const UPI_PER_PAYMENT_CAP = 1_00_000;

/** What a deposit pays back as bonus Rupees, as a percentage of the amount paid in. */
export const DEPOSIT_CASHBACK_PERCENT = 5;

/** The cashback on `amount`, in whole Rupees, rounded down so it is never overstated. */
export const depositCashback = (amount: number) =>
  Math.floor((amount * DEPOSIT_CASHBACK_PERCENT) / 100);
/** How long one QR stays valid before a fresh one is needed. */
export const QR_TTL_SECONDS = 10 * 60;

/** 100 -> "₹100.00". */
export const inrExact = (value: number) =>
  `₹${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** "100", "1,000", "abc" -> 100, 1000, 0. Whole rupees only. */
export const parseAmount = (raw: string | null | undefined) =>
  Number(String(raw ?? '').replace(/[^\d]/g, '')) || 0;

export const isValidAmount = (value: number) => value >= MIN_DEPOSIT && value <= MAX_DEPOSIT;

/** A short, unique, alphanumeric reference that goes into the UPI note (tn). */
export function newOrderId() {
  const time = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `DEP${time}${rand}`;
}

/**
 * The link the QR carries. Built by hand rather than with URLSearchParams: some UPI apps
 * reject "%40" in the payee address and "+" for spaces in the name.
 */
export function upiLink(amount: number, orderId: string) {
  return (
    `upi://pay?pa=${UPI_ID}` +
    `&pn=${encodeURIComponent(UPI_NAME)}` +
    `&am=${amount.toFixed(2)}` +
    `&cu=INR` +
    `&tn=${orderId}`
  );
}

export type UpiOrder = { amount: number; orderId: string; expiresAt: number };

export const makeOrder = (amount: number): UpiOrder => ({
  amount,
  orderId: newOrderId(),
  expiresAt: Date.now() + QR_TTL_SECONDS * 1000,
});
/** The smallest withdrawal the operator will process. */
export const MIN_WITHDRAW = 2000;

/** Shown in place of the form while a balance is too small to withdraw from. */
export const WITHDRAW_LOCKED_MESSAGE = 'Play more to unlock withdrawals.';

/**
 * A payee address: handle@psp. NPCI allows letters, digits and `.-_` in the handle and
 * letters in the suffix. Deliberately loose — only the bank can say whether an address
 * actually exists, and a regex that is stricter than the spec rejects real people.
 */
export const isValidUpiId = (value: string) =>
  /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/.test(value.trim());
