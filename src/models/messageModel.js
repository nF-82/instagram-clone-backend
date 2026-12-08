const mongoose = require('mongoose')
const schema = new mongoose.Schema({
  from: { type: mongoose.Schema.Types.ObjectId, ref: 'instaUsers', required: true },
  to: { type: mongoose.Schema.Types.ObjectId, ref: 'instaUsers', required: true },
  text: { type: String, required: true, trim: true, maxlength: 5000 },
  read: { type: Boolean, default: false },
}, { timestamps: true })
schema.index({ from: 1, to: 1, createdAt: -1 })
module.exports = mongoose.model('Message', schema)
