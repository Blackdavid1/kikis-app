/**
 * Issue #5: custom Soroban RPC URL and timeout configuration.
 *
 * Verifies that a developer-supplied `rpcUrl` is forwarded through
 * `MppChargeClient` to `stellar.charge` (which builds the Soroban RPC server
 * used for charge simulation / submission), and that omitting it retains the
 * public-default behaviour.
 *
 * Run with: pnpm --filter @kikis-app/kikis-app test
 */

import assert from 'node:assert/strict'
import { describe, it, mock } from 'node:test'
import { Keypair } from '@stellar/stellar-sdk'
import type { KikisAppManifest } from '../../types.js'

let lastChargeOptions: Record<string, unknown> | undefined
let chargeFactoryCalls = 0

const fakeMppx = {
  fetch: async (): Promise<Response> =>
    new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
  rawFetch: async (): Promise<Response> =>
    new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
}

mock.module('mppx/client', {
  namedExports: {
    Mppx: {
      create: () => fakeMppx,
    },
  },
})

mock.module('@stellar/mpp/charge/client', {
  namedExports: {
    stellar: {
      charge: (opts: Record<string, unknown>) => {
        chargeFactoryCalls += 1
        lastChargeOptions = opts
        return { name: 'stellar/charge', intent: 'charge', onProgress: opts['onProgress'] }
      },
    },
  },
})

const { MppChargeClient } = await import('../MppChargeClient.js')

const PAYEE = Keypair.random()

const manifest: KikisAppManifest = {
  'kikis-app': '1.0',
  name: 'RPC Config Test',
  description: 'Verify custom RPC URL is forwarded to stellar.charge',
  modes: ['mpp-charge'],
  network: 'testnet',
  asset: 'USDC',
  asset_contract: 'CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA',
  payee: PAYEE.publicKey(),
  pricing: { 'mpp-charge': { amount: '0.001', per: 'request' } },
  endpoints: {},
  tags: ['test'],
}

describe('MppChargeClient — RPC config (#5)', () => {
  it('forwards a custom rpcUrl to stellar.charge', async () => {
    lastChargeOptions = undefined
    chargeFactoryCalls = 0
    const client = new MppChargeClient(Keypair.random(), 'testnet', undefined, {
      rpcUrl: 'https://custom-soroban-rpc.myorg.internal',
    })
    await client.pay('https://provider.test/price', manifest)
    assert.equal(chargeFactoryCalls, 1, 'stellar.charge factory should be invoked exactly once')
    assert.equal(lastChargeOptions?.rpcUrl, 'https://custom-soroban-rpc.myorg.internal')
  })

  it('omits rpcUrl when not configured (public default retained)', async () => {
    lastChargeOptions = undefined
    chargeFactoryCalls = 0
    const client = new MppChargeClient(Keypair.random(), 'testnet')
    await client.pay('https://provider.test/price', manifest)
    assert.equal(chargeFactoryCalls, 1, 'stellar.charge factory should be invoked exactly once')
    assert.notEqual(lastChargeOptions, undefined, 'stellar.charge factory should have received options')
    assert.equal(lastChargeOptions?.rpcUrl, undefined)
  })

  it('negative fixture: assertion fails when the charge factory is never called', async () => {
    // Simulates a test-only fixture where the factory is omitted: no call is
    // recorded, so the call-count assertion must fail.
    lastChargeOptions = undefined
    chargeFactoryCalls = 0
    assert.throws(
      () => {
        assert.equal(chargeFactoryCalls, 1, 'stellar.charge factory should be invoked exactly once')
        assert.equal(lastChargeOptions?.rpcUrl, undefined)
      },
      /stellar\.charge factory should be invoked exactly once/,
    )
  })
})