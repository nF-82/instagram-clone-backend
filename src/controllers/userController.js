const bcrypt = require("bcryptjs")
const jwt = require("jsonwebtoken")
const User = require("../models/userModel")

const fields = ["username", "fullName", "email", "password", "avatar"]
const validField = (key, value) => typeof value === "string" && (key === "avatar" || value.trim().length > 0)
const issueToken = user => jwt.sign({ userId: user.id }, process.env.JWT_SECRET, { expiresIn: "7d" })

async function register(req, res) {
    const body = req.body || {}
    if (!fields.filter(key => key !== "avatar" || body.avatar !== undefined).every(key => validField(key, body[key]))) {
        return res.status(400).json({ message: "Ro'yxatdan o'tish ma'lumotlarini tekshiring" })
    }
    const { username, fullName, email, avatar } = body
    const user = new User({ username, fullName, email, avatar, password: await bcrypt.hash(body.password, 10) })
    const token = issueToken(user)
    await user.save()
    res.status(201).json({ message: "Hisob yaratildi", user, token })
}

async function login(req, res) {
    const { login, password } = req.body || {}
    if (!validField("login", login) || !validField("password", password)) {
        return res.status(400).json({ message: "Login va parolni kiriting" })
    }
    const user = await User.findOne({ $or: [{ username: login }, { email: login }] }).select("+password")
    if (!user || !await bcrypt.compare(password, user.password)) {
        return res.status(400).json({ message: "Login yoki parol noto'g'ri" })
    }
    res.json({ message: "Xush kelibsiz", user, token: issueToken(user) })
}

function missing(res) {
    return res.status(404).json({ message: "Foydalanuvchi topilmadi" })
}

async function getAllUsers(req, res) {
    res.json({ users: await User.find() })
}

async function getUserById(req, res) {
    const user = await User.findById(req.params.id)
    if (!user) return missing(res)
    res.json({ user })
}

async function updateUser(req, res) {
    const body = req.body || {}
    const keys = Object.keys(body)
    if (!keys.length || !keys.every(key => fields.includes(key) && validField(key, body[key]))) {
        return res.status(400).json({ message: "Tahrirlash maydonlarini tekshiring" })
    }
    const changes = { ...body }
    if (changes.password) changes.password = await bcrypt.hash(changes.password, 10)
    const user = await User.findByIdAndUpdate(req.params.id, { $set: changes }, { returnDocument: "after", runValidators: true })
    if (!user) return missing(res)
    res.json({ message: "Foydalanuvchi yangilandi", user })
}

async function deleteUser(req, res) {
    const user = await User.findByIdAndDelete(req.params.id)
    if (!user) return missing(res)
    res.json({ message: "Foydalanuvchi o'chirildi" })
}

module.exports = { register, login, getAllUsers, getUserById, updateUser, deleteUser }
