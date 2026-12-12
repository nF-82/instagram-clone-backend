const express = require("express")
const router = express.Router()

const {createPost, getFeed, deletePost, toggleLike, getPostLikes} = require("../controllers/postController")
const authMiddleware = require("../middleware/authMiddleware")

// every posts route needs a token
router.use(authMiddleware)

// "/feed" goes before "/:id", otherwise Express reads "feed" as an id
router.get("/feed", getFeed)
router.post("/", createPost)
router.delete("/:id", deletePost)
router.post("/:id/like", toggleLike)
router.get("/:id/likes", getPostLikes)

module.exports = router
