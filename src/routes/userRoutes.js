const router = require("express").Router()
const { register, login, getAllUsers, getUserById, updateUser, deleteUser } = require("../controllers/userController")
const auth = require("../middlware/authMiddle")

router.post("/register", register)
router.post("/login", login)
router.get(["/", "/users"], auth("getusers"), getAllUsers)
router.get("/:id", auth("getusers"), getUserById)
router.put("/:id", auth("edite:id"), updateUser)
router.patch("/edit/:id", auth("edite:id"), updateUser)
router.delete(["/:id", "/delete/:id"], auth("delete:id"), deleteUser)

module.exports = router
