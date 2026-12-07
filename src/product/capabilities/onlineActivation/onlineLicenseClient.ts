import type { EntitlementStatus, EntitlementSupporterTag } from "../entitlementTypes.js";

export type OnlineLicenseProvider = "polar" | "lemonSqueezy";

export interface OnlineLicenseActivationResult {
  status: Extract<EntitlementStatus, "valid" | "invalid" | "expired" | "unavailable">;
  expiresAt: Date | null;
  provider: OnlineLicenseProvider;
  providerBenefitId?: string;
  providerLicenseId?: string;
  providerInstanceId?: string;
  providerProductId?: string;
  providerVariantId?: string;
  customerName?: string;
  customerEmail?: string;
  supporterTags?: EntitlementSupporterTag[];
  message: string;
}

export interface OnlineLicenseDeactivationResult {
  deactivated: boolean;
  status: Extract<EntitlementStatus, "valid" | "invalid" | "expired" | "unavailable">;
  message: string;
}

export interface OnlineLicenseActivationClient {
  activateLicense(licenseKey: string, instanceName: string): Promise<OnlineLicenseActivationResult>;
  validateLicense(licenseKey: string, instanceId?: string): Promise<OnlineLicenseActivationResult>;
  deactivateLicense(licenseKey: string, instanceId: string): Promise<OnlineLicenseDeactivationResult>;
}

