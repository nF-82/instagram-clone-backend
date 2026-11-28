const bcrypt = require("bcryptjs")
const userModel = require("../models/userModel")
const jwt = require("jsonwebtoken")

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
        const {login, password} = req.body;
        if(!login || !password) {
            return res.status(400).json({message: "Barcha maydonlarni to'ldir!"})
        }

        const checkUser = await userModel.findOne({ $or: [{username: login}, {email: login}] })

        if(!checkUser) {
            return res.status(400).json({message: "Login yoki parol noto'g'ri"})
        }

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

module.exports = {register, login}
