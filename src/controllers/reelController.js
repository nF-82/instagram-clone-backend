const mongoose = require("mongoose")
const reelModel = require("../models/reelModel")
const createNotification = require("../utils/createNotification")

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id)

const createReel = async (req, res) => {
    try {
        const video = typeof req.body?.video === "string" ? req.body.video.trim() : ""
        try {
            const url = new URL(video)
            if (!req.is("application/json") || !["http:", "https:"].includes(url.protocol) || !url.pathname.toLowerCase().endsWith(".mp4")) throw new Error()
        } catch {
            return res.status(400).json({ message: "MP4 video havolasini kiriting" })
        }
        const caption = typeof req.body?.caption === "string" ? req.body.caption.trim() : ""
        const savedReel = await reelModel.create({ user: req.user.id, video, caption })
        await savedReel.populate("user", "username fullName avatar")
        const result = {
            ...savedReel.toObject(),
            likesCount: 0,
            commentsCount: 0,
            liked: false
        }

        res.status(201).json({ message: "Reel muvaffaqiyatli joylandi", reel: result })
    } catch (error) {
        console.error(error)
        res.status(500).json({ message: "Serverda xatolik yuz berdi" })
    }
}

const getReels = async (req, res) => {
    try {
        const reels = await reelModel.find()
            .sort({ createdAt: -1 })
            .populate("user", "username fullName avatar")

        const result = reels.map((reel) => ({
            ...reel.toObject(),
            likesCount: reel.likes.length,
            commentsCount: reel.comments.length,
            liked: reel.likes.some((userId) => userId.toString() === req.user.id)
        }))

        res.status(200).json({ message: "Reellar ro'yxati", reels: result })
    } catch (error) {
        console.error(error)
        res.status(500).json({ message: "Serverda xatolik yuz berdi" })
    }
}

const toggleLike = async (req, res) => {
    try {
        const { id } = req.params
        if (!isValidId(id)) {
            return res.status(400).json({ message: "Reel ID noto'g'ri" })
        }

        const userId = new mongoose.Types.ObjectId(req.user.id)
        const likes = { $ifNull: ["$likes", []] }
        const reel = await reelModel.findByIdAndUpdate(id, [{
            $set: {
                likes: {
                    $cond: [
                        { $in: [userId, likes] },
                        { $setDifference: [likes, [userId]] },
                        { $concatArrays: [likes, [userId]] }
                    ]
                }
            }
        }], { updatePipeline: true, returnDocument: "after" }).select("likes user")
        if (!reel) {
            return res.status(404).json({ message: "Reel topilmadi" })
        }

        const liked = reel.likes.some((id) => id.equals(userId))

        if (liked && reel.user.toString() !== req.user.id) {
            try { await createNotification(reel.user, req.user.id, "like", reel._id) }
            catch (error) { console.error("Bildirishnoma yaratilmadi:", error.message) }
        }
        res.status(200).json({
            message: liked ? "Reel yoqtirildi" : "Like bekor qilindi",
            likesCount: reel.likes.length,
            liked
        })
    } catch (error) {
        console.error(error)
        res.status(500).json({ message: "Serverda xatolik yuz berdi" })
    }
}

const getComments = async (req, res) => {
    try {
        const { id } = req.params
        if (!isValidId(id)) {
            return res.status(400).json({ message: "Reel ID noto'g'ri" })
        }

        const reel = await reelModel.findById(id)
            .select("comments")
            .populate("comments.user", "username fullName avatar")
        if (!reel) {
            return res.status(404).json({ message: "Reel topilmadi" })
        }

        res.status(200).json({ message: "Izohlar ro'yxati", comments: reel.comments })
    } catch (error) {
        console.error(error)
        res.status(500).json({ message: "Serverda xatolik yuz berdi" })
    }
}

const addComment = async (req, res) => {
    try {
        const { id } = req.params
        if (!isValidId(id)) {
            return res.status(400).json({ message: "Reel ID noto'g'ri" })
        }

        const text = typeof req.body?.text === "string" ? req.body.text.trim() : ""
        if (text.length < 1 || text.length > 500) {
            return res.status(400).json({ message: "Izoh 1 dan 500 tagacha belgidan iborat bo'lishi kerak" })
        }

        const reel = await reelModel.findById(id)
        if (!reel) {
            return res.status(404).json({ message: "Reel topilmadi" })
        }

        reel.comments.push({ user: req.user.id, text })
        await reel.save()
        const comment = reel.comments[reel.comments.length - 1]
        await reel.populate("comments.user", "username fullName avatar")

        res.status(201).json({ message: "Izoh qo'shildi", comment })
    } catch (error) {
        console.error(error)
        res.status(500).json({ message: "Serverda xatolik yuz berdi" })
    }
}

const deleteReel = async (req, res) => {
    try {
        const { id } = req.params
        if (!isValidId(id)) {
            return res.status(400).json({ message: "Reel ID noto'g'ri" })
        }

        const reel = await reelModel.findById(id)
        if (!reel) {
            return res.status(404).json({ message: "Reel topilmadi" })
        }
        if (reel.user.toString() !== req.user.id) {
            return res.status(403).json({ message: "Bu reelni o'chirishga ruxsatingiz yo'q" })
        }

        await reelModel.findByIdAndDelete(id)
        res.status(200).json({ message: "Reel o'chirildi" })
    } catch (error) {
        console.error(error)
        res.status(500).json({ message: "Serverda xatolik yuz berdi" })
    }
}

module.exports = { createReel, getReels, toggleLike, getComments, addComment, deleteReel }
