/**
 * Quick evidence validator unit test.
 * Run with: npx tsx src/scripts/testEvidenceValidator.ts
 */
import { validateEvidenceTrace, EvidenceValidationError } from '../services/ai/evidenceValidator.js';

const SOURCE = "We need a login page with username and password.";
let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`✓ ${name}`);
    passed++;
  } catch (e) {
    console.error(`✗ ${name}: ${e instanceof Error ? e.message : e}`);
    failed++;
  }
}

// PASS: exact valid quote
test("Valid exact quote passes", () => {
  validateEvidenceTrace(SOURCE, {
    sourceRecordId: 'x',
    evidenceQuote: "login page",
    startOffset: 10,
    endOffset: 20,
  }, "Login page required");
});

// FAIL: quote doesn't match what's at those offsets
test("Wrong quote at valid offsets is rejected", () => {
  let threw = false;
  try {
    validateEvidenceTrace(SOURCE, {
      sourceRecordId: 'x',
      evidenceQuote: "homepage",
      startOffset: 14,
      endOffset: 22,
    }, "some requirement");
  } catch (e) {
    if (e instanceof EvidenceValidationError) threw = true;
    else throw e;
  }
  if (!threw) throw new Error("Expected EvidenceValidationError but none was thrown");
});

// FAIL: endOffset beyond source length
test("endOffset > source length is rejected", () => {
  let threw = false;
  try {
    validateEvidenceTrace(SOURCE, {
      sourceRecordId: 'x',
      evidenceQuote: "password",
      startOffset: 44,
      endOffset: 999,
    }, "some requirement");
  } catch (e) {
    if (e instanceof EvidenceValidationError) threw = true;
    else throw e;
  }
  if (!threw) throw new Error("Expected EvidenceValidationError but none was thrown");
});

// FAIL: startOffset >= endOffset
test("startOffset >= endOffset is rejected", () => {
  let threw = false;
  try {
    validateEvidenceTrace(SOURCE, {
      sourceRecordId: 'x',
      evidenceQuote: "login",
      startOffset: 20,
      endOffset: 10,
    }, "some requirement");
  } catch (e) {
    if (e instanceof EvidenceValidationError) threw = true;
    else throw e;
  }
  if (!threw) throw new Error("Expected EvidenceValidationError but none was thrown");
});

// FAIL: negative startOffset
test("Negative startOffset is rejected", () => {
  let threw = false;
  try {
    validateEvidenceTrace(SOURCE, {
      sourceRecordId: 'x',
      evidenceQuote: "login",
      startOffset: -5,
      endOffset: 5,
    }, "some requirement");
  } catch (e) {
    if (e instanceof EvidenceValidationError) threw = true;
    else throw e;
  }
  if (!threw) throw new Error("Expected EvidenceValidationError but none was thrown");
});

// PASS: exact "username and password" quote
test("Exact 'username and password' quote passes", () => {
  const quote = "username and password";
  const start = SOURCE.indexOf(quote);
  validateEvidenceTrace(SOURCE, {
    sourceRecordId: 'x',
    evidenceQuote: quote,
    startOffset: start,
    endOffset: start + quote.length,
  }, "Username and password required");
});

console.log(`\nResults: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
