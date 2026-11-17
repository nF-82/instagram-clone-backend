const bcrypt = require("bcryptjs")
const userModel = require("../models/userModel")

const register = async (req, res) => {
    try{
        const {username, fullName, email, password, avatar } = req.body;
        if(!username || !fullName || !email || !password) {
            return res.status(400).json({message: "Barcha maydonlarni to'ldir!"})
        }

        // findOne returns null when nothing is found (find returns [] which is always truthy)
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

        res.status(201).json({message: "Accaunt yaratildi", user})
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

        res.status(200).json({message: "Xush kelibsiz", user})
    }catch(e) {
        console.error(e)
        res.status(500).json({message: "Serverda xatolik"})
    }
}

module.exports = {register, login}
