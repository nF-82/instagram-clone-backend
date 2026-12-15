const { Server } = require('socket.io')
const jwt = require('jsonwebtoken')
const mongoose = require('mongoose')
const User = require('./models/userModel')
let io
const onlineUsers = new Map()

function setupSocket(server) {
  io = new Server(server, { cors: { origin: process.env.CLIENT_ORIGIN || '*' }, transports: ['websocket'] })
  io.use(async (socket, next) => {
    try {
      const decoded = jwt.verify(socket.handshake.auth?.token, process.env.JWT_SECRET)
      const id = decoded.id ?? decoded.userId
      if (typeof id !== 'string' || !mongoose.isObjectIdOrHexString(id)) throw new Error('Invalid user')
      if (!await User.exists({ _id: id })) throw new Error('User not found')
      socket.data.userId = id.toLowerCase()
      next()
    } catch { next(new Error('Token noto\'g\'ri yoki muddati tugagan')) }
  })
  io.on('connection', socket => {
    const userId = socket.data.userId
    socket.join(`user:${userId}`)
    const connections = onlineUsers.get(userId) || 0
    onlineUsers.set(userId, connections + 1)
    socket.emit('presence:state', [...onlineUsers.keys()].map(userId => ({ userId })))
    if (connections === 0) io.emit('presence:update', { userId, online: true })

    socket.emit('chat:ready', { multipart: true })
    socket.on('message:send', async (payload, ack) => {
      if (typeof ack !== 'function') return
      if (typeof payload?.to !== 'string' || typeof payload.clientId !== 'string') {
        return ack({ status: 400, message: 'Xabar ma’lumotlari noto‘g‘ri' })
      }
      const { sendMessage } = require('./controllers/messageController')
      const { to, text, replyTo, clientId } = payload
      ack(await sendMessage(userId, to, { kind: 'text', text, replyTo, clientId }))
    })

    socket.on('typing', payload => {
      const to = typeof payload?.to === 'string' ? payload.to : ''
      if (!mongoose.isValidObjectId(to) || to === userId || typeof payload?.isTyping !== 'boolean') return
      emitToUser(to, 'typing', { from: userId, isTyping: payload.isTyping })
    })

    const expiresAt = jwt.decode(socket.handshake.auth.token)?.exp
    if (expiresAt) {
      const remaining = Math.max(0, expiresAt * 1000 - Date.now())
      const timer = setTimeout(() => socket.disconnect(true), Math.min(remaining, 2147483647))
      socket.on('disconnect', () => clearTimeout(timer))
    }
    socket.on('disconnect', () => {
      const remaining = (onlineUsers.get(userId) || 1) - 1
      if (remaining > 0) onlineUsers.set(userId, remaining)
      else {
        onlineUsers.delete(userId)
        const lastSeen = new Date()
        User.findByIdAndUpdate(userId, { lastSeen }).catch(error => console.error('Last seen saqlanmadi:', error.message))
        io.emit('presence:update', { userId, online: false, lastSeen })
      }
    })
  })
  return io
}
function emitToUser(userId, event, payload) { if (io) io.to(`user:${userId}`).emit(event, payload) }
module.exports = { setupSocket, emitToUser }
