import { createCapabilityManifest } from "../capabilityManifest.js";
import { getDefaultEnabledCapabilityIds } from "../capabilityRegistry.js";
import { createStoredEntitlementCache } from "../entitlementCache.js";
import type { StoredEntitlementCache } from "../entitlementCache.js";
import type { OnlineLicenseActivationClient, OnlineLicenseActivationResult, OnlineDeviceRegistration } from "./onlineLicenseClient.js";

export const onlineEntitlementRefreshIntervalDays = 7;
export const onlineEntitlementGraceDays = 30;
// Current Polar public licence response does not expose the subscription/trial deadline.
// Do not infer it. Bound local authority to a short provider verification lease.
export const polarRefreshMinutes = 5;
export const polarLeaseMinutes = 15;

export interface ActivateOnlineProInput {
  licenseKey: string;
  instanceName: string;
  registration?: OnlineDeviceRegistration;
  client: OnlineLicenseActivationClient;
  persistCache: (cache: StoredEntitlementCache) => Promise<void>;
  now?: Date;
}

export interface RefreshOnlineProInput {
  licenseKey: string;
  instanceId?: string;
  expectedProviderLicenseId?: string;
  expectedProviderBenefitId?: string;
  clearCache: () => Promise<void>;
  client: OnlineLicenseActivationClient;
  persistCache: (cache: StoredEntitlementCache) => Promise<void>;
  now?: Date;
}

export interface ActivateOnlineProResult {
  activated: boolean;
  activation: OnlineLicenseActivationResult;
  cache?: StoredEntitlementCache;
}

export interface RefreshOnlineProResult {
  refreshed: boolean;
  verification: OnlineLicenseActivationResult;
  cache?: StoredEntitlementCache;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());

  next.setUTCDate(next.getUTCDate() + days);

  return next;
}

export function createOnlineEntitlementCache(activation: OnlineLicenseActivationResult, now: Date = new Date()): StoredEntitlementCache {
  return createStoredEntitlementCache({
    plan: "pro",
    source: "online",
    manifest: createCapabilityManifest("pro", getDefaultEnabledCapabilityIds("pro"), "entitlement"),
    cachedAt: now,
    expiresAt: activation.expiresAt,
    lastVerifiedAt: now,
    refreshDueAt: activation.provider === "polar" ? new Date(now.getTime() + polarRefreshMinutes * 60_000) : addDays(now, onlineEntitlementRefreshIntervalDays),
    graceExpiresAt: activation.provider === "polar" ? new Date(now.getTime() + polarLeaseMinutes * 60_000) : addDays(now, onlineEntitlementGraceDays),
    message: activation.message,
    provider: activation.provider,
    providerLicenseId: activation.providerLicenseId,
    providerInstanceId: activation.providerInstanceId,
    providerProductId: activation.providerProductId,
    providerVariantId: activation.providerVariantId,
    providerBenefitId: activation.providerBenefitId,
    supporterTags: activation.supporterTags
  });
}

export async function activateOnlinePro(input: ActivateOnlineProInput): Promise<ActivateOnlineProResult> {
  const activation = await input.client.activateLicense(input.licenseKey, input.instanceName, input.registration);

  if (activation.status !== "valid") {
    return {
      activated: false,
      activation
    };
  }

  const cache = createOnlineEntitlementCache(activation, input.now ?? new Date());

  await input.persistCache(cache);

  return {
    activated: true,
    activation,
    cache
  };
}

export async function refreshOnlinePro(input: RefreshOnlineProInput): Promise<RefreshOnlineProResult> {
  let verification = await input.client.validateLicense(input.licenseKey, input.instanceId);
  if (verification.status === "valid" && ((input.expectedProviderLicenseId !== undefined && verification.providerLicenseId !== input.expectedProviderLicenseId) ||
    (input.expectedProviderBenefitId !== undefined && verification.providerBenefitId !== input.expectedProviderBenefitId))) {
    verification = { ...verification, status: "invalid", message: "DVQR online licence identity changed; reactivate your licence." };
  }

  if (verification.status !== "valid") {
    if (verification.status !== "unavailable") await input.clearCache();
    return {
      refreshed: false,
      verification
    };
  }

  const cache = createOnlineEntitlementCache(verification, input.now ?? new Date());

  await input.persistCache(cache);

  return {
    refreshed: true,
    verification,
    cache
  };
}
