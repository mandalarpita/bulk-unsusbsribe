import { expect, it } from "vitest";

import { categoryOf, protectedReason, spamReason } from "./rules";
import { parseUnsubscribe } from "./unsubscribe";

const from = (name: string, address: string) => ({ name, address });

it.each([
  ["Chase", "no-reply@alertsp.chase.com", /bank/],
  ["Bank of America", "news@bankofamerica.com", /bank/],
  ["HDFC Bank", "info@hdfcbank.net", /bank/],
  ["PayPal", "service@paypal.co.uk", /bank/],
  ["City Hospital", "hello@city.org", /health/],
  ["Your chart", "news@mychart.com", /health/],
  ["Updates", "info@service.gov.uk", /government/],
  ["Income Tax", "x@incometax.gov.in", /government/],
  ["IRS", "updates@irs.gov", /government/],
  ["Google", "no-reply@accounts.google.com", /security/],
  ["GitHub", "security@github.com", /security/],
  ["Shop", "auto-confirm@shop.com", /receipts/],
  ["Shop", "order-update@shop.com", /receipts/],
  ["Shop", "hi@receipts.shop.com", /receipts/],
])("never suggests %s <%s>", (name, address, reason) => {
  expect(protectedReason(from(name, address))).toMatch(reason);
});

it.each([
  ["Northwind Shop", "deals@northwind.com"],
  ["LinkedIn Job Alerts", "jobalerts-noreply@linkedin.com"],
  ["Jobs", "job-alerts@jobs.com"],
  ["The Daily", "news@thedaily.com"],
  ["Constructor", "hi@constructor.io"],
])("doesn't protect %s", (name, address) => {
  expect(protectedReason(from(name, address))).toBeNull();
});

it.each([
  ["PayPal", "x@pay-help.top"],
  ["Amazon Support", "x@offers-now.com"],
  ["support@yourbank.com", "x@offers.com"],
  ["Pаypal news", "x@offers.com"], // the first "а" is Cyrillic
  ["Deals", "x@xn--pypal-4ve.com"],
  ["Deals", "x@a81923745.com"],
])("warns about %s <%s>", (name, address) => {
  expect(spamReason(from(name, address))).not.toBeNull();
});

it.each([
  ["Amazon", "store-news@amazon.in"],
  ["Google", "x@youtube.com"],
  ["Apple Orchard Farm", "hi@orchard.com"],
  ["Café Élan", "hi@cafe.fr"],
  ["Constructor", "hi@constructor.io"],
  ["7-Eleven", "x@7-eleven.com"],
])("doesn't warn about %s <%s>", (name, address) => {
  expect(spamReason(from(name, address))).toBeNull();
});

it("sorts senders into categories", () => {
  expect(categoryOf(from("Chase", "x@chase.com"), null)).toBe("finance");
  expect(categoryOf(from("LinkedIn", "x@linkedin.com"), null)).toBe("social");
  expect(categoryOf(from("Figma", "x@figma.com"), null)).toBe("work");
  expect(categoryOf(from("Morning Brief", "x@mb.com"), null)).toBe("news");
  expect(categoryOf(from("Fern Shop", "x@fern.com"), null)).toBe("shopping");
  expect(categoryOf(from("EaseMyTrip", "x@mail.easemytrip.com"), null)).toBe("travel");
  expect(categoryOf(from("Fern Airlines", "x@fern.com"), null)).toBe("travel");
  expect(categoryOf(from("AT&T", "x@emailff.att-mail.com"), null)).toBe("bills");
  expect(categoryOf(from("T-Mobile", "x@t-mobile.com"), null)).toBe("bills");
  expect(categoryOf(from("Fern Enterprise United", "x@fern.com"), null)).toBe("other");
  expect(categoryOf(from("Fern", "x@fern.com"), "CATEGORY_PROMOTIONS")).toBe("other");
});

it("reads how to unsubscribe, and only trusts one click over https", () => {
  const post = "List-Unsubscribe=One-Click";
  expect(parseUnsubscribe("<mailto:a@b.com>, <https://b.com/u>", post)).toEqual({ kind: "one-click", url: "https://b.com/u" });
  expect(parseUnsubscribe("<https://b.com/u>", null).kind).toBe("web");
  expect(parseUnsubscribe("<https://b.com/u>", "something else").kind).toBe("web");
  expect(parseUnsubscribe("<http://b.com/u>", post).kind).toBe("web");
  expect(parseUnsubscribe("<mailto:a@b.com?subject=x>", post).kind).toBe("email");
  expect(parseUnsubscribe("<javascript:alert(1)>", post).kind).toBe("none");
  expect(parseUnsubscribe("click here", post).kind).toBe("none");
});
