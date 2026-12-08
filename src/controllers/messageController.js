const mongoose = require('mongoose')
const Message = require('../models/messageModel')
const User = require('../models/userModel')
const createNotification = require('../utils/createNotification')
const { emitToUser } = require('../socket')
const fields = 'username fullName avatar lastSeen'

async function conversations(req, res) {
  try {
    const me = new mongoose.Types.ObjectId(req.user.id)
    const latest = await Message.aggregate([
      { $match: { $or: [{ from: me }, { to: me }] } },
      { $sort: { createdAt: -1, _id: -1 } },
      { $addFields: { other: { $cond: [{ $eq: ['$from', me] }, '$to', '$from'] } } },
      { $group: { _id: '$other', lastMessage: { $first: '$$ROOT' } } },
      { $sort: { 'lastMessage.createdAt': -1, 'lastMessage._id': -1 } },
    ])
    const users = await User.find({ _id: { $in: latest.map(item => item._id) } }).select(fields).lean()
    const byId = new Map(users.map(user => [String(user._id), user]))
    res.json({ conversations: latest.filter(item => byId.has(String(item._id))).map(item => ({ user: byId.get(String(item._id)), lastMessage: item.lastMessage })) })
  } catch (e) { console.error(e); res.status(500).json({ message: 'Serverda xatolik' }) }
}

async function history(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ message: 'User ID noto\'g\'ri' })
    if (!await User.exists({ _id: req.params.userId })) return res.status(404).json({ message: 'User topilmadi' })
    const changed = await Message.updateMany({ from: req.params.userId, to: req.user.id, read: false }, { $set: { read: true } })
    if (changed.modifiedCount) emitToUser(req.params.userId, 'messages:read', { userId: req.user.id })
    const messages = await Message.find({ $or: [{ from: req.user.id, to: req.params.userId }, { from: req.params.userId, to: req.user.id }] }).sort({ createdAt: 1, _id: 1 })
    res.json({ messages })
  } catch (e) { console.error(e); res.status(500).json({ message: 'Serverda xatolik' }) }
}

async function send(req, res) {
  try {
    const { userId } = req.params
    if (!mongoose.isValidObjectId(userId)) return res.status(400).json({ message: 'User ID noto\'g\'ri' })
    if (String(userId) === String(req.user.id)) return res.status(400).json({ message: 'O\'zingizga xabar yubora olmaysiz' })
    const kind = req.body?.kind === 'gif' ? 'gif' : 'text'
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
    const mediaUrl = typeof req.body?.mediaUrl === 'string' ? req.body.mediaUrl.trim() : ''
    if (kind === 'text' && (!text || text.length > 5000)) return res.status(400).json({ message: 'Xabar 1 dan 5000 belgigacha bo\'lishi kerak' })
    if (kind === 'gif' && (!mediaUrl || mediaUrl.length > 2000)) return res.status(400).json({ message: 'GIF havolasini kiriting' })
    if (!await User.exists({ _id: userId })) return res.status(404).json({ message: 'User topilmadi' })
    const message = await Message.create({ from: req.user.id, to: userId, text, kind, mediaUrl })
    emitToUser(userId, 'message:new', message)
    emitToUser(req.user.id, 'message:new', message)
    try { await createNotification(userId, req.user.id, 'message') } catch (error) { console.error('Bildirishnoma yaratilmadi:', error) }
    res.status(201).json({ message })
  } catch (e) { console.error(e); res.status(500).json({ message: 'Serverda xatolik' }) }
}

async function edit(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.messageId)) return res.status(400).json({ message: 'Xabar ID noto\'g\'ri' })
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
    if (!text || text.length > 5000) return res.status(400).json({ message: 'Xabar 1 dan 5000 belgigacha bo\'lishi kerak' })
    const message = await Message.findOne({ _id: req.params.messageId, from: req.user.id })
    if (!message) return res.status(404).json({ message: 'Xabar topilmadi' })
    if (message.deleted || message.kind !== 'text') return res.status(400).json({ message: 'Bu xabarni tahrirlab bo\'lmaydi' })
    message.text = text
    message.edited = true
    await message.save()
    emitToUser(message.to, 'message:updated', message)
    emitToUser(message.from, 'message:updated', message)
    res.json({ message })
  } catch (e) { console.error(e); res.status(500).json({ message: 'Serverda xatolik' }) }
}

async function remove(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.messageId)) return res.status(400).json({ message: 'Xabar ID noto\'g\'ri' })
    const message = await Message.findOne({ _id: req.params.messageId, from: req.user.id })
    if (!message) return res.status(404).json({ message: 'Xabar topilmadi' })
    message.text = ''
    message.mediaUrl = ''
    message.deleted = true
    await message.save()
    emitToUser(message.to, 'message:updated', message)
    emitToUser(message.from, 'message:updated', message)
    res.json({ message })
  } catch (e) { console.error(e); res.status(500).json({ message: 'Serverda xatolik' }) }
}

module.exports = { conversations, history, send, edit, remove }
