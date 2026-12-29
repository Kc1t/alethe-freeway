import { afterEach, expect, test, vi } from 'vitest'

// @ts-expect-error plain JavaScript, so it runs without a build step
import { pack } from './package.mjs'

afterEach(() => vi.unstubAllEnvs())

test('the package has the same bytes in every time zone', () => {
  const packIn = (zone: string) => {
    vi.stubEnv('TZ', zone)
    return Buffer.from(pack({ 'main.js': new TextEncoder().encode('code') })).toString('hex')
  }
  expect(packIn('Asia/Tokyo')).toBe(packIn('America/Sao_Paulo'))
})
