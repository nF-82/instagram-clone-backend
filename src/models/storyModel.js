const mongoose = require("mongoose")

const storySchema = new mongoose.Schema({
    author: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "instaUsers",
        required: true
    },
    imageUrl: {
        type: String,
        required: true,
        trim: true
    },
    expiresAt: {
        type: Date,
        required: true
    }
}, { timestamps: true })

storySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

module.exports = mongoose.model("Story", storySchema)