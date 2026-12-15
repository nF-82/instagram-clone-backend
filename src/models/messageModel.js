const mongoose = require('mongoose')
const schema = new mongoose.Schema({
  from: { type: mongoose.Schema.Types.ObjectId, ref: 'instaUsers', required: true },
  to: { type: mongoose.Schema.Types.ObjectId, ref: 'instaUsers', required: true },
  text: { type: String, trim: true, default: '', maxlength: 5000 },
  kind: { type: String, enum: ['text', 'gif', 'image', 'video', 'audio'], default: 'text' },
  mediaUrl: { type: String, trim: true, default: '' },
  replyTo: { type: mongoose.Schema.Types.ObjectId, ref: 'Message', default: null },
  reactions: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'instaUsers', required: true },
    emoji: { type: String, required: true },
  }],
  read: { type: Boolean, default: false },
  edited: { type: Boolean, default: false },
  deleted: { type: Boolean, default: false },
  savedBy: { type: [mongoose.Schema.Types.ObjectId], select: false, default: undefined },
  sendKey: { type: String, unique: true, sparse: true, select: false },
  hiddenFor: [{ type: mongoose.Schema.Types.ObjectId, ref: 'instaUsers' }],
}, { timestamps: true, toJSON: { transform(_doc, value) { delete value.hiddenFor; delete value.savedBy; delete value.sendKey; return value } } })
schema.index({ from: 1, to: 1, createdAt: -1 })
module.exports = mongoose.model('Message', schema)
