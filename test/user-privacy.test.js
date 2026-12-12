const { test } = require('node:test')
const assert = require('node:assert/strict')
const mongoose = require('mongoose')
const express = require('express')
const jwt = require('jsonwebtoken')
const bcrypt = require('bcryptjs')
const { MongoMemoryServer } = require('mongodb-memory-server')
const User = require('../src/models/userModel')
const routes = require('../src/routes/userRoutes')

test('user update and private block lists use main authentication', { timeout: 60000 }, async t => {
  const mongo = await MongoMemoryServer.create()
  t.after(() => mongo.stop())
  await mongoose.connect(mongo.getUri())
  t.after(() => mongoose.disconnect())
  await User.init()
  const [alice, bob] = await User.create(['alice', 'bob'].map(username => ({ username, fullName: username, email: `${username}@example.test`, password: 'hash' })))
  alice.blockedUsers.push(bob._id)
  await alice.save()
  process.env.JWT_SECRET = 'test-only-secret'
  const token = jwt.sign({ id: String(alice._id) }, process.env.JWT_SECRET)
  const app = express()
  app.use(express.json())
  app.use('/users', routes)
  const server = app.listen(0, '127.0.0.1')
  t.after(() => new Promise(resolve => server.close(resolve)))
  await new Promise(resolve => server.once('listening', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  const request = async (path, method = 'GET', body) => {
    const response = await fetch(base + path, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) })
    return { status: response.status, body: await response.json() }
  }
  for (const path of ['/users', '/users/search?q=alice']) {
    const result = await request(path)
    assert.equal(result.status, 200)
    assert.ok(result.body.users.every(user => !('blockedUsers' in user) && !('password' in user)))
  }
  assert.equal((await request(`/users/${bob._id}`, 'PUT', { fullName: 'Other' })).status, 403)
  assert.equal((await request('/users/invalid', 'PUT', { fullName: 'Bad' })).status, 400)
  assert.equal((await request(`/users/${alice._id}`, 'PUT', { username: 'bob' })).status, 400)
  const updated = await request(`/users/${alice._id}`, 'PUT', { fullName: 'Alice Updated', password: 'new-password' })
  assert.equal(updated.status, 200)
  assert.equal(updated.body.user.fullName, 'Alice Updated')
  assert.equal(updated.body.user.password, undefined)
  assert.equal(updated.body.user.blockedUsers, undefined)
  assert.equal(await bcrypt.compare('new-password', (await User.findById(alice._id)).password), true)
  assert.equal((await User.findById(alice._id)).blockedUsers.length, 1)
})
