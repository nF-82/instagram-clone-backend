require("dotenv").config()

const express = require("express")
const cors = require("cors")
const connectDB = require("./config/db")
const userRoutes = require("./routes/userRoutes")

const { createServer } = require("http")
const { setupSocket } = require("./socket")
const messageRoutes = require("./routes/messageRoutes")
const notificationRoutes = require("./routes/notificationRoutes")

const app = express()
app.use(cors())
// Chat media is sent as base64 data URLs, beyond Express's 100 KB default limit.
app.use("/messages", express.json({ limit: "14mb" }), messageRoutes)
app.use(express.json())
app.use("/users", userRoutes)
app.use("/notifications", notificationRoutes)

app.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    if (error.code === 11000) {
        return res.status(400).json({ message: "Username yoki email band" })
    }
    if (error.name === "CastError" || error.name === "ValidationError" || error.status === 400) {
        return res.status(400).json({ message: "So'rov ma'lumotlari noto'g'ri" })
    }
    if (error.status === 413) return res.status(413).json({ message: "So'rov hajmi juda katta" })
    console.error("Server xatosi", error.name)
    res.status(500).json({ message: "Serverda xatolik" })
})

if (require.main === module) {
    const port = process.env.PORT || 8000
    async function start() {
        if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET sozlanmagan")
        await connectDB()
        const server = createServer(app)
        setupSocket(server)
        server.listen(port, () => console.log(`Server running on http://localhost:${server.address().port}`))
    }
    start().catch(error => {
        console.error("Server ishga tushmadi:", error.name)
        process.exitCode = 1
    })
}

module.exports = app
