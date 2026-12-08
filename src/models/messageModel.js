const mongoose = require('mongoose')
const schema = new mongoose.Schema({
  from: { type: mongoose.Schema.Types.ObjectId, ref: 'instaUsers', required: true },
  to: { type: mongoose.Schema.Types.ObjectId, ref: 'instaUsers', required: true },
  text: { type: String, trim: true, default: '', maxlength: 5000 },
  kind: { type: String, enum: ['text', 'gif'], default: 'text' },
  mediaUrl: { type: String, trim: true, maxlength: 2000, default: '' },
  read: { type: Boolean, default: false },
  edited: { type: Boolean, default: false },
  deleted: { type: Boolean, default: false },
}, { timestamps: true })
schema.index({ from: 1, to: 1, createdAt: -1 })
module.exports = mongoose.model('Message', schema)
