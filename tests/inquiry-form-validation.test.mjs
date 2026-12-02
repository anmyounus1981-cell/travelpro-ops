import assert from "node:assert/strict";
import test from "node:test";
import { contactIssue, passengerCountIssue, travelIssue } from "../lib/inquiry-form-validation.ts";

test("contact validation requires a name, a company for corporate, and at least one contact method", () => {
  const fields = {
    clientType: "individual", companyName: "", contactName: "Example",
    contactEmail: "", contactPhone: "",
  };
  assert.equal(contactIssue(fields)?.field, "contactEmail");
  assert.equal(contactIssue({ ...fields, contactName: "", contactEmail: "a@example.com" })?.field, "contactName");
  assert.equal(contactIssue({ ...fields, clientType: "corporate" })?.field, "corporateClient");
  assert.equal(contactIssue({ ...fields, contactEmail: "a@example" })?.field, "contactEmail");
  assert.equal(contactIssue({ ...fields, contactPhone: "01700000000" })?.field, "contactPhone");
  assert.equal(contactIssue({ ...fields, contactPhone: "+8801700000000" }), undefined);
  assert.equal(contactIssue({ ...fields, contactEmail: "a@example.com" }), undefined);
  assert.equal(contactIssue({ ...fields, contactEmail: "a@example.com", contactPhone: "+8801700000000" }), undefined);
  assert.equal(contactIssue({ ...fields, contactEmail: "a@example.com", contactPhone: "01700000000" })?.field, "contactPhone");
  assert.equal(contactIssue({ ...fields, contactEmail: "a@example", contactPhone: "+8801700000000" })?.field, "contactEmail");
});

test("travel validation identifies the offending field and rejects invalid date order", () => {
  const fields = { origin: "dac", destination: "SIN", departureDate: "", returnDate: "" };
  assert.equal(travelIssue(fields), undefined);
  assert.equal(travelIssue({ ...fields, origin: "D4C" })?.field, "origin");
  assert.equal(travelIssue({ ...fields, departureDate: "2027-02-29" })?.field, "departureDate");
  assert.equal(travelIssue({ ...fields, returnDate: "2027-01-02" })?.field, "departureDate");
  assert.equal(travelIssue({ ...fields, departureDate: "2027-01-02", returnDate: "2027-01-01" })?.field, "returnDate");
  for (const value of ["0", "1.5", "1000", "1e2"]) assert.equal(passengerCountIssue(value)?.field, "passengerCount");
  for (const value of ["", "1", "999"]) assert.equal(passengerCountIssue(value), undefined);
});
