import { expect, test } from 'vitest'

import catalog from '../../catalog.json'
import { modelMark, sourceMark } from '.'

test('every source has its own mark', () => {
  expect(catalog.sources.filter(({ id }) => !sourceMark(id))).toEqual([])
})

test('the maker of a model is found however its source writes the name', () => {
  const qwen = modelMark('freeinference/qwen4-35b-a3b')
  expect(qwen).not.toBeNull()
  expect(modelMark('amd-tokenlab/Qwen4-35B-A3B')).toEqual(qwen)
})
