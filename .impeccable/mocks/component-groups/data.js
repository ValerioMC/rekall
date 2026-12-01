/* In-memory demo data about project vega. Everything here is invented. */
window.seed = () => ({
  areas: [
    { id: 'operations', title: 'Operations' },
    { id: 'development', title: 'Development' }
  ],
  pages: [
    {
      id: 'monitoring', area: 'operations', title: 'Monitoring', edited: '2 days ago', sources: ['VG-12'],
      versions: [
        {
          why: 'Replaced by an accepted rewrite', source: 'VG-12', when: '2 days ago',
          body: `## What is watched
\`payments-api\` exports Prometheus metrics on \`/metrics\`. Prometheus on \`prod-eu\` scrapes it every 15 seconds.

## Change a panel
Edit the panel in the Grafana UI and save it.`,
          entries: [{ id: 'e1', page: 'monitoring', name: 'Payments dashboard', address: 'https://grafana.vega.example/d/payments', env: 'production', note: 'Error rate and latency', connection: 'Grafana', source: 'VG-12' }]
        },
        {
          why: 'Replaced by a session with rekall_project_section', source: 'VG-4', when: '5 weeks ago',
          body: `## What is watched
Nothing yet. Metrics are planned with the next release.`,
          entries: []
        }
      ],
      body: `## What is watched
\`payments-api\` exports Prometheus metrics on \`/metrics\`. Prometheus on \`prod-eu\` scrapes it every 15 seconds.

| Signal | Metric | Pages the on-call when |
|---|---|---|
| Error rate | \`payments_requests_errors_total\` | above 1% for 5 minutes |
| Latency p95 | \`payments_request_seconds\` | above 800 ms for 10 minutes |

## Change a panel
Dashboards are code. Edit \`ops/grafana/payments.json\` and merge: the pipeline applies it. An edit made in the Grafana UI is overwritten by the next release.

## When it pages you
Open the dashboard, then the runbook. A rise in errors right after a release is rolled back first and investigated after: see [[page:Deployment]].`
    },
    {
      id: 'deployment', area: 'operations', title: 'Deployment', edited: '9 days ago', sources: ['VG-4'],
      body: `## How a release goes out
Tag \`v*\` on \`main\`. The pipeline builds the image and rolls \`payments-api\` and \`ledger-worker\` on \`prod-eu\`, one pod at a time.

## Roll back
Undo the last rollout of the service that misbehaves. The previous image stays in the registry for 30 days.`
    },
    {
      id: 'staging', area: 'operations', title: 'Install on staging', edited: '6 weeks ago', sources: ['VG-2'],
      body: `## First install
1. Create the namespace \`payments-staging\`.
2. Apply the manifests in \`ops/k8s/staging\`.
3. Seed the test merchants with \`make seed-staging\`.`
    },
    {
      id: 'setup', area: 'development', title: 'Setup', edited: '3 weeks ago', sources: ['VG-1'],
      body: `## Run it locally
1. \`make up\` starts Postgres and the broker.
2. \`cargo run -p payments-api\` starts the API on port 8080.

## First install on staging
1. Create the namespace \`payments-staging\`.
2. Apply the manifests in \`ops/k8s/staging\`.
3. Seed the test merchants with \`make seed-staging\`.`
    },
    {
      id: 'contributing', area: 'development', title: 'Contributing', edited: '2 hours ago, by you', sources: [],
      body: `## Branches
\`feat/…\` from \`main\`, one pull request per task.

## Reviews
Two approvals for anything under \`ledger-worker\`.`
    }
  ],
  entries: [
    { id: 'e1', page: 'monitoring', name: 'Payments dashboard', address: 'https://grafana.vega.example/d/payments', env: 'production', note: 'Error rate and latency', connection: 'Grafana', source: 'VG-12' },
    { id: 'e2', page: 'monitoring', name: 'Payments alert rules', address: 'https://grafana.vega.example/alerting/list?search=payments', env: 'production', note: 'The rules that page the on-call', connection: 'Grafana', source: 'VG-12' },
    { id: 'e3', page: 'monitoring', name: 'On-call runbook', address: 'docs/runbooks/payments.md', env: '', note: 'What to check when the page fires', connection: '', source: 'VG-12' },
    { id: 'e4', page: 'deployment', name: 'Production cluster', address: 'https://k8s.prod-eu.vega.example', env: 'production', note: 'Namespace payments', connection: 'prod-eu', source: 'VG-4' },
    { id: 'e5', page: 'deployment', name: 'Release pipeline', address: 'https://github.com/acme/vega/actions/workflows/release.yml', env: '', note: 'Runs on every v* tag', connection: 'GitHub', source: 'VG-4' },
    { id: 'e6', page: 'deployment', name: 'Roll back the API', address: 'kubectl rollout undo deploy/payments-api -n payments', env: 'production', note: '', connection: 'prod-eu', source: 'VG-4' },
    { id: 'e7', page: 'staging', name: 'Staging cluster', address: 'https://k8s.staging.vega.example', env: 'staging', note: 'Namespace payments-staging', connection: '', source: 'VG-2' },
    { id: 'e8', page: 'setup', name: 'Local API', address: 'http://localhost:8080', env: 'local', note: 'After make up', connection: '', source: 'VG-1' },
    { id: 'e9', page: 'setup', name: 'Local database', address: 'localhost:5432/payments', env: 'local', note: '', connection: '', source: 'VG-1' }
  ],
  components: [
    {
      id: 'payments-api', name: 'payments-api', folder: 'services/payments-api', summary: 'HTTP API that takes and settles payments.',
      versions: [{ why: 'Replaced by a session with rekall_component', source: 'VG-12', when: '2 days ago', summary: 'HTTP API that takes payments.', description: `## What it does
Accepts a payment, asks the acquirer and stores the result.` }],
      description: `## What it does
Accepts a payment, asks the acquirer, stores the result and publishes \`payment.settled\`.

## Entry points
| Route | Does |
|---|---|
| \`POST /payments\` | takes a payment |
| \`GET /metrics\` | Prometheus metrics |`
    },
    {
      id: 'ledger-worker', name: 'ledger-worker', folder: 'services/ledger-worker', summary: 'Writes settled payments to the ledger.',
      description: `## What it does
Reads \`payment.settled\` and writes one ledger line per payment. A redelivered event is ignored by its payment id.`
    }
  ],
  changes: [
    {
      id: 'c1', subject: 'page', action: 'add', title: 'Alerting', area: 'operations', sources: ['VG-30'], age: '20 minutes ago',
      reason: 'VG-30 added latency alerts, and no page says how an alert reaches a person.',
      after: `## How an alert reaches you
Grafana evaluates the rules every minute and posts to the \`#payments-oncall\` channel. A rule still firing after 10 minutes calls the on-call phone.

## Silence a rule
Silence it in Grafana for at most 4 hours, and write why in the channel.`
    },
    {
      id: 'c2', subject: 'entry', action: 'add', title: 'Latency alert rules', needs: 'c1', sources: ['VG-30'], age: '20 minutes ago',
      reason: 'The new rules live in their own Grafana folder.',
      entry: { page: 'Alerting', name: 'Latency alert rules', address: 'https://grafana.vega.example/alerting/payments-latency', env: 'production', note: 'p95 above 800 ms', connection: 'Grafana' }
    },
    {
      id: 'c3', subject: 'page', action: 'rewrite', title: 'Setup', page: 'setup', sources: ['VG-30'], age: '20 minutes ago',
      reason: 'Staging is already deployed, so the first-install steps are done. Local metrics were missing.',
      after: `## Run it locally
1. \`make up\` starts Postgres and the broker.
2. \`cargo run -p payments-api\` starts the API on port 8080.

Metrics are on \`localhost:8080/metrics\`. What they mean is in [[page:Monitoring]].`
    },
    {
      id: 'c4', subject: 'page', action: 'rewrite', title: 'Contributing', page: 'contributing', sources: ['VG-30'], age: '3 hours ago', stale: true,
      reason: 'A pull request now has to pass make check before it is opened.',
      before: `## Branches
\`feat/…\` from \`main\`, one pull request per task.`,
      after: `## Branches
\`feat/…\` or \`fix/…\` from \`main\`, one pull request per task.
Run \`make check\` before opening it.`
    },
    {
      id: 'c5', subject: 'page', action: 'remove', title: 'Install on staging', page: 'staging', sources: ['VG-2'], age: 'yesterday', via: 'Restructure',
      reason: 'Staging has been running since 12 October. Nobody installs it from scratch again.'
    },
    {
      id: 'c6', subject: 'component', action: 'add', title: 'alert-relay', sources: ['VG-30'], age: '25 minutes ago',
      reason: 'Written by a session with rekall_component.',
      component: { name: 'alert-relay', folder: 'services/alert-relay', summary: 'Forwards Grafana alerts to the on-call phone.', description: `## What it does
Receives the Grafana webhook and calls the phone of whoever is on call.` }
    }
  ],
  history: [
    { id: 'h1', label: 'New page', title: 'Monitoring', source: 'VG-12', state: 'Accepted', when: '2 days ago' },
    { id: 'h2', label: 'New entry', title: 'Payments dashboard', source: 'VG-12', state: 'Accepted', when: '2 days ago' },
    { id: 'h3', label: 'Rewrite page', title: 'Deployment', source: 'VG-12', state: 'Rejected', when: '2 days ago' }
  ],
  claims: 1,
  coverage: { read: 20, total: 40 }
})
