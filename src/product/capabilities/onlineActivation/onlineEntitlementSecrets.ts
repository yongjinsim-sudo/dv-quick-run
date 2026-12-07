import type * as vscode from "vscode";
import { createHash } from "node:crypto";
import type { OnlineDeviceRegistration } from "./onlineLicenseClient.js";
import { polarPathfinderBenefitId, polarProBenefitId } from "./polarRuntimeConfig.js";

export const polarDeviceRegistrationSecretKey = "dvQuickRun.polarDeviceRegistration.v1";
type RegistrationStorage = Pick<vscode.SecretStorage, "get" | "store" | "delete">;
const fingerprint = (key: string) => createHash("sha256").update(key.trim()).digest("hex");
const uuid = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

// This record is device recovery metadata only; it is never read by the entitlement resolver.
export function polarRegistrationFromEntitlement(value: {
  provider?: string; providerLicenseId?: string; providerInstanceId?: string; providerBenefitId?: string;
}): OnlineDeviceRegistration | undefined {
  if (value.provider !== "polar" || !uuid(value.providerLicenseId) || !uuid(value.providerInstanceId) ||
    (value.providerBenefitId !== polarPathfinderBenefitId && value.providerBenefitId !== polarProBenefitId)) return undefined;
  return { providerLicenseId: value.providerLicenseId, providerInstanceId: value.providerInstanceId, providerBenefitId: value.providerBenefitId };
}

export async function storePolarRegistration(secrets: RegistrationStorage, key: string, registration: OnlineDeviceRegistration): Promise<void> {
  await secrets.store(polarDeviceRegistrationSecretKey, JSON.stringify({ ...registration, keyFingerprint: fingerprint(key) }));
}

export async function readPolarRegistration(secrets: RegistrationStorage, key: string): Promise<OnlineDeviceRegistration | undefined> {
  const raw = await secrets.get(polarDeviceRegistrationSecretKey);
  if (!raw) return undefined;
  try {
    const value = JSON.parse(raw);
    if (!value || value.keyFingerprint !== fingerprint(key)) return undefined;
    return polarRegistrationFromEntitlement({ ...value, provider: "polar" });
  } catch { return undefined; }
}


export const onlineLicenseKeySecretKey = "dvQuickRun.onlineLicenseKey";

export async function storeOnlineLicenseKey(secrets: vscode.SecretStorage, licenseKey: string): Promise<void> {
  await secrets.store(onlineLicenseKeySecretKey, licenseKey);
}

export async function readOnlineLicenseKey(secrets: vscode.SecretStorage): Promise<string | undefined> {
  const value = await secrets.get(onlineLicenseKeySecretKey);

  return value !== undefined && value.trim().length > 0 ? value : undefined;
}

export async function clearOnlineLicenseKey(secrets: vscode.SecretStorage): Promise<void> {
  await secrets.delete(onlineLicenseKeySecretKey);
  await secrets.delete(polarDeviceRegistrationSecretKey);
}
