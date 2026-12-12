const bcrypt = require("bcryptjs")
const userModel = require("../models/userModel")
const jwt = require("jsonwebtoken")
const mongoose = require("mongoose")

const register = async (req, res) => {
    try{
        const {username, fullName, email, password, avatar } = req.body;
        if(!username || !fullName || !email || !password) {
            return res.status(400).json({message: "Barcha maydonlarni to'ldir!"})
        }

        const checkUser = await userModel.findOne({ $or: [{username}, {email}] })
        if(checkUser) {
            const field = checkUser.username === username ? "username" : "email"
            return res.status(400).json({message: `Bunday ${field} allaqachon mavjud`})
        }

        const hashedPassword = await bcrypt.hash(password, 10)

        const newUser = new userModel({
            username,
            fullName,
            email,
            password: hashedPassword,
            avatar
        })

        await newUser.save()

        const token = jwt.sign(
            {id: newUser._id},
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
        )
        // never send the password back to the client
        const user = newUser.toObject()
        delete user.password

        res.status(201).json({message: "Accaunt yaratildi", token, user})
    }catch(e) {
        console.error(e)
        res.status(500).json({message: "Serverda xatolik"})
    }
}

const login = async (req, res) => {
    try{
        // "login" can be a username or an email
        const {login, password} = req.body;
        if(!login || !password) {
            return res.status(400).json({message: "Barcha maydonlarni to'ldir!"})
        }

        const checkUser = await userModel.findOne({ $or: [{username: login}, {email: login}] })

        // same message for a wrong login and a wrong password,
        // so nobody can find out which accounts exist
        if(!checkUser) {
            return res.status(400).json({message: "Login yoki parol noto'g'ri"})
        }

        // compare the plain password with the hash saved in the database
        const isMatch = await bcrypt.compare(password, checkUser.password)
        if(!isMatch) {
            return res.status(400).json({message: "Login yoki parol noto'g'ri"})
        }

        const user = checkUser.toObject()
        delete user.password

        const token = jwt.sign(
            {id: user._id},
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
        )

        res.status(200).json({message: "Xush kelibsiz", user, token})
    }catch(e) {
        console.error(e)
        res.status(500).json({message: "Serverda xatolik"})
    }
}

// GET /users (token required): every user without the password field
const getAllUsers = async (req, res) => {
    try{
        const users = await userModel.find().select("-password")
        res.status(200).json({message: "Barcha userlar", users})
    }catch(e) {
        console.error(e)
        res.status(500).json({message: "Serverda xatolik"})
    }
}

// GET /users/search?q=... (token required): find users by username or full name.
// User input goes into a regex, so special characters are escaped first:
// without it a query like "(" would throw and return 500.
const searchUsers = async (req, res) => {
    try{
        const q = typeof req.query.q === "string" ? req.query.q.trim() : ""

        // empty query is not an error: answer with an empty list
        if(!q) {
            return res.status(200).json({message: "Qidiruv so'zi kiritilmadi", users: []})
        }

        const safeQ = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

        const users = await userModel.find({
            // the logged-in user is not shown in their own results
            _id: { $ne: req.user.id },
            $or: [
                { username: { $regex: safeQ, $options: "i" } },
                { fullName: { $regex: safeQ, $options: "i" } },
            ],
        })
            .select("-password")
            .limit(20)

        res.status(200).json({message: "Qidiruv natijalari", users})
    }catch(e) {
        console.error(e)
        res.status(500).json({message: "Serverda xatolik"})
    }
}

const updateUser = async (req, res) => {
    try {
        const {id} = req.params
        if (!mongoose.isValidObjectId(id)) return res.status(400).json({message: "User id noto'g'ri"})
        if (String(req.user.id) !== id) return res.status(403).json({message: "Faqat o'z profilingizni tahrirlashingiz mumkin"})
        const user = await userModel.findById(id)
        if (!user) return res.status(404).json({message: "User topilmadi"})
        for (const field of ["username", "fullName", "email", "avatar"]) {
            if (Object.hasOwn(req.body, field)) user[field] = req.body[field]
        }
        if (Object.hasOwn(req.body, "password")) {
            if (typeof req.body.password !== "string" || !req.body.password.trim()) return res.status(400).json({message: "Parol noto'g'ri"})
            user.password = await bcrypt.hash(req.body.password, 10)
        }
        await user.save()
        const result = user.toObject()
        delete result.password
        return res.status(200).json({message: "User yangilandi", user: result})
    } catch (error) {
        if (error.code === 11000 || error.name === "ValidationError") return res.status(400).json({message: "User ma'lumotlari noto'g'ri yoki band"})
        console.error(error)
        return res.status(500).json({message: "Serverda xatolik"})
    }
}

module.exports = {register, login, getAllUsers, searchUsers, updateUser}
