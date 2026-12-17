const mongoose = require("mongoose")

const postSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "instaUsers",
        required: true
    },
    image: {
        type: String,
        required: true,
        trim: true
    },
    caption: {
        type: String,
        default: "",
        trim: true
    },
    likes: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "instaUsers"
    }]
}, { timestamps: true })

module.exports = mongoose.model("posts", postSchema)
