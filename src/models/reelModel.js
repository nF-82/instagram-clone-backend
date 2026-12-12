const mongoose = require("mongoose")

const commentSchema = new mongoose.Schema({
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

const reelSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "instaUsers",
        required: true
    },
    video: {
        type: String,
        required: true,
        trim: true
    },
    caption: {
        type: String,
        default: "",
        trim: true
    },
    demoKey: {
        type: String,
        unique: true,
        sparse: true,
        select: false
    },
    likes: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "instaUsers"
    }],
    comments: [commentSchema]
}, { timestamps: true })

module.exports = mongoose.model("reels", reelSchema)