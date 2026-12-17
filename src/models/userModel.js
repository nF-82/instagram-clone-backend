const mongoose = require("mongoose")

const userModel = new mongoose.Schema({
    username: {
        type: String,
        required: true,
        unique: true
    },
    fullName: {
        type: String,
        required: true
    },
    email: {
        type: String,
        required: true,
        unique: true
    },
    password: {
        type: String,
        required: true
    },
    avatar: {
        type: String,
        default : ""
    },
    role: {
        type: String,
        enum: ["admin", "user"],
        default: "user"
    },
    followers: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "instaUsers"
    }],
    following: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "instaUsers"
    }]
}, { timestamps: true })

module.exports = mongoose.model("instaUsers", userModel)