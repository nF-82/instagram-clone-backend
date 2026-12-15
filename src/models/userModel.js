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
    // chat: when the user was last online (set by socket.js on disconnect)
    lastSeen: {
        type: Date,
        default: null
    },
    // chat: users this user has blocked
    blockedUsers: {
        type: [{
            type: mongoose.Schema.Types.ObjectId,
            ref: "instaUsers"
        }],
        select: false
    },
    role: {
        type: String,
        enum: ["admin", "user"],
        default: "user"
    }
}, {
    timestamps: true,
    toJSON: { transform(_doc, value) { delete value.blockedUsers; return value } },
    toObject: { transform(_doc, value) { delete value.blockedUsers; return value } }
})

module.exports = mongoose.model("instaUsers", userModel)
