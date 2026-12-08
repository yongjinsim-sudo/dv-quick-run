import * as assert from "assert";
import { createLicenseStatusPresentation, formatLicenseLocalDate } from "../../commands/commercial/licenseStatusPresentation.js";
import { createCapabilityManifest } from "../../product/capabilities/capabilityManifest.js";
import { getDefaultEnabledCapabilityIds } from "../../product/capabilities/capabilityRegistry.js";
import type { EntitlementContext } from "../../product/capabilities/entitlementTypes.js";

const manifest = (plan: "free" | "pro") => createCapabilityManifest(plan, getDefaultEnabledCapabilityIds(plan), "entitlement");
const time = "2026-12-07T22:05:44.769Z";

suite("Licence status presentation", () => {
  test("timestamps use requested local timezone without changing canonical UTC values", () => {
    const expected = new Intl.DateTimeFormat(undefined, { year:"numeric", month:"short", day:"numeric", hour:"numeric", minute:"2-digit", second:"2-digit", timeZoneName:"short", timeZone:"Australia/Melbourne" }).format(new Date(time));
    assert.strictEqual(formatLicenseLocalDate(time, "Australia/Melbourne"), expected);
    assert.notStrictEqual(formatLicenseLocalDate(time, "UTC"), expected);
    assert.strictEqual(formatLicenseLocalDate("invalid"), "Not specified");
    const entitlement: EntitlementContext = {plan:"pro",status:"valid",source:"online",provider:"polar",expiresAt:null,lastVerifiedAt:time};
    const view = createLicenseStatusPresentation(entitlement, manifest("pro"), "Australia/Melbourne");
    assert.strictEqual(view.rows.find(row => row.label === "Last verified")?.description, expected);
    assert.strictEqual(entitlement.lastVerifiedAt, time);
  });
  test("Polar portal is near the top and capability titles come from registry", () => {
    const view = createLicenseStatusPresentation({plan:"pro",status:"valid",source:"online",provider:"polar",expiresAt:null,supporterTags:["Pathfinder"]},manifest("pro"));
    assert.strictEqual(view.rows[0].label,"DVQR PRO");
    assert.strictEqual(view.rows[2].action,"portal");
    assert.ok(view.capabilities.some(row => row.label === "Cross-Environment Diff"));
    assert.ok(!view.capabilities.some(row => row.label === "crossEnvironmentDiff"));
    assert.strictEqual(view.rows.filter(row => row.action === "capabilities").length,1);
  });
  test("expired online entitlement displays only resolved Free capabilities", () => {
    const view = createLicenseStatusPresentation({plan:"free",status:"expired",source:"online",provider:"polar",expiresAt:null,supporterTags:["Pathfinder"]},manifest("free"));
    assert.strictEqual(view.rows[0].label,"DVQR FREE");
    assert.match(view.rows[0].description!,/Expired/);
    assert.ok(!view.capabilities.some(row => row.label === "Cross-Environment Diff"));
    assert.ok(view.rows.some(row => row.label === "Previous supporter"));
    assert.ok(!view.rows.some(row => row.label === "Subscription"));
  });
  test("offline licence retains its expiry without online account or verification fields", () => {
    const view = createLicenseStatusPresentation({plan:"pro",status:"valid",source:"offline",provider:"offline",expiresAt:"2027-06-03T11:33:06.208Z"},manifest("pro"),"UTC");
    assert.ok(view.rows.some(row => row.label === "Licence expiry" && row.description === formatLicenseLocalDate("2027-06-03T11:33:06.208Z","UTC")));
    assert.ok(!view.rows.some(row => row.action === "portal" || row.label === "Refresh due"));
  });
  test("stale subscription is not described as currently verified", () => {
    const view = createLicenseStatusPresentation({plan:"pro",status:"stale",source:"online",provider:"polar",expiresAt:null},manifest("pro"));
    assert.match(view.rows[0].description!,/Grace|grace/);
    assert.match(view.rows.find(row=>row.label==="Subscription")!.description!,/Previously verified/);
  });
  test("perpetual offline expiry is distinct from missing expiry", () => {
    const view = createLicenseStatusPresentation({plan:"pro",source:"offline",expiresAt:null},manifest("pro"));
    assert.strictEqual(view.rows.find(row=>row.label==="Licence expiry")?.description,"No fixed expiry");
    assert.strictEqual(formatLicenseLocalDate(undefined),"Not specified");
  });
});
