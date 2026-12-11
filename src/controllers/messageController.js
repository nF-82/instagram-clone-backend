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
    const messages = await Message.find({ $or: [{ from: req.user.id, to: req.params.userId }, { from: req.params.userId, to: req.user.id }] })
      .populate('replyTo', 'text kind mediaUrl from deleted')
      .sort({ createdAt: 1, _id: 1 })
    res.json({ messages })
  } catch (e) { console.error(e); res.status(500).json({ message: 'Serverda xatolik' }) }
}

async function send(req, res) {
  try {
    const { userId } = req.params
    if (!mongoose.isValidObjectId(userId)) return res.status(400).json({ message: 'User ID noto\'g\'ri' })
    if (String(userId) === String(req.user.id)) return res.status(400).json({ message: 'O\'zingizga xabar yubora olmaysiz' })
    const allowedKinds = ['text', 'gif', 'image', 'video', 'audio']
    const kind = allowedKinds.includes(req.body?.kind) ? req.body.kind : 'text'
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
    const mediaUrl = typeof req.body?.mediaUrl === 'string' ? req.body.mediaUrl.trim() : ''
    const replyTo = req.body?.replyTo && mongoose.isValidObjectId(req.body.replyTo) ? req.body.replyTo : null
    if (kind === 'text' && (!text || text.length > 5000)) return res.status(400).json({ message: 'Xabar 1 dan 5000 belgigacha bo\'lishi kerak' })
    if (kind === 'gif' && (!mediaUrl || mediaUrl.length > 2000)) return res.status(400).json({ message: 'GIF havolasini kiriting' })
    if (kind === 'image' || kind === 'video' || kind === 'audio') {
      if (!mediaUrl) return res.status(400).json({ message: 'Media fayl tanlang' })
      const base64Part = mediaUrl.includes(',') ? mediaUrl.split(',')[1] : mediaUrl
      const byteLength = Math.floor((base64Part.length * 3) / 4)
      const maxBytes = kind === 'image' ? 5 * 1024 * 1024 : kind === 'audio' ? 10 * 1024 * 1024 : 30 * 1024 * 1024
      if (byteLength > maxBytes) {
        return res.status(413).json({ message: kind === 'image' ? 'Rasm hajmi 5MB dan oshmasligi kerak' : kind === 'audio' ? 'Audio hajmi 10MB dan oshmasligi kerak' : 'Video hajmi 30MB dan oshmasligi kerak' })
      }
    }
    const recipient = await User.findById(userId).select('blockedUsers')
    if (!recipient) return res.status(404).json({ message: 'User topilmadi' })
    const sender = await User.findById(req.user.id).select('blockedUsers')
    if (sender?.blockedUsers?.some(id => String(id) === String(userId))) return res.status(403).json({ message: 'Siz bu foydalanuvchini bloklagansiz' })
    if (recipient.blockedUsers?.some(id => String(id) === String(req.user.id))) return res.status(403).json({ message: 'Bu foydalanuvchi sizni bloklagan' })
    const message = await Message.create({ from: req.user.id, to: userId, text, kind, mediaUrl, replyTo })
    await message.populate('replyTo', 'text kind mediaUrl from deleted')
    emitToUser(userId, 'message:new', message)
    emitToUser(req.user.id, 'message:new', message)
    res.status(201).json({ message })
    createNotification(userId, req.user.id, 'message').catch(error => console.error('Bildirishnoma yaratilmadi:', error))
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

async function markRead(req, res) {
  try {
    const { userId } = req.params
    if (!mongoose.isValidObjectId(userId)) return res.status(400).json({ message: 'User ID noto\'g\'ri' })
    const changed = await Message.updateMany({ from: userId, to: req.user.id, read: false }, { $set: { read: true } })
    if (changed.modifiedCount) emitToUser(userId, 'messages:read', { userId: req.user.id })
    res.json({ modifiedCount: changed.modifiedCount })
  } catch (e) { console.error(e); res.status(500).json({ message: 'Serverda xatolik' }) }
}

async function react(req, res) {
  try {
    const { messageId } = req.params
    const emoji = typeof req.body?.emoji === 'string' ? req.body.emoji.trim() : ''
    if (!mongoose.isValidObjectId(messageId)) return res.status(400).json({ message: 'Xabar ID noto\'g\'ri' })
    if (!emoji || emoji.length > 16) return res.status(400).json({ message: 'Emoji noto\'g\'ri' })
    const message = await Message.findById(messageId)
    if (!message || message.deleted) return res.status(404).json({ message: 'Xabar topilmadi' })
    const uid = String(req.user.id)
    if (String(message.from) !== uid && String(message.to) !== uid) return res.status(403).json({ message: 'Ruxsat yo\'q' })
    const existingIdx = message.reactions.findIndex(r => String(r.user) === uid && r.emoji === emoji)
    if (existingIdx >= 0) {
      message.reactions.splice(existingIdx, 1)
    } else {
      message.reactions.push({ user: req.user.id, emoji })
    }
    await message.save()
    await message.populate('replyTo', 'text kind mediaUrl from deleted')
    emitToUser(message.from, 'message:updated', message)
    emitToUser(message.to, 'message:updated', message)
    res.json({ message })
  } catch (e) { console.error(e); res.status(500).json({ message: 'Serverda xatolik' }) }
}

async function toggleBlock(req, res) {
  try {
    const { userId } = req.params
    if (!mongoose.isValidObjectId(userId)) return res.status(400).json({ message: 'User ID noto\'g\'ri' })
    if (String(userId) === String(req.user.id)) return res.status(400).json({ message: 'O\'zingizni bloklay olmaysiz' })
    const me = await User.findById(req.user.id).select('blockedUsers')
    if (!me) return res.status(404).json({ message: 'User topilmadi' })
    const idx = me.blockedUsers.findIndex(id => String(id) === String(userId))
    let blocked = false
    if (idx >= 0) {
      me.blockedUsers.splice(idx, 1)
    } else {
      me.blockedUsers.push(userId)
      blocked = true
    }
    await me.save()
    res.json({ blocked, message: blocked ? 'Foydalanuvchi bloklandi' : 'Foydalanuvchi blokdan chiqarildi' })
  } catch (e) { console.error(e); res.status(500).json({ message: 'Serverda xatolik' }) }
}

async function deleteConversation(req, res) {
  try {
    const { userId } = req.params
    if (!mongoose.isValidObjectId(userId)) return res.status(400).json({ message: 'User ID noto\'g\'ri' })
    await Message.deleteMany({
      $or: [
        { from: req.user.id, to: userId },
        { from: userId, to: req.user.id },
      ],
    })
    res.json({ message: 'Suhbat o‘chirildi' })
  } catch (e) { console.error(e); res.status(500).json({ message: 'Serverda xatolik' }) }
}

module.exports = { conversations, history, send, edit, remove, markRead, react, toggleBlock, deleteConversation }
