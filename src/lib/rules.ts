/**
 * Plain word lists, so everything is decided on this computer. When unsure,
 * the safety rules lean towards keeping.
 */
import { getDomainWithoutSuffix, getPublicSuffix } from "tldts";

export type Category = "shopping" | "news" | "social" | "work" | "finance" | "travel" | "bills" | "other";

export const CATEGORY_LABELS: Record<Category, string> = {
  shopping: "Shopping",
  news: "News",
  social: "Social",
  work: "Work",
  finance: "Finance",
  travel: "Travel",
  bills: "Bills",
  other: "Other",
};

const words = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const list = (text: string) => new Set(text.trim().split(/\s+/));

const FINANCE_PARTS = ["bank", "creditunion", "insur", "paypal", "mastercard", "americanexpress", "capitalone", "wellsfargo", "mortgage", "mutualfund"];
const FINANCE_WORDS = list(`
  bank banking visa amex chase citi citibank hsbc barclays santander lloyds natwest monzo revolut
  starling n26 wise venmo zelle cashapp stripe klarna affirm hdfc hdfcbank icici icicibank sbi axis
  axisbank kotak zerodha groww upstox paytm phonepe razorpay cred fidelity vanguard schwab etrade
  robinhood coinbase binance kraken intuit turbotax hrblock quickbooks experian equifax transunion
  creditkarma insurance loan loans mortgage pension tax taxes geico progressive allstate lic`);

const HEALTH_PARTS = ["health", "hospital", "clinic", "pharma", "medic", "dental", "dentist", "therap"];
const HEALTH_WORDS = list(`
  nhs kaiser cvs walgreens mychart practo apollo doctor doctors dr zocdoc labcorp questdiagnostics
  cigna aetna humana optum teladoc 1mg netmeds pharmeasy surgery vaccine`);

const GOVERNMENT_SUFFIX = /(^|\.)(gov|mil|gob|gouv|govt|gub|nic\.in|gc\.ca|europa\.eu|admin\.ch|bund\.de)(\.[a-z]{2})?$/;
const GOVERNMENT_WORDS = list("government gov ministry municipality passport uidai irs hmrc uscis dmv council embassy");

const SECURITY_WORDS = list("security secure alert alerts verify verification login signin password account accounts fraud otp 2fa");
const NOT_SECURITY = list("job jobs price prices deal deals news sale sales travel flight event events");

const RECEIPT_WORDS = list(`
  receipt receipts invoice invoices billing bill bills order orders payment payments statement
  statements shipping shipment shipments delivery deliveries tracking booking bookings reservation
  reservations ticket tickets confirm confirmation confirmations purchase refund refunds
  returns itinerary payroll`);

export interface SenderFacts {
  name: string;
  address: string;
}

/** A reason to leave this address out of suggestions, or null. */
export function protectedReason({ name, address }: SenderFacts): string | null {
  const at = address.lastIndexOf("@");
  const host = address.slice(at + 1);
  const domain = getDomainWithoutSuffix(host) ?? host;
  const about = [...words(name), ...words(host)];
  const squashed = [domain, words(name).join("")];
  const has = (set: Set<string>) => about.some((word) => set.has(word));
  const contains = (parts: string[]) => parts.some((part) => squashed.some((s) => s.includes(part)));

  if (GOVERNMENT_SUFFIX.test(host) || GOVERNMENT_SUFFIX.test(getPublicSuffix(host) ?? "") || has(GOVERNMENT_WORDS)) {
    return "Looks like a government service";
  }
  if (has(FINANCE_WORDS) || contains(FINANCE_PARTS)) return "Looks like a bank or money service";
  if (has(HEALTH_WORDS) || contains(HEALTH_PARTS)) return "Looks health related";

  // Only the part before the @ and any subdomain: a shop called "Order Up" is fine.
  const mailbox = [...words(address.slice(0, at)), ...words(host.slice(0, host.indexOf(domain)))];
  if (mailbox.some((word) => RECEIPT_WORDS.has(word))) return "Sends receipts, orders or bookings";
  if (mailbox.some((word) => SECURITY_WORDS.has(word)) && !mailbox.some((word) => NOT_SECURITY.has(word))) {
    return "Sends security or account alerts";
  }
  return null;
}

