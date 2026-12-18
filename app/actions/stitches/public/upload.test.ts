import assert from 'node:assert/strict'
import { test } from 'node:test'
import { uploadPollDelay } from './upload.ts'

test('automatic status checks slow down but continue past the old 40-check limit', () => {
  assert.equal(uploadPollDelay(0), 6_000)
  assert.equal(uploadPollDelay(19), 6_000)
  assert.equal(uploadPollDelay(20), 15_000)
  assert.equal(uploadPollDelay(39), 15_000)
  assert.equal(uploadPollDelay(40), 60_000)
  assert.equal(uploadPollDelay(60), 300_000)
  assert.equal(uploadPollDelay(100), 300_000)
})
