/*
 * Safari Car Wash business information - WEBSITE-SOURCED, UNVERIFIED
 * ---------------------------------------------------------------------------
 * Everything in this file was read from the public Safari Car Wash website on
 * 2026-11-26. None of it has been confirmed by Safari, so every value carries
 * `status: "unverified"` and must NOT be used as an approved fact for
 * AI-generated content until Safari confirms it.
 *
 * Rules applied:
 *   - Values are copied from the site, not inferred.
 *   - Anything the site does not state is `null` (shown as "Not provided").
 *   - Prices, wash packages and membership terms were deliberately not imported
 *     in Stage 1; they belong in the Services section once Safari confirms them.
 *
 * In a later stage this data moves to the database (Business Knowledge Profile).
 */

export const WEBSITE_URL = "https://www.thesafaricarwash.com/";
export const SOURCE_RETRIEVED_ON = "2026-11-26";
export const SOURCE_RETRIEVED_LABEL = "November 26, 2026";

export type VerificationStatus = "unverified" | "verified";

export interface SourcedValue<T> {
  /** `null` when the source does not state this information. */
  value: T | null;
  source: string;
  status: VerificationStatus;
  /** Context a reviewer needs, e.g. where on the page it appeared. */
  note?: string;
}

export type LocationId = "franklin" | "nashville" | "hendersonville";

export interface BusinessLocation {
  id: LocationId;
  name: string;
  address: SourcedValue<string>;
  phone: SourcedValue<string>;
  hours: SourcedValue<string>;
  services: SourcedValue<string[]>;
  facilityNotes: SourcedValue<string[]>;
  /** Inconsistencies or gaps found on the website that Safari should resolve. */
  openQuestions: string[];
}

const FRANKLIN_URL = "https://www.thesafaricarwash.com/locations/franklin";
const NASHVILLE_URL = "https://www.thesafaricarwash.com/locations/nashville";
const HENDERSONVILLE_URL =
  "https://www.thesafaricarwash.com/locations/hendersonville";

const unverified = <T,>(
  value: T | null,
  source: string,
  note?: string,
): SourcedValue<T> => ({ value, source, status: "unverified", note });

export const businessDetails = {
  name: unverified("Safari Car Wash", WEBSITE_URL),
  website: unverified(WEBSITE_URL, WEBSITE_URL),
  tagline: unverified(
    "Locally owned. Family operated. Quality driven.",
    WEBSITE_URL,
    "Shown on the website homepage.",
  ),
};

export const locations: BusinessLocation[] = [
  {
    id: "franklin",
    name: "Franklin",
    address: unverified("1004 Center Point Pl, Franklin, TN 37064", FRANKLIN_URL),
    phone: unverified("(615) 794-2410", FRANKLIN_URL),
    hours: unverified<string>(
      null,
      FRANKLIN_URL,
      'The hours panel did not load ("Loading hours..."). Detailing is listed as "By appointment only."',
    ),
    services: unverified(
      [
        "Express Tunnel Wash",
        "Free Vacuums",
        "Interior Super Clean",
        "Detailing by Appointment",
      ],
      FRANKLIN_URL,
    ),
    facilityNotes: unverified(
      ["Tunnel clearance: 7′ 2″ (stated in the page FAQ)", "Waiting area"],
      FRANKLIN_URL,
    ),
    openQuestions: [
      "Operating hours are not shown on the website.",
      "Franklin and Nashville list the same phone number.",
    ],
  },
  {
    id: "nashville",
    name: "Nashville",
    address: unverified("306 White Bridge Pike, Nashville, TN 37209", NASHVILLE_URL),
    phone: unverified(
      "(615) 794-2410",
      NASHVILLE_URL,
      "Listed under the page's Contact heading; it is the same number as Franklin.",
    ),
    hours: unverified<string>(
      null,
      NASHVILLE_URL,
      'The hours panel did not load ("Loading hours...").',
    ),
    services: unverified(["Express Wash", "Free Vacuums"], NASHVILLE_URL),
    facilityNotes: unverified(
      [
        "Free cleaning supplies alongside the vacuums",
        "Website directs detailing customers to the Franklin location",
      ],
      NASHVILLE_URL,
    ),
    openQuestions: [
      "Does Nashville have its own phone number?",
      "Operating hours are not shown on the website.",
      "Vehicle size / tunnel clearance is not stated.",
    ],
  },
  {
    id: "hendersonville",
    name: "Hendersonville",
    address: unverified(
      "307 New Shackle Island Rd, Hendersonville, TN 37075",
      HENDERSONVILLE_URL,
    ),
    phone: unverified(
      "(615) 431-2770",
      WEBSITE_URL,
      "Appears only in the sitewide locations list. The location page itself says no phone contact is needed for self-service.",
    ),
    hours: unverified(
      "Open 24/7/365",
      HENDERSONVILLE_URL,
      'Stated in the page text; the hours panel itself did not load ("Loading hours...").',
    ),
    services: unverified(
      ["Touch-Free Automatic", "Self-Serve Bays", "Free Vacuums"],
      HENDERSONVILLE_URL,
    ),
    facilityNotes: unverified(
      ["100% brushless, touch-free automatic wash"],
      HENDERSONVILLE_URL,
    ),
    openQuestions: [
      "Confirm the phone number (not shown on the location page itself).",
      "Vehicle height / size limit is not stated.",
    ],
  },
];

export function getLocation(id: LocationId): BusinessLocation | undefined {
  return locations.find((l) => l.id === id);
}
