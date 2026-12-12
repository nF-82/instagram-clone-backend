const mongoose = require("mongoose")

const postSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "instaUsers",
        required: true
    },
    // the first photo (the profile grid and old code read this one)
    image: {
        type: String,
        required: true,
        trim: true
    },
    // all photos of the post (carousel), the first one is the same as "image".
    // Old posts do not have it: the front then shows only "image".
    images: {
        type: [String],
        default: undefined,
        validate: {
            validator: (list) => !list || (list.length >= 1 && list.length <= 10),
            message: "Postda 1 tadan 10 tagacha rasm bo'ladi"
        }
    },
    caption: {
        type: String,
        default: "",
        trim: true,
        maxlength: 2200
    },
    // ids of the users who liked the post
    likes: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "instaUsers"
    }]
}, { timestamps: true })

// the feed is sorted by date, newest first
postSchema.index({ createdAt: -1 })

module.exports = mongoose.model("posts", postSchema)
