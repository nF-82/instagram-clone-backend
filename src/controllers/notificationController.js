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
module.exports = { list, readAll }
