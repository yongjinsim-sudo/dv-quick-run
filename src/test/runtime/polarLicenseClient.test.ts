import * as assert from "assert";
import { PolarLicenseClient } from "../../product/capabilities/onlineActivation/polarLicenseClient.js";
import { polarOrganizationId, polarPathfinderBenefitId, polarProBenefitId } from "../../product/capabilities/onlineActivation/polarRuntimeConfig.js";
import { createOnlineEntitlementCache, refreshOnlinePro } from "../../product/capabilities/onlineActivation/onlineProActivationService.js";
import { resolveStoredEntitlementCache } from "../../product/capabilities/entitlementCache.js";

const key = "DVQR-PRO-aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const licenseId = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const activationId = "bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb";
const now = new Date("2026-12-07T00:00:00Z");
const license = { id: licenseId, organization_id: polarOrganizationId, benefit_id: polarProBenefitId, key, status: "granted", limit_activations: 3, expires_at: null };
const activation = { id: activationId, license_key_id: licenseId };
function mocked(...responses: Response[]): { client: PolarLicenseClient; calls: Array<{url: string; body: Record<string, unknown>; headers: Headers}> } {
  const calls: Array<{url: string; body: Record<string, unknown>; headers: Headers}> = [];
  const fetchImpl: typeof fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body)), headers: new Headers(init?.headers) });
    const next = responses.shift();
    if (!next) throw new Error("no fixture");
    return next;
  };
  return { client: new PolarLicenseClient({ fetchImpl, now: () => now }), calls };
}
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });

suite("Polar online licensing", () => {
  test("preflights identity then activates using public endpoints without merchant credentials", async () => {
    const {client,calls} = mocked(json(license), json({...activation, license_key: license}, 201));
    const result = await client.activateLicense(key, "Test device");
    assert.strictEqual(result.status, "valid");
    assert.strictEqual(result.providerInstanceId, activationId);
    assert.strictEqual(result.providerBenefitId, polarProBenefitId);
    assert.strictEqual(calls.length, 2);
    assert.ok(calls[0].url.endsWith("/validate"));
    assert.ok(calls[1].url.endsWith("/activate"));
    assert.strictEqual(calls[1].headers.has("Authorization"), false);
    assert.deepStrictEqual(calls[1].body, {key, label:"Test device", conditions:{}, meta:{}, organization_id:polarOrganizationId});
  });
  test("rejects foreign organization or benefit before allocating a device", async () => {
    for (const wrong of [{...license, organization_id: activationId}, {...license, benefit_id: activationId}]) {
      const {client,calls} = mocked(json(wrong));
      assert.strictEqual((await client.activateLicense(key, "Test")).status, "invalid");
      assert.strictEqual(calls.length, 1);
    }
  });
  test("Pathfinder comes from provider benefit, not key prefix", async () => {
    const {client} = mocked(json({...license, benefit_id: polarPathfinderBenefitId, activation}));
    assert.deepStrictEqual((await client.validateLicense(key,activationId)).supporterTags, ["Pathfinder"]);
  });
  test("validates the exact activation and rejects missing or mismatching IDs", async () => {
    const {client,calls} = mocked(json({...license,activation:{...activation,id:licenseId}}));
    assert.strictEqual((await client.validateLicense(key)).status,"invalid");
    assert.strictEqual(calls.length,0);
    assert.strictEqual((await client.validateLicense(key,activationId)).status,"invalid");
  });
  test("handles fourth-device rejection and empty 204 deactivation", async () => {
    const {client} = mocked(json(license),json({detail:"limit reached"},403),new Response(null,{status:204}));
    assert.strictEqual((await client.activateLicense(key,"Test")).status,"invalid");
    assert.strictEqual((await client.deactivateLicense(key,activationId)).deactivated,true);
  });
  test("revocation is definitive while rate limit and outages preserve bounded cache", async () => {
    const {client} = mocked(json({detail:"not found"},404),json({detail:"rate limited"},429),json({detail:"unavailable"},503));
    assert.strictEqual((await client.validateLicense(key,activationId)).status,"invalid");
    assert.strictEqual((await client.validateLicense(key,activationId)).status,"unavailable");
    assert.strictEqual((await client.validateLicense(key,activationId)).status,"unavailable");
  });
  test("expired or missing expiry is not accepted", async () => {
    const {client} = mocked(json({...license,activation,expires_at:"2026-12-06T00:00:00Z"}),json({...license,activation,expires_at:undefined}));
    assert.strictEqual((await client.validateLicense(key,activationId)).status,"expired");
    assert.strictEqual((await client.validateLicense(key,activationId)).status,"invalid");
  });
  test("unknown subscription expiry gets a short local lease, not a 30-day grace", async () => {
    const {client} = mocked(json({...license,activation}));
    const verified = await client.validateLicense(key,activationId);
    const cache = createOnlineEntitlementCache(verified,now);
    assert.strictEqual(resolveStoredEntitlementCache(cache,new Date(now.getTime()+4*60_000)).status,"valid");
    assert.strictEqual(resolveStoredEntitlementCache(cache,new Date(now.getTime()+6*60_000)).status,"stale");
    assert.strictEqual(resolveStoredEntitlementCache(cache,new Date(now.getTime()+15*60_000)).status,"expired");
  });
  test("refresh clears confirmed invalid entitlement but not temporary outage", async () => {
    const {client} = mocked(json({detail:"not found"},404),json({detail:"unavailable"},503));
    let cleared=0;
    const input={client,licenseKey:key,instanceId:activationId,now,persistCache:async()=>{assert.fail("must not persist");},clearCache:async()=>{cleared++;}};
    await refreshOnlinePro(input);
    assert.strictEqual(cleared,1);
    await refreshOnlinePro(input);
    assert.strictEqual(cleared,1);
  });
});
