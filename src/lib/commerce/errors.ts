export type ErrorCode =
  | "BAD_CITY"
  | "RESTAURANT_NOT_FOUND"
  | "DISH_NOT_FOUND"
  | "RESTAURANT_CLOSED"
  | "DIET_VIOLATION"
  | "ALLERGEN_VIOLATION"
  | "OVER_STATED_BUDGET"
  | "DIFFERENT_RESTAURANT"
  | "BAD_QUANTITY"
  | "CART_EMPTY"
  | "CONFIRMATION_REQUIRED"
  | "CONFIRMATION_INVALID"
  | "CONFIRMATION_EXPIRED"
  | "CONFIRMATION_USED"
  | "CART_CHANGED"
  | "RECONFIRMATION_REQUIRED"
  | "USER_CONFIRMATION_MISSING"
  | "ORDER_NOT_FOUND"
  | "CANNOT_CANCEL"
  | "GROUP_NOT_FOUND"
  | "GROUP_CLOSED"
  | "GROUP_FULL"
  | "NOT_GROUP_HOST"
  | "BAD_MEMBER";

/** A refusal the agent should read and act on (not a crash). */
export class CommerceError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
    public details?: Record<string, unknown>,
  ) {
    super(message);
  }
  toJSON() {
    return { ok: false as const, error: { code: this.code, message: this.message, ...(this.details ? { details: this.details } : {}) } };
  }
}
