import '@testing-library/jest-dom/vitest'
import { vi } from 'vitest'

// The real list changes whenever somebody shares a combo, so the tests have one of their own.
vi.mock('../../combos.json', () => import('./combos.json'))
