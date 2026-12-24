export const FAIL_REASONS = {
  unsafe: "Their link points somewhere unsafe, so we didn't open it.",
  timeout: "They took too long to answer.",
  refused: "Their server turned the request down.",
  "server-error": "Their server had a problem.",
  unreachable: "We couldn't reach their server.",
  app: "This app didn't answer. Check that it's still running.",
} as const;

export type FailReason = keyof typeof FAIL_REASONS;

export type OneClickResult =
  /** The sender's server accepted the request. Emails may still take days to stop. */
  | { status: "sent" }
  /** We were sent elsewhere and can't tell whether it worked. */
  | { status: "unclear" }
  | { status: "failed"; reason: FailReason };
