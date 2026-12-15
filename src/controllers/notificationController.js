const Notification = require('../models/notificationModel')
async function list(req, res) {
  try {
    const notifications = await Notification.find({ user: req.user.id }).populate('from', 'username fullName avatar').sort({ createdAt: -1, _id: -1 })
    res.json({ notifications })
  } catch (e) { console.error(e); res.status(500).json({ message: 'Serverda xatolik' }) }
}
async function readAll(req, res) {
  try {
    await Notification.updateMany({ user: req.user.id, read: false }, { $set: { read: true } })
    res.json({ message: 'Bildirishnomalar o\'qildi' })
  } catch (e) { console.error(e); res.status(500).json({ message: 'Serverda xatolik' }) }
}
async function post(req, res, next) {
  try {
    const Post = require('../models/postModel')
    const Comment = require('../models/commentModel')
    const id = req.params.id
    if (!require('mongoose').isObjectIdOrHexString(id)) return res.status(400).json({ message: 'ID noto‘g‘ri' })
    const notice = await Notification.findOne({ _id: id, user: req.user.id, type: { $in: ['like', 'comment'] } })
    const post = notice?.targetId && await Post.findById(notice.targetId).populate('user', 'username fullName avatar').lean()
    if (!post?.user) return res.status(404).json({ message: 'Post topilmadi yoki o‘chirilgan' })
    post.commentsCount = await Comment.countDocuments({ post: post._id })
    res.json({ post })
  } catch (error) { next(error) }
}
module.exports = { post, list, readAll }
