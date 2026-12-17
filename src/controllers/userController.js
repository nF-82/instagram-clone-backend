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
        const q = typeof req.query.q === "string" ? req.query.q.trim().replace(/^@/, "").trim() : ""

        // empty query is not an error: answer with an empty list
        if(!q) {
            return res.status(200).json({message: "Qidiruv so'zi kiritilmadi", users: []})
        }

        const safeQ = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

        const users = await userModel.find({
            // o'z hisobingiz qidiruv natijalariga tushmasin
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
    try{
        const {id} = req.params
        if(!mongoose.isObjectIdOrHexString(id)) {
            return res.status(400).json({message: "Foydalanuvchi ID noto'g'ri"})
        }
        if(id.toLowerCase() !== String(req.user.id).toLowerCase()) {
            return res.status(403).json({message: "Faqat o'z hisobingizni tahrirlay olasiz"})
        }

        const body = req.body ?? {}
        const updates = {}
        for(const field of ["username", "fullName", "email", "avatar", "password"]) {
            if(!Object.hasOwn(body, field)) continue
            const value = body[field]
            if(typeof value !== "string" || (field !== "avatar" && !value.trim())) {
                return res.status(400).json({message: `${field} maydoni noto'g'ri`})
            }
            updates[field] = value
        }
        if(Object.keys(updates).length === 0) {
            return res.status(400).json({message: "Yangilash uchun kamida bitta maydonni kiriting"})
        }

        if(updates.password !== undefined) {
            if(updates.password.length < 6 || bcrypt.truncates(updates.password)) {
                return res.status(400).json({message: "Parol kamida 6 ta belgidan iborat bo'lishi va 72 baytdan oshmasligi kerak"})
            }
            updates.password = await bcrypt.hash(updates.password, 10)
        }

        const user = await userModel.findByIdAndUpdate(
            id,
            {$set: updates},
            {returnDocument: "after", runValidators: true}
        ).select("-password -blockedUsers")

        if(!user) {
            return res.status(404).json({message: "Foydalanuvchi topilmadi"})
        }
        res.status(200).json({message: "Hisob yangilandi", user})
    }catch(e) {
        console.error(e)
        if(e.code === 11000) {
            return res.status(400).json({message: "Foydalanuvchi nomi yoki elektron pochta manzili band"})
        }
        if(e.name === "ValidationError" || e.name === "CastError") {
            return res.status(400).json({message: "Hisob ma'lumotlari noto'g'ri"})
        }
        res.status(500).json({message: "Serverda xatolik"})
    }
}

module.exports = {register, login, getAllUsers, searchUsers, updateUser}
