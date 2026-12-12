const mongoose = require("mongoose")

const storySchema = new mongoose.Schema({
    author: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "instaUsers",
        required: true
    },
    // an http(s) link, or the photo itself from the user's device
    // as a "data:image/jpeg;base64,..." string
    imageUrl: {
        type: String,
        required: true,
        trim: true
    },
    // ids of the users who liked the story
    likes: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "instaUsers"
    }],
    // ids of the users who opened the story (the author is not counted)
    views: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "instaUsers"
    }],
    expiresAt: {
        type: Date,
        required: true
    }
}, { timestamps: true })

// MongoDB deletes the story by itself when expiresAt has passed
storySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

module.exports = mongoose.model("Story", storySchema)
