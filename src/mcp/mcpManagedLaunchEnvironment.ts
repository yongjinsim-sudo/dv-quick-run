// Shared by both initial discovery and late resolution. Never rely on the
// legacy flag to convey managed entitlement, even if lease storage failed.
export function createManagedMcpLaunchEnvironment(leasePath: string | undefined): Record<string, string> {
  return {
    DVQR_MCP_PRO_ENABLED: "false",
    DVQR_MCP_ENTITLEMENT_MANAGED: "true",
    DVQR_MCP_ENTITLEMENT_LEASE_PATH: leasePath ?? ""
  };
}
