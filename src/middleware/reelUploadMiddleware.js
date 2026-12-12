const crypto = require("crypto")
const fs = require("fs")
const path = require("path")
const multer = require("multer")

const uploadDirectory = path.join(__dirname, "../../uploads")
fs.mkdirSync(uploadDirectory, { recursive: true })

const upload = multer({
    storage: multer.diskStorage({
        destination: uploadDirectory,
        filename: (req, file, callback) => callback(null, `${crypto.randomUUID()}.mp4`)
    }),
    limits: {
        fileSize: 50 * 1024 * 1024,
        files: 1
    },
    fileFilter: (req, file, callback) => {
        if (path.extname(file.originalname).toLowerCase() !== ".mp4") {
            return callback(new Error("Faqat MP4 formatidagi video yuboring"))
        }
        callback(null, true)
    }
})

const uploadReelVideo = (req, res, next) => {
    upload.single("video")(req, res, (error) => {
        if (!error) return next()
        if (error.code === "LIMIT_FILE_SIZE") {
            return res.status(413).json({ message: "Video hajmi 50 MB dan oshmasligi kerak" })
        }
        if (error.code === "LIMIT_UNEXPECTED_FILE") {
            return res.status(400).json({ message: "Faqat bitta MP4 video yuboring" })
        }
        return res.status(400).json({ message: error.message || "Video yuklashda xatolik yuz berdi" })
    })
}

module.exports = uploadReelVideo