const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const { MongoMemoryServer } = require('mongodb-memory-server')
const { io } = require('socket.io-client')
const jwt = require('jsonwebtoken')
const mongoose = require('mongoose')

test('chat and notification HTTP and WebSocket isolation', { timeout: 180000 }, async t => {
  const mongo = await MongoMemoryServer.create({ instance: { dbName: 'chat_test_disposable' } })
  t.after(() => mongo.stop())
  await mongoose.connect(mongo.getUri())
  t.after(() => mongoose.disconnect())
  const User = require('../src/models/userModel')
  const [alice, bob, outsider] = await User.create(['alice', 'bob', 'outsider'].map(username => ({ username, fullName: username, email: `${username}@example.test`, password: 'test-hash' })))
  const secret = 'synthetic-test-secret'
  const token = user => jwt.sign({ userId: String(user._id) }, secret, { expiresIn: '5m' })
  const server = spawn(process.execPath, ['src/index.js'], { cwd: process.cwd(), env: { ...process.env, PORT: '0', MONGO_URI: mongo.getUri(), JWT_SECRET: secret } })
  t.after(() => server.kill())
  const port = await new Promise((resolve, reject) => {
    let output = ''
    const timer = setTimeout(() => reject(new Error('Test server did not start')), 10000)
    server.stdout.on('data', chunk => {
      output += chunk.toString()
      const match = output.match(/Server running on http:\/\/localhost:(\d+)/)
      if (match) { clearTimeout(timer); resolve(Number(match[1])) }
    })
    server.once('exit', code => { clearTimeout(timer); reject(new Error(`Test server exited: ${code}`)) })
  })
  const base = `http://127.0.0.1:${port}`
  let ready = false
  for (let n = 0; n < 100 && !ready; n++) {
    try { await fetch(`${base}/messages`); ready = true } catch { await new Promise(resolve => setTimeout(resolve, 100)) }
  }
  assert.equal(ready, true, 'test server started')
  const request = async (path, who, options = {}) => {
    const response = await fetch(`${base}${path}`, { ...options, headers: { ...(who ? { Authorization: `Bearer ${token(who)}` } : {}), 'Content-Type': 'application/json' } })
    return { status: response.status, body: await response.json() }
  }
  const registered = await fetch(`${base}/users/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'registered', fullName: 'Test Registered', email: 'registered@example.test', password: 'test-password' })
  })
  assert.equal(registered.status, 201)
  const account = await registered.json()
  assert.equal(account.user.password, undefined)
  assert.equal(jwt.verify(account.token, secret).userId, account.user._id)
  const loggedIn = await fetch(`${base}/users/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ login: 'registered', password: 'test-password' })
  })
  assert.equal(loggedIn.status, 200)
  const login = await loggedIn.json()
  const authorized = await fetch(`${base}/messages`, { headers: { Authorization: `Bearer ${login.token}` } })
  assert.equal(authorized.status, 200)
  const loginSocket = await new Promise((resolve, reject) => {
    const socket = io(base, { transports: ['websocket'], auth: { token: login.token }, reconnection: false, timeout: 3000 })
    socket.once('connect', () => resolve(socket)); socket.once('connect_error', reject)
  })
  loginSocket.disconnect()
  const connect = who => new Promise((resolve, reject) => {
    const socket = io(base, { transports: ['websocket'], auth: { token: who ? token(who) : 'bad-token' }, reconnection: false, timeout: 3000 })
    socket.once('connect', () => resolve(socket)); socket.once('connect_error', reject)
  })
  await assert.rejects(connect(null))
  const expiredToken = jwt.sign({ userId: String(alice._id) }, secret, { expiresIn: -1 })
  await assert.rejects(new Promise((resolve, reject) => {
    const socket = io(base, { transports: ['websocket'], auth: { token: expiredToken }, reconnection: false, timeout: 3000 })
    socket.once('connect', () => { socket.disconnect(); resolve() })
    socket.once('connect_error', reject)
  }))
  const [aliceSocket, bobSocket, outsiderSocket] = await Promise.all([connect(alice), connect(bob), connect(outsider)])
  t.after(() => [aliceSocket, bobSocket, outsiderSocket].forEach(socket => socket.disconnect()))
  let outsideEvents = 0
  outsiderSocket.onAny(event => {
    if (event === 'message:new' || event === 'notification:new') outsideEvents++
  })
  const incoming = new Promise(resolve => bobSocket.once('message:new', resolve))
  const notice = new Promise(resolve => bobSocket.once('notification:new', resolve))
  assert.equal((await request('/messages', null)).status, 401)
  assert.equal((await request('/notifications', null)).status, 401)
  assert.equal((await request('/messages/invalid', alice)).status, 400)
  const missingId = new mongoose.Types.ObjectId()
  assert.equal((await request(`/messages/${missingId}`, alice)).status, 404)
  assert.equal((await request(`/messages/${missingId}/read`, alice, { method: 'PATCH' })).status, 404)
  assert.equal((await request(`/messages/conversation/${missingId}`, alice, { method: 'DELETE' })).status, 404)
  assert.equal((await request(`/messages/${missingId}`, alice, { method: 'POST', body: JSON.stringify({ text: 'hello' }) })).status, 404)
  assert.equal((await request(`/messages/${alice._id}`, alice, { method: 'POST', body: JSON.stringify({ text: 'hello' }) })).status, 400)
  assert.equal((await request(`/messages/${bob._id}`, alice, { method: 'POST', body: JSON.stringify({ text: '   ' }) })).status, 400)
  assert.equal((await request(`/messages/${bob._id}`, alice, { method: 'POST', body: JSON.stringify({ text: 'x'.repeat(5001) }) })).status, 400)
  const sent = await request(`/messages/${bob._id}`, alice, { method: 'POST', body: JSON.stringify({ text: 'Salom Bob' }) })
  assert.equal(sent.status, 201)
  assert.equal((await incoming).text, 'Salom Bob')
  const messageNotice = await notice
  assert.equal(messageNotice.type, 'message')
  assert.equal(String(messageNotice.targetId), sent.body.message._id)
  assert.equal((await request(`/messages/${alice._id}`, bob)).body.messages.length, 1)
  assert.equal((await request(`/messages/${alice._id}`, outsider)).body.messages.length, 0)
  assert.equal((await request('/messages', bob)).body.conversations[0].lastMessage.text, 'Salom Bob')
  assert.equal((await request('/messages', bob)).body.conversations[0].user.password, undefined)
  assert.equal((await request('/notifications', bob)).body.notifications.length, 1)
  assert.equal((await request('/notifications', outsider)).body.notifications.length, 0)
  await request('/notifications/read', outsider, { method: 'PATCH' })
  assert.equal((await request('/notifications', bob)).body.notifications[0].read, false)
  await request('/notifications/read', bob, { method: 'PATCH' })
  assert.equal((await request('/notifications', bob)).body.notifications[0].read, true)
  const Notification = require('../src/models/notificationModel')
  await Notification.create([{ user: bob._id, from: alice._id, type: 'follow' }, { user: bob._id, from: alice._id, type: 'like' }])
  const types = (await request('/notifications', bob)).body.notifications.map(item => item.type)
  assert.ok(types.includes('follow') && types.includes('like') && types.includes('message'))
  bobSocket.disconnect()
  const offline = await request(`/messages/${bob._id}`, alice, { method: 'POST', body: JSON.stringify({ text: 'Qayta ulanish testi' }) })
  assert.equal(offline.status, 201)
  const bobReconnected = await connect(bob)
  t.after(() => bobReconnected.disconnect())
  const history = await request(`/messages/${alice._id}`, bob)
  assert.deepEqual(history.body.messages.map(message => message.text), ['Salom Bob', 'Qayta ulanish testi'])
  await new Promise(resolve => setTimeout(resolve, 150))
  assert.equal(outsideEvents, 0)

  // Main user API regression checks, on this disposable database only.
  await t.test('user API permissions, validation, password update and deletion', async () => {
    assert.equal((await request('/users', alice)).status, 200)
    assert.equal((await request(`/users/${bob._id}`, alice)).status, 200)
    assert.equal((await request(`/users/${bob._id}`, alice, { method: 'PUT', body: JSON.stringify({ fullName: 'Blocked' }) })).status, 403)
    const admin = await User.findByIdAndUpdate(account.user._id, { role: 'admin' }, { returnDocument: 'after' })
    assert.equal((await request('/users/invalid', admin, { method: 'PUT', body: JSON.stringify({ fullName: 'Test' }) })).status, 400)
    assert.equal((await request(`/users/${missingId}`, admin, { method: 'PUT', body: JSON.stringify({ fullName: 'Test' }) })).status, 404)
    assert.equal((await request(`/users/${bob._id}`, admin, { method: 'PUT', body: JSON.stringify({ username: 'alice' }) })).status, 400)
    for (const body of [{}, { role: 'admin' }, { password: '' }, { email: null }]) {
      assert.equal((await request(`/users/${bob._id}`, admin, { method: 'PUT', body: JSON.stringify(body) })).status, 400)
    }
    const updated = await request(`/users/${bob._id}`, admin, { method: 'PUT', body: JSON.stringify({ password: 'changed-password', fullName: 'Bob Updated' }) })
    assert.equal(updated.status, 200)
    assert.equal(updated.body.user.fullName, 'Bob Updated')
    assert.equal(updated.body.user.password, undefined)
    const loginResponse = await fetch(`${base}/users/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'bob', password: 'changed-password' }) })
    assert.equal(loginResponse.status, 200)
    const duplicate = await fetch(`${base}/users/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'bob', fullName: 'Duplicate', email: 'duplicate@example.test', password: 'test-password' }) })
    assert.equal(duplicate.status, 400)
    const removed = await User.create({ username: 'remove_me', fullName: 'Disposable', email: 'remove@example.test', password: 'test-only' })
    assert.equal((await request(`/users/${removed._id}`, admin, { method: 'DELETE' })).status, 200)
    assert.equal((await request('/messages', removed)).status, 401)
    await assert.rejects(connect(removed))
    assert.equal((await request(`/users/${removed._id}`, admin)).status, 404)
  })
  await t.test('message validation, reverse conversation and notification order', async () => {
    for (const body of [{}, { text: 42 }, { text: null }, { text: [] }]) {
      assert.equal((await request(`/messages/${bob._id}`, alice, { method: 'POST', body: JSON.stringify(body) })).status, 400)
    }
    assert.equal((await request('/messages/invalid', alice, { method: 'POST', body: JSON.stringify({ text: 'hi' }) })).status, 400)
    for (const body of [
      { kind: 'unknown', text: 'Salom' },
      { kind: 'image', mediaUrl: 'javascript:alert(1)' },
      { kind: 'video', mediaUrl: 'data:image/png;base64,AAAA' },
      { kind: 'gif', mediaUrl: 'file:///secret.gif' },
      { kind: 'image', mediaUrl: 'https://example.test/image.png', text: 'x'.repeat(5001) },
    ]) assert.equal((await request(`/messages/${bob._id}`, alice, { method: 'POST', body: JSON.stringify(body) })).status, 400)
    assert.equal((await request(`/messages/${alice._id}`, bob, { method: 'POST', body: JSON.stringify({ text: 'Salom', replyTo: 'invalid' }) })).status, 400)
    const privateMessage = await request(`/messages/${alice._id}`, outsider, { method: 'POST', body: JSON.stringify({ text: 'Faqat Alice ko‘radi' }) })
    assert.equal(privateMessage.status, 201)
    const crossConversationReply = await request(`/messages/${alice._id}`, bob, { method: 'POST', body: JSON.stringify({ text: 'Nojo‘ya javob', replyTo: privateMessage.body.message._id }) })
    assert.equal(crossConversationReply.status, 400)
    assert.equal(JSON.stringify(crossConversationReply.body).includes('Faqat Alice ko‘radi'), false)
    const reply = await request(`/messages/${alice._id}`, bob, { method: 'POST', body: JSON.stringify({ text: '  Salom Alice  ', replyTo: sent.body.message._id }) })
    assert.equal(reply.status, 201)
    assert.equal(reply.body.message.text, 'Salom Alice')
    assert.equal(reply.body.message.replyTo.text, 'Salom Bob')
    const editedReply = await request(`/messages/message/${reply.body.message._id}`, bob, { method: 'PATCH', body: JSON.stringify({ text: 'Salom Alice' }) })
    assert.equal(editedReply.status, 200)
    assert.equal(editedReply.body.message.replyTo.text, 'Salom Bob')
    const all = (await request(`/messages/${bob._id}`, alice)).body.messages
    assert.deepEqual(all.map(item => item.text), ['Salom Bob', 'Qayta ulanish testi', 'Salom Alice'])
    assert.equal((await request('/messages', alice)).body.conversations[0].lastMessage.text, 'Salom Alice')
    const notices = (await request('/notifications', bob)).body.notifications
    assert.ok(notices.every((item, i) => !i || new Date(notices[i-1].createdAt) >= new Date(item.createdAt)))
    for (const path of ['/messages', '/notifications', '/users']) {
      const expired = await fetch(`${base}${path}`, { headers: { Authorization: `Bearer ${expiredToken}` } })
      assert.equal(expired.status, 401)
    }
  })

  await t.test('image larger than the default JSON limit reaches the recipient', async () => {
    const mediaUrl = `data:image/png;base64,${Buffer.alloc(120 * 1024, 1).toString('base64')}`
    const received = new Promise(resolve => bobReconnected.once('message:new', resolve))
    const sentImage = await request(`/messages/${bob._id}`, alice, {
      method: 'POST', body: JSON.stringify({ kind: 'image', mediaUrl }),
    })
    assert.equal(sentImage.status, 201)
    assert.equal(sentImage.body.message.mediaUrl, mediaUrl)
    assert.equal((await received).mediaUrl, mediaUrl)
    assert.equal((await request('/messages', bob)).body.conversations[0].lastMessage.mediaUrl, undefined)
    const history = await request(`/messages/${alice._id}`, bob)
    assert.equal(history.status, 200)
    assert.equal(history.body.messages.at(-1).mediaUrl, mediaUrl)
  })

  await t.test('new voice messages are rejected while existing ones remain readable', async () => {
    const audio = { kind: 'audio', mediaUrl: 'data:audio/webm;base64,AAAA' }
    const denied = await request(`/messages/${bob._id}`, alice, { method: 'POST', body: JSON.stringify(audio) })
    assert.equal(denied.status, 400)
    const Message = require('../src/models/messageModel')
    const existing = await Message.create({ from: alice._id, to: bob._id, ...audio })
    const history = await request(`/messages/${alice._id}`, bob)
    assert.equal(history.body.messages.at(-1)._id, String(existing._id))
    assert.equal(history.body.messages.at(-1).mediaUrl, audio.mediaUrl)
  })

  await t.test('recipient block applies to text until the recipient unblocks', async () => {
    const text = { text: 'Salom' }
    assert.equal((await request(`/messages/block/${missingId}`, bob, { method: 'POST' })).status, 404)
    const block = await request(`/messages/block/${alice._id}`, bob, { method: 'POST' })
    assert.equal(block.status, 200)
    assert.equal(block.body.blocked, true)
    assert.ok((await request('/messages', bob)).body.blockedUserIds.includes(String(alice._id)))
    assert.equal((await request('/users', alice)).body.users.find(item => item._id === String(bob._id)).blockedUsers, undefined)
    const denied = await request(`/messages/${bob._id}`, alice, { method: 'POST', body: JSON.stringify(text) })
    assert.equal(denied.status, 403)
    assert.equal(denied.body.message, 'Bu foydalanuvchi sizni bloklagan')
    const unblock = await request(`/messages/block/${alice._id}`, bob, { method: 'POST' })
    assert.equal(unblock.status, 200)
    assert.equal(unblock.body.blocked, false)
    assert.equal((await request('/messages', bob)).body.blockedUserIds.includes(String(alice._id)), false)
    assert.equal((await request(`/messages/${bob._id}`, alice, { method: 'POST', body: JSON.stringify(text) })).status, 201)
  })

  await t.test('deleting a conversation hides only my old messages', async () => {
    const Message = require('../src/models/messageModel')
    const unreadBeforeDeletion = await Message.create({ from: bob._id, to: alice._id, text: 'Yashirilgan o‘qilmagan xabar' })
    const before = await Message.countDocuments({ $or: [{ from: alice._id, to: bob._id }, { from: bob._id, to: alice._id }] })
    assert.ok(before > 0)
    const bobBefore = (await request(`/messages/${alice._id}`, bob)).body.messages.length
    assert.equal((await request(`/messages/conversation/${bob._id}`, alice, { method: 'DELETE' })).status, 200)
    assert.equal((await request(`/messages/${bob._id}`, alice)).body.messages.length, 0)
    assert.equal((await request(`/messages/${bob._id}/read`, alice, { method: 'PATCH' })).body.modifiedCount, 0)
    assert.equal((await Message.findById(unreadBeforeDeletion._id)).read, false)
    assert.equal((await request(`/messages/message/${unreadBeforeDeletion._id}/react`, alice, { method: 'POST', body: JSON.stringify({ emoji: '👍' }) })).status, 404)
    assert.equal((await request(`/messages/message/${sent.body.message._id}`, alice, { method: 'PATCH', body: JSON.stringify({ text: 'Eski' }) })).status, 404)
    assert.equal((await request(`/messages/message/${sent.body.message._id}`, alice, { method: 'DELETE' })).status, 404)
    assert.equal((await request('/messages', alice)).body.conversations.some(item => item.user._id === String(bob._id)), false)
    const bobHistory = (await request(`/messages/${alice._id}`, bob)).body.messages
    assert.equal(bobHistory.length, bobBefore)
    assert.ok(bobHistory.every(item => item.hiddenFor === undefined))
    assert.equal(await Message.countDocuments({ $or: [{ from: alice._id, to: bob._id }, { from: bob._id, to: alice._id }] }), before)
    const fresh = await request(`/messages/${alice._id}`, bob, { method: 'POST', body: JSON.stringify({ text: 'Yangi xabar' }) })
    assert.equal(fresh.status, 201)
    const aliceHistory = await request(`/messages/${bob._id}`, alice)
    assert.deepEqual(aliceHistory.body.messages.map(item => item._id), [fresh.body.message._id])
    const hiddenReply = await request(`/messages/${alice._id}`, bob, { method: 'POST', body: JSON.stringify({ text: 'Eski xabarga javob', replyTo: bobHistory[0]._id }) })
    assert.equal(hiddenReply.status, 400)
    assert.equal((await request(`/messages/${alice._id}`, bob)).body.messages.length, bobBefore + 1)
    assert.equal((await request('/messages', alice)).body.conversations[0].lastMessage._id, fresh.body.message._id)
  })

  await t.test('comment notification stores a post target for the owner only', async () => {
    const createNotification = require('../src/utils/createNotification')
    const postId = new mongoose.Types.ObjectId()
    const comment = await createNotification(bob._id, alice._id, 'comment', postId)
    assert.equal(String(comment.targetId), String(postId))
    const mine = await request('/notifications', bob)
    assert.equal(mine.body.notifications.find(item => item._id === String(comment._id)).targetId, String(postId))
    assert.equal((await request('/notifications', outsider)).body.notifications.some(item => item._id === String(comment._id)), false)
  })

})
