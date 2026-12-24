import { expect, it } from "vitest";

import { parseClientId } from "./client-id";

it("accepts a client ID and trims spaces", () => {
  expect(parseClientId(" 123-abc.apps.googleusercontent.com ")).toBe(
    "123-abc.apps.googleusercontent.com",
  );
});

it.each([undefined, "", "abc", "GOCSPX-secret", "x.apps.googleusercontent.com.evil.com"])(
  "rejects %s",
  (value) => expect(parseClientId(value)).toBeNull(),
);
