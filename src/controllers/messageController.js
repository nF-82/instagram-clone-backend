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
      { $group: { _id: '$other', lastMessage: { $first: '$$ROOT' },
        unreadCount: { $sum: { $cond: [{ $and: [{ $eq: ['$to', me] }, { $eq: ['$read', false] }, { $ne: ['$deleted', true] }] }, 1, 0] } } } },
      { $unset: ['lastMessage.savedBy', 'lastMessage.sendKey', 'lastMessage.hiddenFor', 'lastMessage.mediaUrl', 'lastMessage.reactions', 'lastMessage.replyTo'] },
      { $sort: { 'lastMessage.createdAt': -1, 'lastMessage._id': -1 } },
    ])
    const users = await User.find({ _id: { $in: latest.map(item => item._id) } }).select(fields).lean()
    const byId = new Map(users.map(user => [String(user._id), user]))
    const blocked = await User.findById(req.user.id).select('blockedUsers')
    res.json({
      conversations: latest.filter(item => byId.has(String(item._id))).map(item => ({ user: byId.get(String(item._id)), lastMessage: item.lastMessage, unreadCount: item.unreadCount })),
      blockedUserIds: (blocked?.blockedUsers || []).map(String),
    })
  } catch (e) { console.error(e); res.status(500).json({ message: 'Serverda xatolik' }) }
}

async function history(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ message: 'User ID noto\'g\'ri' })
    if (!await User.exists({ _id: req.params.userId })) return res.status(404).json({ message: 'User topilmadi' })
    const { before, limit } = req.query
    const size = limit === undefined && !before ? 0 : Number(limit ?? 30)
    if ((limit !== undefined || before) && (!Number.isInteger(size) || size < 1 || size > 60)) {
      return res.status(400).json({ message: 'Limit 1–60 bo‘lishi kerak' })
    }
    const filter = { ...conversationFilter(req.user.id, req.params.userId), hiddenFor: { $ne: req.user.id } }
    const query = { ...filter }
    if (before) {
      if (!mongoose.isObjectIdOrHexString(before)) return res.status(400).json({ message: 'Xabar ID noto‘g‘ri' })
      const anchor = await Message.findOne({ ...filter, _id: before }).select('createdAt')
      if (!anchor) return res.status(404).json({ message: 'Xabar topilmadi' })
      query.$and = [{ $or: [{ createdAt: { $lt: anchor.createdAt } }, { createdAt: anchor.createdAt, _id: { $lt: anchor._id } }] }]
    } else {
      const changed = await Message.updateMany({ from: req.params.userId, to: req.user.id, read: false, hiddenFor: { $ne: req.user.id } }, { $set: { read: true } })
      if (changed.modifiedCount) emitToUser(req.params.userId, 'messages:read', { userId: req.user.id })
    }
    const messages = await Message.find(query).select('-hiddenFor')
      .populate({ path: 'replyTo', select: 'text kind from deleted', match: filter })
      .sort({ createdAt: -1, _id: -1 }).limit(size ? size + 1 : 0)
    const hasMore = Boolean(size && messages.length > size)
    if (hasMore) messages.pop()
    res.json({ messages: messages.reverse(), hasMore })
  } catch (e) { console.error(e); res.status(500).json({ message: 'Serverda xatolik' }) }
}

