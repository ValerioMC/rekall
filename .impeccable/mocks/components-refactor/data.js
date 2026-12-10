window.MOCK_DATA = (() => {
  const AREAS = [
    {
      id: "area-arch",
      title: "Architecture",
      pages: [
        { id: "p-overview", title: "System overview", edited: "2 days ago", summary: "How requests enter through edge-gateway, fan out over NATS JetStream, and settle in the ledger database.", headings: ["Request path", "Event bus", "Failure boundaries"] },
        { id: "p-data-model", title: "Ledger data model", edited: "4 days ago", summary: "Double-entry tables, idempotency keys, and immutable settlement snapshots.", headings: ["Accounts & postings", "Idempotency", "Partitioning"] },
        { id: "p-auth", title: "Service authentication", edited: "1 week ago", summary: "mTLS between internal services, short-lived OIDC tokens at the gateway, and tenant scopes.", headings: ["Token exchange", "Key rotation", "Local bypass"] },
        { id: "p-events", title: "Domain events contract", edited: "5 days ago", summary: "Envelope schema, subject naming, and backward-compatible schema evolution rules.", headings: ["Subject layout", "Versioning", "Dead-letter policy"] },
        { id: "p-retries", title: "Outbox & retry semantics", edited: "2 weeks ago", summary: "Transactional outbox polling intervals, backoff ceilings, and poison-pill quarantine.", headings: ["Outbox table", "Backoff curve", "Manual replay"] }
      ]
    },
    {
      id: "area-ops",
      title: "Operations",
      pages: [
        { id: "p-deploy", title: "Release & rollback", edited: "Yesterday", changed: true, summary: "Canary weights, automatic error-budget rollback, and migration ordering across clusters.", headings: ["Canary gates", "Schema safety", "Emergency rollback"] },
        { id: "p-incidents", title: "Incident runbook", edited: "3 days ago", summary: "First-ten-minute checklist, severity thresholds, and where to pull traces and slow queries.", headings: ["Triage order", "Dashboards", "Postmortem template"] },
        { id: "p-observability", title: "Metrics & tracing", edited: "6 days ago", summary: "OpenTelemetry collector pipelines, Prometheus naming conventions, and alert routing.", headings: ["Required labels", "Sampling", "Alert silencing"] },
        { id: "p-backups", title: "Backup & restore drills", edited: "3 weeks ago", summary: "Point-in-time recovery targets, quarterly restore checks, and encryption key custody.", headings: ["RPO & RTO", "Restore script", "Verification"] },
        { id: "p-secrets", title: "Secrets & rotation", edited: "1 week ago", summary: "Vault paths per environment, automatic database credential leases, and webhook signing keys.", headings: ["Vault mounts", "Lease renewal", "Emergency revoke"] }
      ]
    },
    {
      id: "area-dev",
      title: "Contributing",
      pages: [
        { id: "p-setup", title: "Local environment", edited: "2 days ago", summary: "Booting Postgres, NATS, and the API gateway in under ninety seconds with seed fixtures.", headings: ["Prerequisites", "One-command boot", "Resetting state"] },
        { id: "p-testing", title: "Testing conventions", edited: "5 days ago", summary: "Unit vs integration boundaries, deterministic clocks, and contract tests against OpenAPI.", headings: ["Test pyramid", "Database fixtures", "CI shards"] },
        { id: "p-migrations", title: "Adding a migration", edited: "1 week ago", summary: "Expand-and-contract steps so zero-downtime deploys never lock hot ledger tables.", headings: ["Expand phase", "Backfill worker", "Contract phase"] },
        { id: "p-pr", title: "Pull requests & reviews", edited: "2 weeks ago", summary: "Commit prefixes, required code owners per folder, and how release notes are generated.", headings: ["Commit style", "Ownership", "Merge queue"] }
      ]
    },
    {
      id: "area-domain",
      title: "Billing & Settlements",
      pages: [
        { id: "p-payouts", title: "Payout schedules", edited: "3 days ago", summary: "Cut-off windows by currency corridor, bank holiday calendars, and batch reconciliation.", headings: ["Cut-off times", "Hold reserves", "Reconciliation"] },
        { id: "p-disputes", title: "Chargebacks & disputes", edited: "1 week ago", summary: "Evidence deadlines, state transitions from card networks, and automated balance holds.", headings: ["Lifecycle", "Evidence bundle", "Accounting entries"] },
        { id: "p-tax", title: "Tax & invoicing rules", edited: "10 days ago", summary: "VAT reverse-charge handling, sequential invoice numbering, and PDF archive retention.", headings: ["Jurisdictions", "Numbering", "Credit notes"] },
        { id: "p-webhooks", title: "Merchant webhooks", edited: "4 days ago", changed: true, summary: "HMAC signatures, delivery retries over 72 hours, and endpoint auto-disable rules.", headings: ["Signing format", "Retry schedule", "Inspector API"] }
      ]
    }
  ];

  const COMPONENTS = [
    // services/ (8)
    { id: "c-edge", name: "edge-gateway", folder: "/Users/valerio/work/vega/services/edge-gateway", edited: "2 hours ago", hasDoc: true, summary: "Public HTTP/gRPC ingress handling TLS termination, OIDC token exchange, rate limits, and request tracing." },
    { id: "c-billing", name: "billing-api", folder: "/Users/valerio/work/vega/services/billing-api", edited: "4 hours ago", hasDoc: true, summary: "Core billing REST service managing subscriptions, metered usage aggregation, and invoice lifecycle." },
    { id: "c-ledger", name: "ledger-core", folder: "/Users/valerio/work/vega/services/ledger-core", edited: "Yesterday", hasDoc: true, summary: "Double-entry accounting engine enforcing balanced postings, idempotency keys, and account locks." },
    { id: "c-payouts", name: "payout-worker", folder: "/Users/valerio/work/vega/services/payout-worker", edited: "2 days ago", hasDoc: true, summary: "Scheduled worker assembling SEPA and ACH settlement batches and polling bank clearing feeds." },
    { id: "c-webhooks", name: "webhook-dispatcher", folder: "/Users/valerio/work/vega/services/webhook-dispatcher", edited: "3 days ago", hasDoc: true, summary: "Signed outbound webhook delivery pool with per-merchant circuit breakers and exponential backoff." },
    { id: "c-disputes", name: "dispute-intake", folder: "/Users/valerio/work/vega/services/dispute-intake", edited: "6 days ago", hasDoc: false, summary: "Consumes card-network chargeback notices, creates balance holds, and tracks merchant evidence deadlines." },
    { id: "c-reconciler", name: "reconciler", folder: "/Users/valerio/work/vega/services/reconciler", edited: "1 week ago", hasDoc: true, summary: "Nightly verifier comparing internal ledger balances against bank statement files and flagging drift." },
    { id: "c-tax", name: "tax-calculator", folder: "/Users/valerio/work/vega/services/tax-calculator", edited: "2 weeks ago", hasDoc: false, summary: "Stateless jurisdiction resolver calculating VAT/GST rates and reverse-charge eligibility for invoices." },

    // packages/ (9)
    { id: "c-proto", name: "vega-proto", folder: "/Users/valerio/work/vega/packages/vega-proto", edited: "Yesterday", hasDoc: true, summary: "Protobuf definitions and generated Rust/TypeScript clients for all internal service RPCs and events." },
    { id: "c-money", name: "money-math", folder: "/Users/valerio/work/vega/packages/money-math", edited: "5 days ago", hasDoc: true, summary: "Exact integer minor-unit currency arithmetic, banker's rounding, and FX conversion helpers." },
    { id: "c-auth-lib", name: "auth-claims", folder: "/Users/valerio/work/vega/packages/auth-claims", edited: "1 week ago", hasDoc: true, summary: "Shared JWT verification, tenant scope guards, and mTLS peer identity extractors." },
    { id: "c-outbox", name: "pg-outbox", folder: "/Users/valerio/work/vega/packages/pg-outbox", edited: "4 days ago", hasDoc: true, summary: "Transactional outbox writer and JetStream publisher library shared by Postgres-backed services." },
    { id: "c-telemetry", name: "otel-kit", folder: "/Users/valerio/work/vega/packages/otel-kit", edited: "2 weeks ago", hasDoc: true, summary: "Standard structured logging, OpenTelemetry span propagation, and Prometheus metric registries." },
    { id: "c-design", name: "ui-primitives", folder: "/Users/valerio/work/vega/packages/ui-primitives", edited: "3 days ago", hasDoc: true, summary: "Accessible table, dialog, popover, and form field primitives shared across merchant and ops consoles." },
    { id: "c-sdk-ts", name: "sdk-typescript", folder: "/Users/valerio/work/vega/packages/sdk-typescript", edited: "6 days ago", hasDoc: true, summary: "Published TypeScript SDK for merchants with typed webhook verification and automatic retries." },
    { id: "c-sdk-go", name: "sdk-go", folder: "/Users/valerio/work/vega/packages/sdk-go", edited: "3 weeks ago", hasDoc: false, summary: "Official Go client generated from the public OpenAPI spec with context-aware pagination iterators." },
    { id: "c-fixtures", name: "test-fixtures", folder: "/Users/valerio/work/vega/packages/test-fixtures", edited: "1 week ago", hasDoc: false, summary: "Deterministic factories for merchants, accounts, postings, and synthetic card-network payloads." },

    // apps/ (4)
    { id: "c-merchant", name: "merchant-console", folder: "/Users/valerio/work/vega/apps/merchant-console", edited: "Yesterday", hasDoc: true, summary: "Customer-facing web app for balances, payouts, webhook logs, API keys, and dispute responses." },
    { id: "c-ops", name: "ops-desk", folder: "/Users/valerio/work/vega/apps/ops-desk", edited: "2 days ago", hasDoc: true, summary: "Internal operations console for ledger inspection, manual payout holds, and risk reviews." },
    { id: "c-docs", name: "developer-docs", folder: "/Users/valerio/work/vega/apps/developer-docs", edited: "5 days ago", hasDoc: true, summary: "Public API reference, interactive webhook playground, and integration guides built with Astro." },
    { id: "c-cli", name: "vega-cli", folder: "/Users/valerio/work/vega/apps/vega-cli", edited: "1 week ago", hasDoc: false, summary: "Developer CLI for local webhook forwarding, test event triggers, and API key management." },

    // infra/ (3)
    { id: "c-tf", name: "terraform-live", folder: "/Users/valerio/work/vega/infra/terraform-live", edited: "4 days ago", hasDoc: true, summary: "Production and staging VPC, RDS, NATS cluster, and IAM definitions across eu-central and us-east." },
    { id: "c-helm", name: "helm-charts", folder: "/Users/valerio/work/vega/infra/helm-charts", edited: "3 days ago", hasDoc: true, summary: "Kubernetes deployment charts, HPA policies, and canary rollout templates for every service." },
    { id: "c-grafana", name: "dashboards-as-code", folder: "/Users/valerio/work/vega/infra/dashboards-as-code", edited: "1 week ago", hasDoc: true, summary: "Jsonnet definitions for Grafana SLO boards and Alertmanager routing rules." },

    // lone folders (2)
    { id: "c-scripts", name: "release-scripts", folder: "/Users/valerio/work/vega/tools/release-scripts", edited: "9 days ago", hasDoc: true, summary: "Version tagging, changelog assembly, and migration dry-run helpers executed in CI." },
    { id: "c-root", name: "vega-workspace", folder: "/Users/valerio/work/vega", edited: "2 weeks ago", hasDoc: true, summary: "Monorepo root configuration: Cargo workspace, pnpm lockfile, Nix dev shell, and top-level Makefile." }
  ];

  const PROJECT_ROOT = "/Users/valerio/work/vega";

  function componentDocHtml(comp) {
    if (!comp.hasDoc) {
      return `
        <p class="doc-lead">${comp.summary}</p>
        <p>Nothing is written about this component beyond its summary. <strong style="color:var(--text)">Scan folder</strong> has a session read <code>${relPath(comp.folder)}</code> and write the full reference page, or switch to Write to describe it yourself.</p>
      `;
    }
    return `
      <p class="doc-lead">${comp.summary}</p>
      <h3 id="sec-responsibilities">Responsibilities &amp; boundaries</h3>
      <p>Owns all domain state inside <code>${relPath(comp.folder)}</code>. External callers communicate strictly through the versioned contract exported by <code>packages/vega-proto</code>; direct database reads from sibling services are prohibited.</p>
      <h3 id="sec-interfaces">Key interfaces</h3>
      <table class="doc-table">
        <thead><tr><th>Entry point</th><th>Protocol</th><th>Notes</th></tr></thead>
        <tbody>
          <tr><td><code>src/server.rs</code></td><td>HTTP / gRPC</td><td>Health checks on <code>/readyz</code>; metrics on <code>:9100/metrics</code></td></tr>
          <tr><td><code>src/worker.rs</code></td><td>NATS JetStream</td><td>Pull consumer with explicit ack and 30s ack-wait</td></tr>
          <tr><td><code>src/config.rs</code></td><td>Environment</td><td>Validated at boot; fails fast on missing credentials</td></tr>
        </tbody>
      </table>
      <h3 id="sec-run">Running &amp; testing locally</h3>
      <p>Start dependencies with <code>make dev-deps</code>, then run scoped tests with <code>cargo test -p ${comp.name}</code>. Integration tests spin up an ephemeral Postgres schema and tear it down automatically.</p>
      <h3 id="sec-changes">Where a change goes</h3>
      <p>Schema additions follow the expand-and-contract checklist in <em>Adding a migration</em>. Wire-format changes start in <code>packages/vega-proto</code> before touching handlers here.</p>
    `;
  }

  function relPath(folder) {
    if (folder === PROJECT_ROOT) return ".";
    if (folder.startsWith(PROJECT_ROOT + "/")) return folder.slice(PROJECT_ROOT.length + 1);
    return folder;
  }

  function parentGroupKey(folder) {
    const rel = relPath(folder);
    if (rel === ".") return ".";
    const idx = rel.lastIndexOf("/");
    return idx < 0 ? "." : rel.slice(0, idx);
  }

  return {
    PROJECT_ROOT,
    AREAS,
    COMPONENTS,
    relPath,
    parentGroupKey,
    componentDocHtml
  };
})();
