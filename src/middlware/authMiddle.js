const jwt = require("jsonwebtoken")
const User = require("../models/userModel")

module.exports = permission => async (req, res, next) => {
    const match = /^Bearer (\S+)$/i.exec(req.get("authorization") || "")
    if (!match) return res.status(401).json({ message: "Token talab qilinadi" })

    let decoded
    try {
        decoded = jwt.verify(match[1], process.env.JWT_SECRET)
    } catch (error) {
        if (!(error instanceof jwt.JsonWebTokenError)) throw error
        return res.status(401).json({ message: "Token yaroqsiz" })
    }

    if (!/^[0-9a-f]{24}$/i.test(decoded?.userId)) {
        return res.status(401).json({ message: "Token yaroqsiz" })
    }
    const user = await User.findById(decoded.userId)
    if (!user) return res.status(401).json({ message: "Hisob topilmadi" })
    if (permission && user.role !== "admin" && !user.permissions.includes(permission)) {
        return res.status(403).json({ message: "Ruxsat yetarli emas" })
    }

    req.user = user
    next()
}
