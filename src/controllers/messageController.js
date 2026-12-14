const mongoose = require('mongoose')
const Message = require('../models/messageModel')
const User = require('../models/userModel')
const createNotification = require('../utils/createNotification')
const { emitToUser } = require('../socket')
const fields = 'username fullName avatar lastSeen'
const maxVideoBytes = 10 * 1024 * 1024

function remoteMediaUrl(value) {
  if (value.length > 2000) return false
  try { return ['http:', 'https:'].includes(new URL(value).protocol) } catch { return false }
}

function dataMediaSize(value, kind) {
  const match = /^data:(image|video)\/[a-z0-9.+-]+;base64,([a-z0-9+/]+={0,2})$/i.exec(value)
  if (!match || (kind === 'video' ? match[1].toLowerCase() !== 'video' : match[1].toLowerCase() !== 'image')) return null
  return Math.floor(match[2].length * 3 / 4) - (match[2].endsWith('==') ? 2 : match[2].endsWith('=') ? 1 : 0)
}

function conversationFilter(first, second) {
  return { $or: [{ from: first, to: second }, { from: second, to: first }] }
}

async function populateSharedReply(message) {
  await message.populate('replyTo', 'text kind mediaUrl from to deleted hiddenFor')
  const reply = message.replyTo
  if (reply && (reply.hiddenFor?.length || !(
    (String(reply.from) === String(message.from) && String(reply.to) === String(message.to)) ||
    (String(reply.from) === String(message.to) && String(reply.to) === String(message.from))
  ))) message.replyTo = null
}

function emitVisibleUpdate(message) {
  for (const userId of [message.from, message.to]) {
    if (!message.hiddenFor?.some(hiddenId => String(hiddenId) === String(userId))) {
      emitToUser(userId, 'message:updated', message)
    }
  }
}

async function conversations(req, res) {
  try {
    const me = new mongoose.Types.ObjectId(req.user.id)
    const latest = await Message.aggregate([
      { $match: { $or: [{ from: me }, { to: me }], hiddenFor: { $ne: me } } },
      { $sort: { createdAt: -1, _id: -1 } },
      { $addFields: { other: { $cond: [{ $eq: ['$from', me] }, '$to', '$from'] } } },
      { $group: { _id: '$other', lastMessage: { $first: '$$ROOT' } } },
      { $unset: ['lastMessage.hiddenFor', 'lastMessage.mediaUrl', 'lastMessage.reactions', 'lastMessage.replyTo'] },
      { $sort: { 'lastMessage.createdAt': -1, 'lastMessage._id': -1 } },
    ])
    const users = await User.find({ _id: { $in: latest.map(item => item._id) } }).select(fields).lean()
    const byId = new Map(users.map(user => [String(user._id), user]))
    const blocked = await User.findById(req.user.id).select('blockedUsers')
    res.json({
      conversations: latest.filter(item => byId.has(String(item._id))).map(item => ({ user: byId.get(String(item._id)), lastMessage: item.lastMessage })),
      blockedUserIds: (blocked?.blockedUsers || []).map(String),
    })
  } catch (e) { console.error(e); res.status(500).json({ message: 'Serverda xatolik' }) }
}

async function history(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ message: 'User ID noto\'g\'ri' })
    if (!await User.exists({ _id: req.params.userId })) return res.status(404).json({ message: 'User topilmadi' })
    const changed = await Message.updateMany({ from: req.params.userId, to: req.user.id, read: false, hiddenFor: { $ne: req.user.id } }, { $set: { read: true } })
    if (changed.modifiedCount) emitToUser(req.params.userId, 'messages:read', { userId: req.user.id })
    const messages = await Message.find({ ...conversationFilter(req.user.id, req.params.userId), hiddenFor: { $ne: req.user.id } })
      .select('-hiddenFor')
      .populate({ path: 'replyTo', select: 'text kind mediaUrl from deleted', match: { ...conversationFilter(req.user.id, req.params.userId), hiddenFor: { $ne: req.user.id } } })
      .sort({ createdAt: 1, _id: 1 })
    res.json({ messages })
  } catch (e) { console.error(e); res.status(500).json({ message: 'Serverda xatolik' }) }
}

