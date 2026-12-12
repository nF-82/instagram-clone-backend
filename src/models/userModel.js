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
        select: false,
        required: true
    },
    avatar: {
        type: String,
        default : ""
    },
    lastSeen: {
        type: Date,
        default: null
    },
    blockedUsers: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'instaUsers'
    }],
    role: {
        type: String,
        enum: ["user", "admin"],
        default: "user"
    },
    permissions: {
        type: [String],
        default: ["like" , "comment" , "post", "getusers"]
    }

}, {
    toJSON: {
        transform(doc, user) {
            delete user.password
            delete user.blockedUsers
            return user
        }
    }
})

module.exports = mongoose.model("instaUsers", userModel)
