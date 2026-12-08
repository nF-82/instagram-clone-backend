const Notification = require('../models/notificationModel')
const { emitToUser } = require('../socket')
async function createNotification(user, from, type) {
  const notification = await Notification.create({ user, from, type })
  await notification.populate('from', 'username fullName avatar')
  emitToUser(user, 'notification:new', notification)
  return notification
}
module.exports = createNotification
