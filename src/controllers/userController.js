const bcrypt = require("bcryptjs")
const mongoose = require("mongoose")
const userModel = require("../models/userModel")
const postModel = require("../models/postModel")
const reelModel = require("../models/reelModel")
const jwt = require("jsonwebtoken")

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id)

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

const getUserProfile = async (req, res) => {
    try {
        const { username } = req.params
        const user = await userModel.findOne({ username }).select("-password").lean()
        if (!user) {
            return res.status(404).json({ message: "Foydalanuvchi topilmadi" })
        }

        const [postsCount, reelsCount] = await Promise.all([
            postModel.countDocuments({ user: user._id }),
            reelModel.countDocuments({ user: user._id })
        ])

        res.status(200).json({
            message: "Profil ma'lumoti",
            profile: {
                ...user,
                postsCount,
                reelsCount,
                followersCount: (user.followers || []).length,
                followingCount: (user.following || []).length,
                isFollowing: (user.followers || []).some((id) => id.toString() === req.user.id),
                isOwnProfile: user._id.toString() === req.user.id
            }
        })
    } catch (error) {
        console.error(error)
        res.status(500).json({ message: "Serverda xatolik yuz berdi" })
    }
}

const toggleFollow = async (req, res) => {
    try {
        const { id } = req.params
        if (!isValidId(id)) {
            return res.status(400).json({ message: "User ID noto'g'ri" })
        }
        if (id === req.user.id) {
            return res.status(400).json({ message: "O'zingizni kuzata olmaysiz" })
        }

        const target = await userModel.findById(id).select("_id followers")
        if (!target) {
            return res.status(404).json({ message: "Foydalanuvchi topilmadi" })
        }

        const isFollowing = target.followers.some((followerId) => followerId.toString() === req.user.id)
        if (isFollowing) {
            await Promise.all([
                userModel.findByIdAndUpdate(id, { $pull: { followers: req.user.id } }),
                userModel.findByIdAndUpdate(req.user.id, { $pull: { following: id } })
            ])
        } else {
            await Promise.all([
                userModel.findByIdAndUpdate(id, { $addToSet: { followers: req.user.id } }),
                userModel.findByIdAndUpdate(req.user.id, { $addToSet: { following: id } })
            ])
        }

        const updated = await userModel.findById(id).select("followers")
        res.status(200).json({
            message: isFollowing ? "Kuzatuv bekor qilindi" : "Foydalanuvchi kuzatildi",
            following: !isFollowing,
            followersCount: updated.followers.length
        })
    } catch (error) {
        console.error(error)
        res.status(500).json({ message: "Serverda xatolik yuz berdi" })
    }
}

module.exports = { register, login, getAllUsers, getUserProfile, toggleFollow }
