export function parseClientId(value: string | undefined): string | null {
  const id = value?.trim() ?? "";
  return /^[\w-]+\.apps\.googleusercontent\.com$/.test(id) ? id : null;
}

export function parseClientSecret(value: string | undefined): string | null {
  const secret = value?.trim() ?? "";
  return /^[\w-]{10,200}$/.test(secret) ? secret : null;
}

/** What is still to be set up before the app can connect to Google. */
export type Missing = "everything" | "secret";
