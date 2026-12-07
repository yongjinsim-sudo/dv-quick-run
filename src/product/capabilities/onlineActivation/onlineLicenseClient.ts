import type { EntitlementStatus, EntitlementSupporterTag } from "../entitlementTypes.js";

export type OnlineLicenseProvider = "polar" | "lemonSqueezy";

export interface OnlineDeviceRegistration {
  providerLicenseId: string;
  providerInstanceId: string;
  providerBenefitId: string;
}
export type OnlineLicenseFailureReason = "device_limit" | "registration_missing" | "expired" | "inactive";

export interface OnlineLicenseActivationResult {
  failureReason?: OnlineLicenseFailureReason;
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
  activateLicense(licenseKey: string, instanceName: string, registration?: OnlineDeviceRegistration): Promise<OnlineLicenseActivationResult>;
  validateLicense(licenseKey: string, instanceId?: string): Promise<OnlineLicenseActivationResult>;
  deactivateLicense(licenseKey: string, instanceId: string): Promise<OnlineLicenseDeactivationResult>;
}

