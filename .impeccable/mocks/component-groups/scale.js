/* Mock data: the same project at three sizes of component list. Not part of Rekall. */
const GROUPS = {
  few: [
    ['services', ['payments-api', 'ledger-worker', 'alert-relay']]
  ],
  many: [
    ['services', ['payments-api', 'ledger-worker', 'alert-relay', 'notifier', 'invoicing', 'refunds', 'reconciler']],
    ['libs', ['money', 'ids', 'clock', 'retry', 'tracing']],
    ['apps', ['web', 'admin', 'docs']],
    ['infra', ['terraform', 'helm-charts', 'grafana']],
    ['tools', ['migrate', 'seed-data']],
    ['ops', ['runbook-bot']],
    ['.', ['workspace']]
  ],
  monorepo: [
    ['services', ['payments-api', 'ledger-worker', 'alert-relay', 'notifier', 'invoicing', 'refunds', 'reconciler', 'fraud-score', 'webhook-gateway', 'tax-engine', 'statements', 'payouts', 'disputes', 'kyc', 'rates']],
    ['libs/core', ['money', 'ids', 'clock', 'retry', 'tracing', 'config', 'errors']],
    ['libs/data', ['pg-pool', 'event-schema', 'outbox', 'cache', 'migrations']],
    ['apps', ['web', 'admin', 'docs', 'status-page']],
    ['apps/mobile', ['ios', 'android']],
    ['infra', ['terraform', 'helm-charts', 'grafana', 'vault', 'dns']],
    ['tools', ['migrate', 'seed-data', 'load-test', 'codegen']],
    ['e2e', ['checkout-flow', 'refund-flow', 'payout-flow']],
    ['ops', ['runbook-bot']],
    ['.', ['workspace']]
  ]
}

const VERBS = ['Takes', 'Settles', 'Forwards', 'Reads', 'Writes', 'Schedules', 'Signs', 'Prices']
const LEAD = {
  'payments-api': ['HTTP API that takes and settles payments.', '## What it does\nAccepts a payment, asks the acquirer, stores the result and publishes `payment.settled`.\n\n## Entry points\n| Route | Does |\n|---|---|\n| `POST /payments` | takes a payment |\n| `GET /metrics` | Prometheus metrics |'],
  'ledger-worker': ['Writes settled payments to the ledger.', '## What it does\nReads `payment.settled` and writes one ledger line per payment. A redelivered event is ignored by its payment id.'],
  'alert-relay': ['Forwards Grafana alerts to the on-call phone.', '## What it does\nReceives a Grafana webhook and calls the on-call phone after 10 minutes of a firing rule.']
}

function componentsOf(scale) {
  let position = 0
  return GROUPS[scale].flatMap(([parent, names]) => names.map((name) => {
    const lead = LEAD[name]
    return {
      id: name,
      name,
      folder: parent === '.' ? '.' : `${parent}/${name}`,
      summary: lead ? lead[0] : `${VERBS[position++ % VERBS.length]} what ${name} is for in Vega.`,
      description: lead ? lead[1] : `## What it does\n${name} lives in \`${parent}\`.`
    }
  }))
}
