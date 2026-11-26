const express = require("express")
const router = express.Router()

const {register, login, getAllUsers} = require("../controllers/userController")
const authMiddleware = require("../middleware/authMiddleware")

router.post("/register", register)
router.post("/login", login)
// mounted on /users in index.js, so "/" here is GET /users
router.get("/", authMiddleware, getAllUsers)

module.exports = router