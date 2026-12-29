// Marketing copy and the source JSON are both served by GitHub Pages.
// Keep the error free of the value that triggered it (including in CI logs).
const phone = /\btel\s*:|(?:\+82[ .-]?|(?<!\d)0)(?:1[016789]|2|[3-6]\d|70)[ .-]?\d{3,4}[ .-]?\d{4}(?!\d)|(?:\+1[ .-]?)?\(\d{3}\)[ .-]?\d{3}[ .-]?\d{4}|\b\d{3}[ .-]\d{3}[ .-]\d{4}\b/i;
const pricing = /가격|비용|요금제|견적|\b(?:prices?|pricing|custom quote)\b|(?:[$₩€£]|\b(?:USD|CAD|KRW))\s*\d|\d\s*(?:[천만억]?\s*원|달러|USD\b|CAD\b|KRW\b)/i;
const fields = /"(?:phone|phoneHref|telephone|price\w*)"\s*:/i;

function assertPublicCopy(text, file) {
  if (phone.test(text) || pricing.test(text) || fields.test(text)) {
    throw new Error(`${file}: remove public phone numbers and pricing before publication`);
  }
}

module.exports = { assertPublicCopy };
