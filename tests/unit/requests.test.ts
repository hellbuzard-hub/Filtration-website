import { test } from "node:test";
import assert from "node:assert/strict";
import { FACILITY_TYPES, REQUEST_SERVICES, RESPONSE_LEVELS, requestServiceLabel } from "@/lib/requests";
import { serviceRequestSchema } from "@/lib/validation";

const valid = {
  facilityType: "HOTEL",
  postalCode: "45402",
  services: ["scheduled-filters"],
  responseLevel: "SCHEDULED",
  name: "Sam Lee",
  email: "Sam@Example.com",
};

/** The fields an input is refused for. */
const refused = (input: object) => {
  const r = serviceRequestSchema.safeParse(input);
  return r.success ? [] : [...new Set(r.error.issues.map((i) => String(i.path[0])))].sort();
};

test("a valid request passes, with optional fields left out or empty", () => {
  const out = serviceRequestSchema.parse({ ...valid, phone: "", message: "  ", squareFeet: "", flowUnit: "" });
  assert.equal(out.email, "sam@example.com");
  for (const k of ["phone", "message", "organization", "squareFeet", "flowRate", "flowUnit", "filterCount"] as const)
    assert.equal(out[k], undefined, k);
});

test("each required field is refused when missing, and response time defaults to scheduled", () => {
  for (const key of ["facilityType", "postalCode", "services", "name", "email"] as const) {
    assert.deepEqual(refused({ ...valid, [key]: undefined }), [key], key);
  }
  assert.deepEqual(refused({ ...valid, services: [] }), ["services"]);
  assert.equal(serviceRequestSchema.parse({ ...valid, responseLevel: undefined }).responseLevel, "SCHEDULED");
});

test("numbers accept commas and spaces and stay within limits", () => {
  const out = serviceRequestSchema.parse({ ...valid, squareFeet: "5,000,000", filterCount: " 1 200 " });
  assert.deepEqual([out.squareFeet, out.filterCount], [5_000_000, 1200]);
  for (const bad of ["0", "-3", "12.5", "lots", "1e3", "5,000,001"])
    assert.deepEqual(refused({ ...valid, squareFeet: bad }), ["squareFeet"], bad);
  assert.deepEqual(refused({ ...valid, filterCount: "100001" }), ["filterCount"]);
  assert.deepEqual(refused({ ...valid, flowRate: "1000001", flowUnit: "CFM" }), ["flowRate"]);
});

test("a flow rate needs a unit, and a unit alone is dropped", () => {
  assert.deepEqual(refused({ ...valid, flowRate: "400" }), ["flowUnit"]);
  assert.deepEqual(refused({ ...valid, name: "", flowRate: "400" }), ["flowUnit", "name"], "reported together");
  assert.equal(serviceRequestSchema.parse({ ...valid, flowRate: "400", flowUnit: "GPM" }).flowUnit, "GPM");
  assert.equal(serviceRequestSchema.parse({ ...valid, flowRate: "2.5", flowUnit: "GPM" }).flowRate, 2.5);
  assert.deepEqual(refused({ ...valid, squareFeet: "2.5" }), ["squareFeet"], "only flow can be a fraction");
  assert.equal(serviceRequestSchema.parse({ ...valid, flowUnit: "GPM" }).flowUnit, undefined);
});

test("values outside the lists are refused", () => {
  assert.deepEqual(refused({ ...valid, services: ["scheduled-filters", "plumbing"] }), ["services"]);
  assert.deepEqual(refused({ ...valid, facilityType: "CASTLE" }), ["facilityType"]);
  assert.deepEqual(refused({ ...valid, responseLevel: "NOW" }), ["responseLevel"]);
  assert.deepEqual(refused({ ...valid, postalCode: "4540" }), ["postalCode"]);
});

test("text is cleaned", () => {
  const out = serviceRequestSchema.parse({
    ...valid,
    name: "  <b>Sam</b>\u0000 ",
    message: "Two doors\r\n<script>",
    organization: "Inn\u0007",
  });
  assert.equal(out.name, "bSam/b");
  assert.equal(out.message, "Two doors\nscript");
  assert.equal(out.organization, "Inn");
  assert.deepEqual(refused({ ...valid, name: "<>" }), ["name"]);
});

test("an overlong message is refused", () => {
  assert.deepEqual(refused({ ...valid, message: "a".repeat(2001) }), ["message"]);
  assert.deepEqual(refused({ ...valid, message: "a".repeat(2000) }), []);
});

test("every list has unique ids and labels can be looked up", () => {
  for (const list of [FACILITY_TYPES, RESPONSE_LEVELS, REQUEST_SERVICES])
    assert.equal(new Set(list.map((o) => o.id)).size, list.length);
  assert.equal(requestServiceLabel("water-filters"), "Water filters");
  assert.equal(requestServiceLabel("retired-id"), "retired-id");
});