const SOCIAL = list("facebook facebookmail instagram linkedin twitter x tiktok pinterest reddit redditmail snapchat discord quora nextdoor meetup tumblr threads mastodon bluesky youtube whatsapp telegram strava");
const WORK = list("github gitlab slack notion figma atlassian jira trello asana linear vercel netlify dropbox zoom microsoft google adobe canva miro airtable monday clickup zapier hubspot salesforce mailchimp calendly loom docusign intercom sentry datadog aws heroku digitalocean cloudflare openai anthropic grammarly evernote todoist framer webflow postman docker npm supabase apify railway render replit cursor jetbrains stackoverflow handshake joinhandshake sonara indeed glassdoor ziprecruiter wellfound upwork fiverr greenhouse lever coursera udemy");
const SHOPPING = list("amazon ebay etsy walmart target flipkart myntra ajio nykaa meesho ikea zara hm uniqlo nike adidas sephora ulta wayfair aliexpress temu shein asos zalando bestbuy costco shop store stores boutique outlet fashion jewelry jewellery beauty deals coupon coupons");
/** Brands are matched by web address only, because "United" and "Enterprise" are also everyday words. */
const TRAVEL = list("easemytrip makemytrip goibibo cleartrip yatra ixigo irctc redbus oyo airbnb booking expedia hotels agoda trivago kayak skyscanner priceline orbitz travelocity vrbo hopper tripadvisor hostelworld marriott hilton hyatt ihg accor uber lyft olacabs rapido grab delta united aa southwest jetblue spirit flyfrontier alaskaair britishairways lufthansa airfrance klm emirates qatarairways etihad ryanair easyjet indigo goindigo airindia vistara amtrak greyhound flixbus eurostar hertz avis enterprise turo");
const TRAVEL_WORDS = list("airline airlines airways hotel hotels resort resorts travel travels trips flights holidays vacations cruise cruises");
/** Phone, internet, power, water and rent. */
const BILLS = list("att verizon tmobile t-mobile xfinity comcast spectrum sprint cricketwireless mintmobile googlefi visible vodafone airtel jio bsnl o2 ee virginmedia centurylink coned pge sce nationalgrid dukeenergy dominionenergy octopusenergy britishgas edf eon rentcafe appfolio buildium");
const BILLS_WORDS = list("utility utilities electricity broadband telecom wireless");
const NEWS = list("substack beehiiv medium nytimes washingtonpost wsj bloomberg guardian theguardian bbc cnn reuters economist forbes axios morningbrew techcrunch wired theverge atlantic newyorker news newsletter newsletters daily weekly digest times journal gazette tribune herald brief briefing magazine paper");

export function categoryOf({ name, address }: SenderFacts, tab: string | null): Category {
  const host = address.slice(address.lastIndexOf("@") + 1);
  const domain = getDomainWithoutSuffix(host) ?? host;
  const about = [domain, ...words(domain), ...words(name)];
  const has = (set: Set<string>) => about.some((word) => set.has(word));

  if (protectedReason({ name, address })?.includes("money")) return "finance";
  if (SOCIAL.has(domain)) return "social";
  if (WORK.has(domain)) return "work";
  const brand = (set: Set<string>) => [domain, ...words(domain)].some((word) => set.has(word));
  if (brand(TRAVEL)) return "travel";
  if (brand(BILLS)) return "bills";
  if (has(NEWS)) return "news";
  if (has(TRAVEL_WORDS)) return "travel";
  if (has(BILLS_WORDS)) return "bills";
  if (has(SHOPPING)) return "shopping";
  if (tab === "CATEGORY_SOCIAL") return "social";
  return "other";
}

/** Brands that scammers often copy, with the domains they really use. */
const COPIED_BRANDS = new Map(Object.entries({
  paypal: ["paypal"],
  amazon: ["amazon", "amazonses", "amazonaws"],
  apple: ["apple", "icloud", "itunes"],
  google: ["google", "youtube", "gmail"],
  microsoft: ["microsoft", "office", "outlook", "live", "windows", "xbox"],
  netflix: ["netflix"],
  facebook: ["facebook", "facebookmail", "meta"],
  instagram: ["instagram", "facebookmail", "meta"],
  dhl: ["dhl"],
  fedex: ["fedex"],
  usps: ["usps"],
}));

/** Why a sender looks like spam, or null. Only clear signs count. */
export function spamReason({ name, address }: SenderFacts): string | null {
  const host = address.slice(address.lastIndexOf("@") + 1);
  const domain = getDomainWithoutSuffix(host) ?? host;

  const claimed = name.match(/[\w.+-]+@([\w-]+(?:\.[\w-]+)+)/)?.[1];
  if (claimed && getDomainWithoutSuffix(claimed.toLowerCase()) !== domain) {
    return "Its name shows a different email address";
  }
  const [first, second] = words(name);
  const brand = COPIED_BRANDS.get(first);
  const official = !second || list("support security billing account accounts team service rewards").has(second);
  if (brand && official && !brand.includes(domain)) {
    return "It uses a well-known name, but a different address";
  }
  if (/\p{sc=Latin}/u.test(name) && /[\p{sc=Cyrillic}\p{sc=Greek}]/u.test(name)) {
    return "Its name mixes look-alike letters";
  }
  if (host.split(".").some((part) => part.startsWith("xn--"))) {
    return "Its address uses look-alike letters";
  }
  if ((domain.match(/\d/g)?.length ?? 0) >= 5) return "Its address looks random";
  return null;
}
