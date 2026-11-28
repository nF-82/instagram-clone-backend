const mongoose = require("mongoose")

const postSchema = new mongoose.Schema({
    user: {
        type: String,
        required: true
    },
    image: {
        type: String,
        required: true
    },
    caption: {
        type: String
    },
    likes: {
        type: Number,
        default: 0
    }
})

module.exports = mongoose.model("posts", postSchema)