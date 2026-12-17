const express = require("express")
const router = express.Router()

const { register, login, getAllUsers, getUserProfile, toggleFollow } = require("../controllers/userController")
const authMiddleware = require("../middleware/authMiddleware")

router.post("/register", register)
router.post("/login", login)
router.get("/", authMiddleware, getAllUsers)
router.get("/profile/:username", authMiddleware, getUserProfile)
router.post("/:id/follow", authMiddleware, toggleFollow)

module.exports = router