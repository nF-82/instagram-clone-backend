const express = require("express")
const router = express.Router()

const authMiddleware = require("../middleware/authMiddleware")
const uploadReelVideo = require("../middleware/reelUploadMiddleware")
const {
    createReel,
    getReels,
    getUserReels,
    toggleLike,
    getComments,
    addComment,
    deleteReel
} = require("../controllers/reelController")

router.use(authMiddleware)

router.post("/", uploadReelVideo, createReel)
router.get("/", getReels)
router.get("/user/:userId", getUserReels)
router.post("/:id/like", toggleLike)
router.get("/:id/comments", getComments)
router.post("/:id/comments", addComment)
router.delete("/:id", deleteReel)

module.exports = router