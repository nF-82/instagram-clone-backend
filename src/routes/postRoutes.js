const express = require("express")
const router = express.Router()

const authMiddleware = require("../middleware/authMiddleware")
const { getUserPosts } = require("../controllers/postController")

router.use(authMiddleware)
router.get("/user/:userId", getUserPosts)

module.exports = router
