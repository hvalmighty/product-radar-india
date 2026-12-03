import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidThaiId, isValidLaserCode, isValidThaiMobile, suitabilityLevel, thaiInvestorType } from "./thai-kyc";

test("Thai ID checksum", () => {
  assert.equal(isValidThaiId("1-2345-67890-12-1"), true);
  assert.equal(isValidThaiId("1234567890121"), true);
  assert.equal(isValidThaiId("1234567890123"), false);
  assert.equal(isValidThaiId("12345"), false);
});

test("laser code and mobile formats", () => {
  assert.equal(isValidLaserCode("J1-1234567-89"), false);
  assert.equal(isValidLaserCode("JT0-1234567-89"), true);
  assert.equal(isValidThaiMobile("0812345678"), true);
  assert.equal(isValidThaiMobile("0212345678"), false);
});

test("suitability bands", () => {
  assert.equal(suitabilityLevel(14), 1);
  assert.equal(suitabilityLevel(15), 2);
  assert.equal(suitabilityLevel(29), 3);
  assert.equal(suitabilityLevel(36), 4);
  assert.equal(suitabilityLevel(37), 5);
});

test("investor type thresholds", () => {
  assert.equal(thaiInvestorType(70_000_000, 0), "UHNW");
  assert.equal(thaiInvestorType(30_000_000, 0), "HNW");
  assert.equal(thaiInvestorType(0, 3_000_000), "HNW");
  assert.equal(thaiInvestorType(29_999_999, 2_999_999), "Retail");
});
