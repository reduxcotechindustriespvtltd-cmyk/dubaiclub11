/**
 * What a game supplier has to be able to do for us to list its games.
 *
 * Suppliers differ in their signing scheme, their parameter names and their launch
 * flow, so each one is an adapter. What they all share is the shape below: prove a
 * request came from them, tell us which player and which movement it concerns, and
 * accept a launch URL built from credentials we hold.
 *
 * Everything moved through here is Rupees. There is no money in this interface, no
 * deposit, no withdrawal, and nothing that converts a coin into anything else.
 */

export type WalletOperation = 'balance' | 'bet' | 'win' | 'rollback';

export interface WalletRequest {
  operation: WalletOperation;
  /** The session token we issued at launch; identifies the player. */
  token: string;
  /** The supplier's own id for this movement, unique within the supplier. */
  reference: string;
  /** Whole Rupees. Always positive; the operation decides the direction. */
  amount: bigint;
  /** The supplier's round or game reference, kept for support and audit. */
  roundRef?: string;
  /** For a rollback: the reference of the movement being undone. */
  undoes?: string;
}

export interface WalletReply {
  balance: bigint;
  /** Our id for the movement, which the supplier may quote back. */
  reference: string;
}

export interface LaunchRequest {
  token: string;
  gameCode: string;
  /** Where the supplier should send the player when they close the game. */
  returnUrl: string;
  language: string;
}

export interface GameProvider {
  /** The vendor code this adapter serves, matching the catalogue. */
  readonly code: string;

  /** False when the credentials are absent, which is the normal state until signed. */
  readonly configured: boolean;

  /**
   * Does this call carry the supplier's signature? Kept separate from reading the body
   * so a signed call with a bad field is reported as malformed rather than as a forged
   * one — a supplier debugging their integration needs those told apart.
   */
  verifySignature(headers: Record<string, string | undefined>, body: unknown): boolean;

  /** Reads a verified call into our shape. Returns null if the body makes no sense. */
  parseWalletRequest(body: unknown): WalletRequest | null;

  /** Renders a reply in whatever shape this supplier expects. */
  renderWalletReply(request: WalletRequest, reply: WalletReply): unknown;

  /** Renders a refusal in whatever shape this supplier expects. */
  renderWalletError(request: WalletRequest | null, code: WalletErrorCode): unknown;

  /** The URL to open in the game frame. */
  launchUrl(request: LaunchRequest): Promise<string>;
}

export type WalletErrorCode =
  | 'BAD_SIGNATURE'
  | 'UNKNOWN_SESSION'
  | 'SESSION_EXPIRED'
  | 'INSUFFICIENT_FUNDS'
  | 'UNKNOWN_REFERENCE'
  | 'MALFORMED';
