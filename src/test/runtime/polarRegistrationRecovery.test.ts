import * as assert from "assert";
import { PolarLicenseClient } from "../../product/capabilities/onlineActivation/polarLicenseClient.js";
import { polarOrganizationId, polarProBenefitId } from "../../product/capabilities/onlineActivation/polarRuntimeConfig.js";
import { storePolarRegistration, readPolarRegistration, polarDeviceRegistrationSecretKey } from "../../product/capabilities/onlineActivation/onlineEntitlementSecrets.js";
import { createStoredEntitlementCache, resolveStoredEntitlementCache } from "../../product/capabilities/entitlementCache.js";
import { createCapabilityManifest } from "../../product/capabilities/capabilityManifest.js";

const key = "DVQR-PRO-aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const id = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const instance = "bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb";
const replacement = "cccccccc-1111-4111-8111-cccccccccccc";
const registration = { providerLicenseId: id, providerInstanceId: instance, providerBenefitId: polarProBenefitId };
const license = { id, organization_id: polarOrganizationId, benefit_id: polarProBenefitId, key, status: "granted", limit_activations: 3, expires_at: null };
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
function fixture(...responses: Response[]) {
  const calls: string[] = [];
  const client = new PolarLicenseClient({ fetchImpl: async url => {
    calls.push(String(url).split("/").pop()!);
    const next = responses.shift();
    if (!next) throw new Error("unexpected request");
    return next;
  } });
  return { client, calls };
}

suite("Polar registration recovery and offline compatibility", () => {
  test("recovers an existing registration without allocating another slot", async () => {
    const {client,calls} = fixture(json({...license, activation:{id:instance,license_key_id:id}}));
    const result = await client.activateLicense(key,"Device",registration);
    assert.strictEqual(result.status,"valid");
    assert.strictEqual(result.providerInstanceId,instance);
    assert.deepStrictEqual(calls,["validate"]);
  });
  test("replaces a missing registration only after verifying the same licence identity", async () => {
    const {client,calls} = fixture(json({detail:"Not found"},404),json(license),json({id:replacement,license_key_id:id,license_key:license},201));
    const result = await client.activateLicense(key,"Device",registration);
    assert.strictEqual(result.status,"valid");
    assert.strictEqual(result.providerInstanceId,replacement);
    assert.deepStrictEqual(calls,["validate","validate","activate"]);
  });
  test("inactive, unavailable or ambiguous rejection never allocates another slot", async () => {
    for (const response of [json({detail:"License key is no longer active."},404),json({detail:"unexpected"},404),json({},503),json({}),new Response(null,{status:403})]) {
      const {client,calls} = fixture(response);
      assert.notStrictEqual((await client.activateLicense(key,"Device",registration)).status,"valid");
      assert.deepStrictEqual(calls,["validate"]);
    }
  });
  test("missing registration with a changed or missing licence cannot allocate", async () => {
    for (const response of [json({...license,id:replacement}),json({detail:"Not found"},404)]) {
      const {client,calls} = fixture(json({detail:"Not found"},404),response);
      assert.notStrictEqual((await client.activateLicense(key,"Device",registration)).status,"valid");
      assert.deepStrictEqual(calls,["validate","validate"]);
    }
  });
  test("device limit message is specific only for confirmed provider rejection", async () => {
    const {client} = fixture(json(license),json({detail:"License key activation limit already reached"},403));
    const result = await client.activateLicense(key,"Device");
    assert.strictEqual(result.status,"invalid");
    assert.strictEqual(result.failureReason,"device_limit");
    assert.match(result.message,/maximum of 3 device activations/);
  });
  test("recovery metadata is key-bound and never serves as an entitlement cache", async () => {
    const map = new Map<string,string>();
    const secrets = { get:async (k:string)=>map.get(k), store:async(k:string,v:string)=>{map.set(k,v);}, delete:async(k:string)=>{map.delete(k);} };
    await storePolarRegistration(secrets,key,registration);
    assert.deepStrictEqual(await readPolarRegistration(secrets,key),registration);
    assert.strictEqual(await readPolarRegistration(secrets,key+"different"),undefined);
    assert.ok(!map.get(polarDeviceRegistrationSecretKey)!.includes(key));
    assert.strictEqual(resolveStoredEntitlementCache(JSON.parse(map.get(polarDeviceRegistrationSecretKey)!)).status,"corrupted");
  });
  test("legacy offline entitlement needs no Polar fields and outlives the online lease", () => {
    const start=new Date("2026-12-07T00:00:00Z"), end=new Date("2027-06-03T00:00:00Z");
    const cache=createStoredEntitlementCache({plan:"pro",source:"offline",provider:"offline",providerLicenseId:"legacy-offline",manifest:createCapabilityManifest("pro",["crossEnvironmentDiff"],"entitlement"),cachedAt:start,expiresAt:end});
    const restored=resolveStoredEntitlementCache(JSON.parse(JSON.stringify(cache)),new Date("2027-06-02T00:00:00Z"));
    assert.strictEqual(restored.status,"valid");
    assert.strictEqual(restored.cache?.expiresAt,end.toISOString());
    assert.strictEqual(resolveStoredEntitlementCache(cache,end).status,"expired");
    const perpetual={...cache,expiresAt:null};
    assert.strictEqual(resolveStoredEntitlementCache(perpetual,new Date("2030-01-01T00:00:00Z")).status,"valid");
  });
});
