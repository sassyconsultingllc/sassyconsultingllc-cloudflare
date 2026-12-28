// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
// Limits on what visitors send (unit-tested in scripts/test/forms.test.mjs).

/**
 * SHA-256 of public/nda-document.pdf, stored with every signature as proof of
 * which text was signed. scripts/test/forms.test.mjs fails when the PDF is
 * replaced without this, and deploys run that test first.
 */
export const NDA_DOC_HASH = "98c37243776949ecb22ba952026d43648a1ab8719346615b4bf0c7fd95a783fe";

const MINUTE = 60_000;
const LIMITS = {
  "/api/contact": { times: 5, within: 10 * MINUTE },
  "/api/app-tester": { times: 5, within: 10 * MINUTE },
  "/api/checkout": { times: 10, within: 10 * MINUTE },
  // The success page asks a few times while the payment settles.
  "/api/verify": { times: 40, within: 10 * MINUTE },
  "/api/analyze": { times: 20, within: 10 * MINUTE },
  "/api/nda/verify-code": { times: 5, within: 15 * MINUTE },
  "/api/nda/sign": { times: 5, within: 15 * MINUTE },
  "/api/nda/download": { times: 15, within: 15 * MINUTE },
};

/** How often one visitor may POST to `path`, or null where that is not limited here. */
export function limitFor(path) {
  return Object.hasOwn(LIMITS, path) ? LIMITS[path] : null;
}

/** `value` as text of at most `max` characters; anything but text is empty. */
export function clip(value, max) {
  return typeof value === "string" ? value.slice(0, max) : "";
}