async function sendMessage(senderId, userId, body) {
  try {
    if (!mongoose.isValidObjectId(userId)) return { status: 400, message: 'User ID noto\'g\'ri' }
    userId = String(userId).toLowerCase()
    if (userId === String(senderId).toLowerCase()) return { status: 400, message: 'O\'zingizga xabar yubora olmaysiz' }
    if (body?.kind === 'audio') return { status: 400, message: 'Ovozli xabar yuborish mavjud emas' }
    const allowedKinds = ['text', 'gif', 'image', 'video']
    if (body?.kind && !allowedKinds.includes(body.kind)) return { status: 400, message: 'Xabar turi noto‘g‘ri' }
    const kind = allowedKinds.includes(body?.kind) ? body.kind : 'text'
    const text = typeof body?.text === 'string' ? body.text.trim() : ''
    const mediaUrl = typeof body?.mediaUrl === 'string' ? body.mediaUrl.trim() : ''
    const replyTo = body?.replyTo || null
    if (replyTo && !mongoose.isValidObjectId(replyTo)) return { status: 400, message: 'Javob beriladigan xabar noto‘g‘ri' }
    if (text.length > 5000 || (kind === 'text' && !text)) return { status: 400, message: 'Xabar 1 dan 5000 belgigacha bo\'lishi kerak' }
    if (kind === 'gif' && !remoteMediaUrl(mediaUrl) && dataMediaSize(mediaUrl, 'image') === null) return { status: 400, message: 'GIF havolasini kiriting' }
    if (kind === 'image' || kind === 'video' || kind === 'gif') {
      if (!mediaUrl) return { status: 400, message: 'Media fayl tanlang' }
      const byteLength = dataMediaSize(mediaUrl, kind)
      if (byteLength === null && !remoteMediaUrl(mediaUrl)) return { status: 400, message: 'Media havolasi noto‘g‘ri' }
      const maxBytes = kind === 'video' ? maxVideoBytes : 5 * 1024 * 1024
      if (byteLength !== null && byteLength > maxBytes) {
        return { status: 413, message: kind === 'video' ? 'Video hajmi 10MB dan oshmasligi kerak' : 'Rasm hajmi 5MB dan oshmasligi kerak' }
      }
    }
    const [people, original] = await Promise.all([
      User.find({ _id: { $in: [userId, senderId] } }).select('blockedUsers username fullName').lean(),
      replyTo && Message.findOne({ _id: replyTo, ...conversationFilter(senderId, userId) })
        .select('hiddenFor deleted text from kind').lean(),
    ])
    const recipient = people.find(person => String(person._id) === userId)
    const sender = people.find(person => String(person._id) === String(senderId).toLowerCase())
    if (!sender) return { status: 401, message: 'Sessiya tugadi' }
    if (!recipient) return { status: 404, message: 'User topilmadi' }
    if (sender?.blockedUsers?.some(id => String(id) === String(userId))) return { status: 403, message: 'Siz bu foydalanuvchini bloklagansiz' }
    if (recipient.blockedUsers?.some(id => String(id) === String(senderId))) return { status: 403, message: 'Bu foydalanuvchi sizni bloklagan' }
    if (replyTo) {
      if (!original || original.deleted || original.hiddenFor?.length) return { status: 400, message: 'Javob beriladigan xabar mavjud emas' }
    }
    const key = body?.clientId
    if (key !== undefined && (typeof key !== 'string' || !/^[a-zA-Z0-9_-]{12,80}$/.test(key))) {
      return { status: 400, message: 'Yuborish ID noto‘g‘ri' }
    }
    const sendKey = key ? [senderId, userId, key].join(':') : undefined
    let message
    try {
      message = await Message.create({ from: senderId, to: userId, text, kind, mediaUrl, replyTo, sendKey })
    } catch (error) {
      if (!sendKey || error.code !== 11000) throw error
      message = await Message.findOne({ sendKey, hiddenFor: { $ne: senderId } })
      if (!message) return { status: 409, message: 'Xabar avval yuborilgan' }
      if (message.replyTo) await populateSharedReply(message)
      return { status: 200, message: { ...message.toJSON(), clientId: key } }
    }
    const outgoing = message.toJSON()
    if (original) {
      delete original.hiddenFor
      outgoing.replyTo = original
    }
    emitToUser(userId, 'message:new', {
      ...outgoing,
      sender: { _id: sender._id, username: sender.username, fullName: sender.fullName },
    })
    const confirmed = { ...outgoing, clientId: key }
    emitToUser(senderId, 'message:new', confirmed)
    createNotification(userId, senderId, 'message', message._id).catch(error => console.error('Bildirishnoma yaratilmadi:', error))
    return { status: 201, message: confirmed }
  } catch (e) {
    console.error(e)
    return { status: 500, message: 'Serverda xatolik' }
  }
}

async function send(req, res) {
  const { status, message } = await sendMessage(req.user.id, req.params.userId, req.body)
  res.status(status).json({ message })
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

async function saved(req, res, next) {
  try {
    const me = req.user.id
    const filter = { $or: [{ from: me }, { to: me }], hiddenFor: { $ne: me }, deleted: false }
    if (req.method === 'GET') {
      const messages = await Message.find({ ...filter, savedBy: me })
        .select('from to text kind createdAt').sort({ createdAt: -1, _id: -1 })
      return res.json({ messages })
    }
    const _id = req.params.messageId
    if (!mongoose.isObjectIdOrHexString(_id)) return res.status(400).json({ message: 'Xabar ID noto‘g‘ri' })
    const op = req.method === 'PUT' ? '$addToSet' : '$pull'
    const result = await Message.updateOne({ ...filter, _id }, { [op]: { savedBy: me } })
    if (!result.matchedCount) return res.status(404).json({ message: 'Xabar topilmadi' })
    res.json({ saved: req.method === 'PUT' })
  } catch (error) { next(error) }
}

module.exports = { sendMessage, saved, conversations, history, send, edit, remove, markRead, react, toggleBlock, deleteConversation }
