const test = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const jwt = require('jsonwebtoken')
const Reel = require('../src/models/reelModel')
process.env.JWT_SECRET = 'test-secret'
const app = express()
app.use(express.json())
app.use('/reels', require('../src/routes/reelRoutes'))

test('reel creation accepts JSON MP4 URLs and rejects multipart', async () => {
  const original = Reel.create
  Reel.create = async (data) => ({ populate: async () => {}, toObject: () => data })
  const server = app.listen(0)
  try {
    const base = `http://127.0.0.1:${server.address().port}/reels`
    const authorization = `Bearer ${jwt.sign({ id: '507f1f77bcf86cd799439011' }, process.env.JWT_SECRET)}`
    const json = await fetch(base, { method: 'POST', headers: { authorization, 'content-type': 'application/json' }, body: JSON.stringify({ video: 'https://example.com/video.mp4', caption: 'test' }) })
    assert.equal(json.status, 201)
    assert.equal((await json.json()).reel.video, 'https://example.com/video.mp4')
    const form = new FormData()
    form.set('video', 'https://example.com/video.mp4')
    const multipart = await fetch(base, { method: 'POST', headers: { authorization }, body: form })
    assert.equal(multipart.status, 400)
    const invalid = await fetch(base, { method: 'POST', headers: { authorization, 'content-type': 'application/json' }, body: JSON.stringify({ video: '/uploads/test.mp4' }) })
    assert.equal(invalid.status, 400)
  } finally { Reel.create = original; server.close() }
})
