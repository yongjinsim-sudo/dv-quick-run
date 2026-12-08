# DV Quick Run — Open-Core Model

DV Quick Run follows an open-core model.

The MIT-licensed core preserves foundational operational understanding workflows for Dataverse.

Commercial Pro capabilities focus on operational acceleration workflows such as:

- Cross-Environment Diff
- Timeline Diff
- Runtime Behaviour Drift
- Snapshot Replay
- Report Export Workflows
- Investigation Handoff Export
- future collaboration and persistence workflows

The public repository intentionally excludes proprietary Pro implementation modules.

## Repository Structure

```text
/src/core
MIT licensed open-core functionality

/src/pro
Private proprietary acceleration modules
Not included in the public repository or MIT grant
```

## Commercial Philosophy

DV Quick Run preserves the principle:

```text
Understanding remains accessible.
Acceleration may be premium.
```

The Free experience focuses on foundational operational understanding and explainability.

Commercial Pro capabilities focus on workflow acceleration, replay continuity, comparison workflows, reporting workflows, and future collaboration acceleration.

## Important Boundary

Only the public MIT-licensed core is covered by the root LICENSE file.

Any proprietary Pro implementation modules, if distributed separately by DV ForgeLab, are governed by their own commercial licensing terms and are not included in the MIT grant.


## Developer Entitlement Commands

Internal entitlement seed/cache commands are development-only and are hidden from the production Command Palette.

Production users should only see public licensing commands such as activation, offline license import, deactivation, and status inspection.

## Commercial Entitlement Boundary (v1.0.2 development contract)

Payment providers establish commercial validity; DVQR resolves entitlement and enforces the existing capability contract. A provider key prefix, customer portal state, stored device registration, model instruction or MCP tool listing is not itself a grant of Pro capability.

New Polar online licences are verified using public customer-facing licensing endpoints, pinned to API version 2026-10. Existing compatible Lemon Squeezy activations retain their transitional provider route. No merchant access token is distributed. Online entitlement is bounded by provider verification and its applicable expiry/lease; definitive denial withdraws cached Pro. Device recovery metadata is separate from entitlement and may only be reused after provider verification.

Signed offline licences remain independently verifiable with their existing signature contract and original expiry. Polar activation limits and online verification deadlines do not apply to offline grants.

Extension-managed MCP consumes a short-lived local entitlement projection, not a new licensing authority. Pro-only capability checks are dynamic and fail closed when the managed lease is absent, malformed or expired. Free/Pro differences remain commercial capability availability, not stronger evidence authority, expanded Dataverse permissions or relaxed safety boundaries.

The live pricing website and Marketplace release must be coordinated separately; these notes describe the unreleased feature branch.
