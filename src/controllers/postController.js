const mongoose = require("mongoose")
const postModel = require("../models/postModel")

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id)

const getUserPosts = async (req, res) => {
    try {
        const { userId } = req.params
        if (!isValidId(userId)) {
            return res.status(400).json({ message: "User ID noto'g'ri" })
        }

        const posts = await postModel.find({ user: userId })
            .sort({ createdAt: -1 })
            .populate("user", "username fullName avatar")

        res.status(200).json({ message: "Foydalanuvchi postlari", posts })
    } catch (error) {
        console.error(error)
        res.status(500).json({ message: "Serverda xatolik yuz berdi" })
    }
}

module.exports = { getUserPosts }
