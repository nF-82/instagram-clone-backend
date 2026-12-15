const express = require("express")
const router = express.Router()

const {register, login, getAllUsers, searchUsers, updateUser} = require("../controllers/userController")
const authMiddleware = require("../middleware/authMiddleware")

router.post("/register", register)
router.post("/login", login)
// mounted on /users in index.js, so "/" here is GET /users
router.get("/", authMiddleware, getAllUsers)
// this must stay ABOVE any "/:id" route, otherwise Express reads
// "search" as an id and getUserById runs instead
router.get("/search", authMiddleware, searchUsers)
router.put("/:id", authMiddleware, updateUser)

module.exports = router
