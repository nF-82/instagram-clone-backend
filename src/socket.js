const { Server } = require('socket.io')
const jwt = require('jsonwebtoken')
const mongoose = require('mongoose')
let io
function setupSocket(server) {
  io = new Server(server, { cors: { origin: process.env.CLIENT_ORIGIN || '*' }, transports: ['websocket'] })
  io.use((socket, next) => {
    try {
      const decoded = jwt.verify(socket.handshake.auth?.token, process.env.JWT_SECRET)
      if (!mongoose.isValidObjectId(decoded.id)) throw new Error('Invalid user')
      socket.data.userId = String(decoded.id)
      next()
    } catch { next(new Error('Token noto\'g\'ri yoki muddati tugagan')) }
  })
  io.on('connection', socket => {
    socket.join(`user:${socket.data.userId}`)
    const expiresAt = jwt.decode(socket.handshake.auth.token)?.exp
    if (expiresAt) {
      const remaining = Math.max(0, expiresAt * 1000 - Date.now())
      const timer = setTimeout(() => socket.disconnect(true), Math.min(remaining, 2147483647))
      socket.on('disconnect', () => clearTimeout(timer))
    }
  })
  return io
}
function emitToUser(userId, event, payload) { if (io) io.to(`user:${userId}`).emit(event, payload) }
module.exports = { setupSocket, emitToUser }
