const express = require("express")
const router = express.Router()

const {getComments, createComment, deleteComment} = require("../controllers/commentController")
const authMiddleware = require("../middleware/authMiddleware")

router.use(authMiddleware)

router.get("/post/:postId", getComments)
router.post("/post/:postId", createComment)
router.delete("/:id", deleteComment)

module.exports = router
