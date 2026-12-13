import assert from "node:assert/strict";
import { test } from "node:test";
import { getIntegrationBearer, parseIntegrationQuery } from "../src/lib/integration-contract.ts";

test("integration bearer uses the protocol header and a versioned credential", () => {
  const key = "cal_v1_" + "a".repeat(43);
  assert.equal(getIntegrationBearer("Bearer " + key), key);
  assert.equal(getIntegrationBearer("bearer " + key), key);
  assert.equal(getIntegrationBearer(key), null);
  assert.equal(getIntegrationBearer("Basic " + key), null);
  assert.equal(getIntegrationBearer("Bearer cal_v1_short"), null);
});

test("pagination accepts a UUID cursor and the documented page size", () => {
  const cursor = "6fe2bd57-9f85-43a5-8123-54ad42221c59";
  assert.deepEqual(parseIntegrationQuery(new URLSearchParams()), { cursor: null, limit: 25 });
  assert.deepEqual(parseIntegrationQuery(new URLSearchParams({ cursor, limit: "100" })), { cursor, limit: 100 });
});

test("query parsing refuses duplicates, oversized pages and caller-selected scope", () => {
  for (const query of ["limit=0", "limit=101", "limit=1&limit=2", "limit=1.5", "cursor=wrong", "unidade=other", "token=key"]) {
    assert.equal(parseIntegrationQuery(new URLSearchParams(query)), null);
  }
});