async function send(req, res) {
  try {
    const { userId } = req.params
    if (!mongoose.isValidObjectId(userId)) return res.status(400).json({ message: 'User ID noto\'g\'ri' })
    if (String(userId) === String(req.user.id)) return res.status(400).json({ message: 'O\'zingizga xabar yubora olmaysiz' })
    if (req.body?.kind === 'audio') return res.status(400).json({ message: 'Ovozli xabar yuborish mavjud emas' })
    const allowedKinds = ['text', 'gif', 'image', 'video']
    if (req.body?.kind && !allowedKinds.includes(req.body.kind)) return res.status(400).json({ message: 'Xabar turi noto‘g‘ri' })
    const kind = allowedKinds.includes(req.body?.kind) ? req.body.kind : 'text'
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
    const mediaUrl = typeof req.body?.mediaUrl === 'string' ? req.body.mediaUrl.trim() : ''
    const replyTo = req.body?.replyTo || null
    if (replyTo && !mongoose.isValidObjectId(replyTo)) return res.status(400).json({ message: 'Javob beriladigan xabar noto‘g‘ri' })
    if (text.length > 5000 || (kind === 'text' && !text)) return res.status(400).json({ message: 'Xabar 1 dan 5000 belgigacha bo\'lishi kerak' })
    if (kind === 'gif' && !remoteMediaUrl(mediaUrl) && dataMediaSize(mediaUrl, 'image') === null) return res.status(400).json({ message: 'GIF havolasini kiriting' })
    if (kind === 'image' || kind === 'video' || kind === 'gif') {
      if (!mediaUrl) return res.status(400).json({ message: 'Media fayl tanlang' })
      const byteLength = dataMediaSize(mediaUrl, kind)
      if (byteLength === null && !remoteMediaUrl(mediaUrl)) return res.status(400).json({ message: 'Media havolasi noto‘g‘ri' })
      const maxBytes = kind === 'video' ? maxVideoBytes : 5 * 1024 * 1024
      if (byteLength !== null && byteLength > maxBytes) {
        return res.status(413).json({ message: kind === 'video' ? 'Video hajmi 10MB dan oshmasligi kerak' : 'Rasm hajmi 5MB dan oshmasligi kerak' })
      }
    }
    const [recipient, sender] = await Promise.all([
      User.findById(userId).select('blockedUsers'),
      User.findById(req.user.id).select('blockedUsers'),
    ])
    if (!recipient) return res.status(404).json({ message: 'User topilmadi' })
    if (sender?.blockedUsers?.some(id => String(id) === String(userId))) return res.status(403).json({ message: 'Siz bu foydalanuvchini bloklagansiz' })
    if (recipient.blockedUsers?.some(id => String(id) === String(req.user.id))) return res.status(403).json({ message: 'Bu foydalanuvchi sizni bloklagan' })
    if (replyTo) {
      const original = await Message.findOne({ _id: replyTo, ...conversationFilter(req.user.id, userId) }).select('hiddenFor deleted')
      if (!original || original.deleted || original.hiddenFor?.length) return res.status(400).json({ message: 'Javob beriladigan xabar mavjud emas' })
    }
    const message = await Message.create({ from: req.user.id, to: userId, text, kind, mediaUrl, replyTo })
    await populateSharedReply(message)
    emitToUser(userId, 'message:new', message)
    emitToUser(req.user.id, 'message:new', message)
    res.status(201).json({ message })
    createNotification(userId, req.user.id, 'message', message._id).catch(error => console.error('Bildirishnoma yaratilmadi:', error))
  } catch (e) { console.error(e); res.status(500).json({ message: 'Serverda xatolik' }) }
}

async function edit(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.messageId)) return res.status(400).json({ message: 'Xabar ID noto\'g\'ri' })
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
    if (!text || text.length > 5000) return res.status(400).json({ message: 'Xabar 1 dan 5000 belgigacha bo\'lishi kerak' })
    const message = await Message.findOne({ _id: req.params.messageId, from: req.user.id, hiddenFor: { $ne: req.user.id } })
    if (!message) return res.status(404).json({ message: 'Xabar topilmadi' })
    if (message.deleted || message.kind !== 'text') return res.status(400).json({ message: 'Bu xabarni tahrirlab bo\'lmaydi' })
    message.text = text
    message.edited = true
    await message.save()
    await populateSharedReply(message)
    emitVisibleUpdate(message)
    res.json({ message })
  } catch (e) { console.error(e); res.status(500).json({ message: 'Serverda xatolik' }) }
}

async function remove(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.messageId)) return res.status(400).json({ message: 'Xabar ID noto\'g\'ri' })
    const message = await Message.findOne({ _id: req.params.messageId, from: req.user.id, hiddenFor: { $ne: req.user.id } })
    if (!message) return res.status(404).json({ message: 'Xabar topilmadi' })
    message.text = ''
    message.mediaUrl = ''
    message.deleted = true
    await message.save()
    emitVisibleUpdate(message)
    res.json({ message })
  } catch (e) { console.error(e); res.status(500).json({ message: 'Serverda xatolik' }) }
}

async function markRead(req, res) {
  try {
    const { userId } = req.params
    if (!mongoose.isValidObjectId(userId)) return res.status(400).json({ message: 'User ID noto\'g\'ri' })
    if (!await User.exists({ _id: userId })) return res.status(404).json({ message: 'User topilmadi' })
    const changed = await Message.updateMany({ from: userId, to: req.user.id, read: false, hiddenFor: { $ne: req.user.id } }, { $set: { read: true } })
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
    const message = await Message.findOne({ _id: messageId, hiddenFor: { $ne: req.user.id } })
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
    await populateSharedReply(message)
    emitVisibleUpdate(message)
    res.json({ message })
  } catch (e) { console.error(e); res.status(500).json({ message: 'Serverda xatolik' }) }
}

async function toggleBlock(req, res) {
  try {
    const { userId } = req.params
    if (!mongoose.isValidObjectId(userId)) return res.status(400).json({ message: 'User ID noto\'g\'ri' })
    if (String(userId) === String(req.user.id)) return res.status(400).json({ message: 'O\'zingizni bloklay olmaysiz' })
    if (!await User.exists({ _id: userId })) return res.status(404).json({ message: 'User topilmadi' })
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
    if (!await User.exists({ _id: userId })) return res.status(404).json({ message: 'User topilmadi' })
    await Message.updateMany({
      $or: [
        { from: req.user.id, to: userId },
        { from: userId, to: req.user.id },
      ],
    }, { $addToSet: { hiddenFor: req.user.id } })
    res.json({ message: 'Suhbat o‘chirildi' })
  } catch (e) { console.error(e); res.status(500).json({ message: 'Serverda xatolik' }) }
}

module.exports = { conversations, history, send, edit, remove, markRead, react, toggleBlock, deleteConversation }
