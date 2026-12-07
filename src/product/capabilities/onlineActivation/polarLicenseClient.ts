import type { OnlineLicenseActivationClient, OnlineLicenseActivationResult, OnlineLicenseDeactivationResult } from "./onlineLicenseClient.js";
import { polarLicenseApi, polarOrganizationId, polarPathfinderBenefitId, polarProBenefitId } from "./polarRuntimeConfig.js";

type Status = OnlineLicenseActivationResult["status"];
type RecordValue = Record<string, unknown>;
type HttpResult = { status: number; body?: unknown } | { status: 0 };

function record(value: unknown): RecordValue | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as RecordValue : undefined;
}
function identifier(value: unknown): string | undefined {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value : undefined;
}
function result(status: Status, message: string): OnlineLicenseActivationResult {
  return { provider: "polar", status, expiresAt: null, message };
}
const invalid = () => result("invalid", "DVQR could not validate this Polar licence or device activation. Check your key and customer portal.");
const unavailable = () => result("unavailable", "Polar licensing is temporarily unavailable. DVQR will use eligible cached entitlement only.");

export interface PolarLicenseClientOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  now?: () => Date;
}

export class PolarLicenseClient implements OnlineLicenseActivationClient {
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly now: () => Date;

  constructor(options: PolarLicenseClientOptions = {}) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 10_000;
    this.now = options.now ?? (() => new Date());
  }

  private async post(operation: "activate" | "validate" | "deactivate", body: RecordValue): Promise<HttpResult> {
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(polarLicenseApi + "/" + operation, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json", "Polar-Version": "2026-10" },
        body: JSON.stringify({ ...body, organization_id: polarOrganizationId }),
        redirect: "error",
        signal: abort.signal
      });
      if (response.status === 204) return { status: 204 };
      const payload: unknown = await response.json();
      return { status: response.status, body: payload };
    } catch {
      // Never expose provider response bodies, keys, customer data or network exception text.
      return { status: 0 };
    } finally {
      clearTimeout(timeout);
    }
  }

  private failure(response: HttpResult): OnlineLicenseActivationResult {
    if (response.status === 404 || response.status === 403 || response.status === 400 || response.status === 422) {
      return invalid();
    }
    return unavailable();
  }

  private mapLicense(raw: unknown, expectedKey: string, instanceId?: string): OnlineLicenseActivationResult {
    const license = record(raw);
    if (!license) return invalid();
    const benefit = identifier(license.benefit_id);
    const id = identifier(license.id);
    if (license.organization_id !== polarOrganizationId || !id || license.key !== expectedKey ||
      (benefit !== polarPathfinderBenefitId && benefit !== polarProBenefitId) ||
      license.status !== "granted" || license.limit_activations !== 3) {
      return invalid();
    }
    const expires = license.expires_at;
    if (expires !== null && (typeof expires !== "string" || !Number.isFinite(Date.parse(expires)))) return invalid();
    const expiresAt = typeof expires === "string" ? new Date(expires) : null;
    if (expiresAt !== null && expiresAt.getTime() <= this.now().getTime()) {
      return result("expired", "Your DVQR Pro licence has expired.");
    }
    return {
      status: "valid", provider: "polar", expiresAt, providerLicenseId: id,
      providerInstanceId: instanceId, providerBenefitId: benefit,
      supporterTags: benefit === polarPathfinderBenefitId ? ["Pathfinder"] : undefined,
      message: "DVQR Pro licence verified."
    };
  }

  async activateLicense(licenseKey: string, instanceName: string): Promise<OnlineLicenseActivationResult> {
    const key = licenseKey.trim();
    const label = instanceName.trim();
    if (!key || !label || label.length > 128) return invalid();

    // Preflight validates identity before allocating a device slot. It never grants Pro on its own.
    const preflight = await this.post("validate", { key, conditions: {} });
    if (preflight.status !== 200) return this.failure(preflight);
    const checked = this.mapLicense("body" in preflight ? preflight.body : undefined, key);
    if (checked.status !== "valid") return checked;

    const response = await this.post("activate", { key, label, conditions: {}, meta: {} });
    if (response.status !== 200 && response.status !== 201) return this.failure(response);
    const activation = record("body" in response ? response.body : undefined);
    const activationId = identifier(activation?.id);
    const mapped = this.mapLicense(activation?.license_key, key, activationId);
    if (!activationId || activation?.license_key_id !== checked.providerLicenseId ||
      mapped.providerLicenseId !== checked.providerLicenseId ||
      mapped.providerBenefitId !== checked.providerBenefitId || mapped.status !== "valid") {
      // If a slot was allocated but cannot be accepted, best-effort release it.
      if (activationId) await this.deactivateLicense(key, activationId);
      return invalid();
    }
    return mapped;
  }

  async validateLicense(licenseKey: string, instanceId?: string): Promise<OnlineLicenseActivationResult> {
    const key = licenseKey.trim();
    if (!key || !identifier(instanceId)) return invalid();
    const response = await this.post("validate", { key, activation_id: instanceId, conditions: {} });
    if (response.status !== 200) return this.failure(response);
    const body = record("body" in response ? response.body : undefined);
    const activation = record(body?.activation);
    if (!activation || activation.id !== instanceId || activation.license_key_id !== body?.id) return invalid();
    return this.mapLicense(body, key, instanceId);
  }

  async deactivateLicense(licenseKey: string, instanceId: string): Promise<OnlineLicenseDeactivationResult> {
    const key = licenseKey.trim();
    if (!key || !identifier(instanceId)) return { deactivated: false, status: "invalid", message: "DVQR requires the existing device activation ID." };
    const response = await this.post("deactivate", { key, activation_id: instanceId });
    if (response.status === 204) return { deactivated: true, status: "valid", message: "DVQR Pro deactivated for this device." };
    const failure = this.failure(response);
    return { deactivated: false, status: failure.status, message: "Polar could not release the device activation. You can manage it in the customer portal." };
  }
}
