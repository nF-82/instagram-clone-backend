const mongoose = require('mongoose')
const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'instaUsers', required: true, index: true },
  from: { type: mongoose.Schema.Types.ObjectId, ref: 'instaUsers', required: true },
  type: { type: String, enum: ['like', 'follow', 'message', 'comment'], required: true },
  targetId: { type: mongoose.Schema.Types.ObjectId, default: null },
  read: { type: Boolean, default: false },
}, { timestamps: true })
module.exports = mongoose.model('Notification', schema)
