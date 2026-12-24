// @vitest-environment node
import { expect, it } from "vitest";

import { findLogo, imageType } from "./logo";

it("accepts pictures by their bytes, and never SVG or HTML", () => {
  expect(imageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0]))).toBe("image/png");
  expect(imageType(Buffer.concat([Buffer.from([0, 0, 1, 0]), Buffer.alloc(30)]))).toBe("image/x-icon");
  expect(imageType(Buffer.from("<svg onload=alert(1)>"))).toBeNull();
  expect(imageType(Buffer.from("<!doctype html>"))).toBeNull();
  expect(imageType(Buffer.alloc(0))).toBeNull();
});

it.each(["", "localhost", "127.0.0.1", "192.168.1.1", "mail.example.com", "example.com/path", "a@b.com"])(
  "won't look up %j",
  async (domain) => expect(await findLogo(domain)).toBeNull(),
);
