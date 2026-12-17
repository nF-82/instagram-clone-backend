const mongoose = require("mongoose")
const fs = require("fs/promises")
const path = require("path")
const reelModel = require("../models/reelModel")

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id)

const createReel = async (req, res) => {
    let savedReel
    try {
        let video = typeof req.body?.video === "string" ? req.body.video.trim() : ""

        if (req.file) {
            const file = await fs.open(req.file.path, "r")
            const header = Buffer.alloc(12)
            const { bytesRead } = await file.read(header, 0, header.length, 0)
                .finally(() => file.close())

            if (bytesRead < header.length || header.toString("ascii", 4, 8) !== "ftyp") {
                await fs.unlink(req.file.path).catch(() => {})
                return res.status(400).json({ message: "Yuklangan fayl MP4 formatida emas" })
            }
            video = `/uploads/${path.basename(req.file.filename)}`
        } else if (video) {
            try {
                const url = new URL(video)
                if (!['http:', 'https:'].includes(url.protocol) || !url.pathname.toLowerCase().endsWith(".mp4")) {
                    return res.status(400).json({ message: "MP4 video havolasini kiriting" })
                }
            } catch {
                return res.status(400).json({ message: "MP4 video havolasini kiriting" })
            }
        }

        if (!video) {
            return res.status(400).json({ message: "Video fayl yoki MP4 havolasi majburiy" })
        }

        const caption = typeof req.body?.caption === "string" ? req.body.caption.trim() : ""
        savedReel = await reelModel.create({ user: req.user.id, video, caption })
        await savedReel.populate("user", "username fullName avatar")
        const result = {
            ...savedReel.toObject(),
            likesCount: 0,
            commentsCount: 0,
            liked: false
        }

        res.status(201).json({ message: "Reel muvaffaqiyatli joylandi", reel: result })
    } catch (error) {
        if (req.file?.path && !savedReel) await fs.unlink(req.file.path).catch(() => {})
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

const getUserReels = async (req, res) => {
    try {
        const { userId } = req.params
        if (!isValidId(userId)) {
            return res.status(400).json({ message: "User ID noto'g'ri" })
        }

        const reels = await reelModel.find({ user: userId })
            .sort({ createdAt: -1 })
            .populate("user", "username fullName avatar")

        const result = reels.map((reel) => ({
            ...reel.toObject(),
            likesCount: reel.likes.length,
            commentsCount: reel.comments.length,
            liked: reel.likes.some((userId) => userId.toString() === req.user.id)
        }))

        res.status(200).json({ message: "Foydalanuvchi reellari", reels: result })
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
        }], { updatePipeline: true, returnDocument: "after" }).select("likes")
        if (!reel) {
            return res.status(404).json({ message: "Reel topilmadi" })
        }

        const liked = reel.likes.some((id) => id.equals(userId))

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
        // Only files named by the upload middleware belong to this reel.
        if (/^\/uploads\/[0-9a-f-]{36}\.mp4$/i.test(reel.video)) {
            const file = path.join(__dirname, "../../uploads", path.basename(reel.video))
            await fs.unlink(file).catch((error) => {
                if (error.code !== "ENOENT") console.error("Video faylini o'chirib bo'lmadi:", error.message)
            })
        }
        res.status(200).json({ message: "Reel o'chirildi" })
    } catch (error) {
        console.error(error)
        res.status(500).json({ message: "Serverda xatolik yuz berdi" })
    }
}

module.exports = { createReel, getReels, getUserReels, toggleLike, getComments, addComment, deleteReel }
