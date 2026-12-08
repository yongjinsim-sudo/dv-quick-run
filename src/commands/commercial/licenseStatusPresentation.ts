import type { CapabilityManifest } from "../../product/capabilities/capabilityManifest.js";
import { getCapabilityDefinition } from "../../product/capabilities/capabilityRegistry.js";
import { formatEntitlementSupporterTag, type EntitlementContext } from "../../product/capabilities/entitlementTypes.js";

export interface LicenseStatusRow {
  label: string;
  description?: string;
  action?: "portal" | "capabilities";
}
export interface LicenseStatusPresentation {
  rows: LicenseStatusRow[];
  capabilities: { label: string; detail: string }[];
}

// Display only: canonical timestamps and entitlement deadlines remain UTC.
export function formatLicenseLocalDate(value: string | null | undefined, timeZone?: string): string {
  if (value == null) return "Not specified";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Not specified";
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric", month: "short", day: "numeric", hour: "numeric",
    minute: "2-digit", second: "2-digit", timeZoneName: "short", timeZone
  }).format(date);
}

export function createLicenseStatusPresentation(
  entitlement: EntitlementContext, manifest: CapabilityManifest, timeZone?: string
): LicenseStatusPresentation {
  const format = (value: string | null | undefined) => formatLicenseLocalDate(value, timeZone);
  const state = entitlement.status ?? "valid";
  const source = entitlement.source === "online" ? "Online" :
    entitlement.source === "offline" ? "Offline" :
    entitlement.source === "manual" ? "Manual" : "Configuration";
  const provider = entitlement.provider === "polar" ? "Polar" :
    entitlement.provider === "lemonSqueezy" ? "Lemon Squeezy" : undefined;
  const capabilities = manifest.grants.filter(grant => grant.enabled).map(grant => {
    const definition = getCapabilityDefinition(grant.capabilityId);
    return { label: definition.title, detail: definition.description };
  });
  const rows: LicenseStatusRow[] = [
    { label: entitlement.plan === "pro" ? "DVQR PRO" : "DVQR FREE",
      description: state === "stale" ? "Stale · Within verification grace period" :
        state === "expired" ? "Expired · Pro not active" : state.charAt(0).toUpperCase() + state.slice(1) },
    { label: "Licence source", description: provider ? source + " · " + provider : source }
  ];
  if (entitlement.provider === "polar" || entitlement.plan === "free") {
    rows.push({ label: "$(link-external) Open Polar Customer Portal", action: "portal" });
  }
  if (entitlement.plan === "pro") {
    if (entitlement.source === "online" && entitlement.expiresAt === null) {
      rows.push({ label: "Subscription", description: state === "stale" ? "Previously verified · Grace period" : "Provider-verified · No fixed licence expiry" });
    } else if (entitlement.expiresAt === null) {
      rows.push({ label: "Licence expiry", description: "No fixed expiry" });
    } else {
      rows.push({ label: "Licence expiry", description: format(entitlement.expiresAt) });
    }
  } else if (entitlement.expiresAt != null) {
    rows.push({ label: "Licence expiry", description: format(entitlement.expiresAt) });
  }
  if (entitlement.lastVerifiedAt !== undefined) rows.push({ label: "Last verified", description: format(entitlement.lastVerifiedAt) });
  if (entitlement.refreshDueAt !== undefined) rows.push({ label: "Refresh due", description: format(entitlement.refreshDueAt) });
  if (entitlement.graceExpiresAt !== undefined) rows.push({ label: "Grace until", description: format(entitlement.graceExpiresAt) });
  if (entitlement.supporterTags?.length) {
    rows.push({ label: entitlement.plan === "pro" ? "Supporter" : "Previous supporter", description: entitlement.supporterTags.map(formatEntitlementSupporterTag).join(", ") });
  }
  rows.push({ label: "$(list-unordered) View enabled capabilities", description: String(capabilities.length) + " registered capabilities", action: "capabilities" });
  return { rows, capabilities };
}
