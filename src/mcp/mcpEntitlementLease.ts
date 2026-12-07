import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const contract = "dvqr-mcp-entitlement-lease-v1";
export const mcpEntitlementLeaseMilliseconds = 45_000;

// The extension owns this transient projection, outside the workspace. It contains
// no licence keys, provider data, user identity, Dataverse content or evidence.
export class McpEntitlementLeasePublisher {
  private readonly directory: string;
  public readonly file: string;
  private disposed = false;

  constructor() {
    this.directory = fs.mkdtempSync(path.join(os.tmpdir(), "dvqr-mcp-entitlement-"));
    this.file = path.join(this.directory, "lease.json");
  }

  publish(proEnabled: boolean, validUntil?: number, now = Date.now()): void {
    if (this.disposed) return;
    const expiresAt = Math.min(now + mcpEntitlementLeaseMilliseconds, validUntil ?? Infinity);
    const pending = this.file + ".tmp";
    try {
      fs.writeFileSync(pending, JSON.stringify({
        contract, proEnabled: proEnabled && expiresAt > now, expiresAt
      }), { encoding: "utf8", mode: 0o600 });
      fs.renameSync(pending, this.file);
    } catch {
      // An unsuccessful publication cannot extend an old lease.
      try { fs.unlinkSync(this.file); } catch { /* The bounded lease still expires. */ }
      try { fs.unlinkSync(pending); } catch { /* Nothing to clean. */ }
    }
  }

  dispose(): void {
    this.disposed = true;
    try { fs.rmSync(this.directory, { recursive: true, force: true }); } catch { /* The lease expires independently. */ }
  }
}

export function readMcpEntitlementLease(file: string | undefined, now = Date.now()): boolean {
  if (!file || !path.isAbsolute(file)) return false;
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.size > 1024) return false;
    const value: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
    const lease = value as Record<string, unknown>;
    return lease.contract === contract && lease.proEnabled === true &&
      typeof lease.expiresAt === "number" && Number.isFinite(lease.expiresAt) &&
      lease.expiresAt > now && lease.expiresAt <= now + mcpEntitlementLeaseMilliseconds;
  } catch {
    return false;
  }
}
