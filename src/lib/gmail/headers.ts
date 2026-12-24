/** Decodes names like "=?UTF-8?B?w4lsYW4=?=". */
export function decodeWords(value: string): string {
  return value
    .replace(/(\?=)\s+(=\?)/g, "$1$2")
    .replace(/=\?([\w-]+)(?:\*\w+)?\?([bq])\?([^?]*)\?=/gi, (raw, charset, kind, text) => {
      try {
        const binary =
          kind.toLowerCase() === "b"
            ? atob(text)
            : text
                .replace(/_/g, " ")
                .replace(/=([\da-f]{2})/gi, (_: string, hex: string) =>
                  String.fromCharCode(parseInt(hex, 16)),
                );
        const bytes = Uint8Array.from(binary, (char: string) => char.charCodeAt(0));
        return new TextDecoder(charset).decode(bytes);
      } catch {
        return raw;
      }
    });
}

const EMAIL = /[^\s<>"(),:;@]+@[^\s<>"(),:;@]+\.[^\s<>"(),:;@]+/g;

export function parseFrom(value: string): { name: string; address: string } | null {
  // The real address comes last; a display name can contain another one.
  const address = (value.match(/<([^<>]+@[^<>]+)>\s*$/)?.[1] ?? value.match(EMAIL)?.at(-1))
    ?.trim()
    .toLowerCase();
  if (!address) return null;

  const beforeAddress = value.includes("<") ? value.slice(0, value.lastIndexOf("<")) : "";
  const name = decodeWords(beforeAddress.trim().replace(/^"(.*)"$/, "$1").replace(/\\(.)/g, "$1"))
    .replace(/[\p{Cc}\p{Cf}]/gu, "") // hidden characters can disguise a name
    .trim();
  return { name, address };
}

export function parseAddresses(value: string): string[] {
  return (value.match(EMAIL) ?? []).map((address) => address.toLowerCase());
}
