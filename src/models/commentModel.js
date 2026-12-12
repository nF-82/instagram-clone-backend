const mongoose = require("mongoose")

const commentSchema = new mongoose.Schema({
    post: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "posts",
        required: true
    },
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "instaUsers",
        required: true
    },
    text: {
        type: String,
        required: true,
        trim: true,
        maxlength: 500
    }
}, { timestamps: true })

// comments of one post are always read together, oldest first
commentSchema.index({ post: 1, createdAt: 1 })

module.exports = mongoose.model("comments", commentSchema)
