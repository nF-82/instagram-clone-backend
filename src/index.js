require("dotenv").config()

const { createServer } = require("http")
const express = require("express")
const cors = require("cors")
const fs = require("fs")
const path = require("path")
const connectDB = require("./config/db")
const { setupSocket } = require("./socket")
const userRoutes = require("./routes/userRoutes")
const postRoutes = require("./routes/postRoutes")
const storyRoutes = require("./routes/storyRoutes")
const commentRoutes = require("./routes/commentRoutes")
const messageRoutes = require("./routes/messageRoutes")
const notificationRoutes = require("./routes/notificationRoutes")
const reelRoutes = require("./routes/reelRoutes")
const seedLocalDemoReels = require("./utils/seedLocalDemoReels")

const PORT = process.env.PORT || 8000

const app = express()

app.use(cors())
// chat media comes as base64 inside the JSON body, so /messages gets a bigger
// limit; it is mounted before the global parser, which would reject it at 5mb
app.use("/messages", express.json({ limit: "14mb" }), messageRoutes)
// 5mb: a story photo from the device comes inside the JSON body
app.use(express.json({ limit: "5mb" }))

// uploaded reel videos and the local demo reels are served as static files
const uploadsDirectory = path.join(__dirname, "../uploads")
fs.mkdirSync(uploadsDirectory, { recursive: true })
app.use("/uploads", express.static(uploadsDirectory))
app.use("/demo-reels", express.static(path.join(__dirname, "../public/demo-reels")))

app.use("/users", userRoutes)
app.use("/posts", postRoutes)
app.use("/stories", storyRoutes)
app.use("/comments", commentRoutes)
app.use("/notifications", notificationRoutes)
app.use("/reels", reelRoutes)

// socket.io (realtime chat) shares the same port as the HTTP API
const server = createServer(app)
setupSocket(server)

const startServer = async () => {
    await connectDB()
    // only seeds when the database is a local nf82-instagram
    await seedLocalDemoReels()

    server.listen(PORT, () => {
        console.log(`Server running on http://localhost:${PORT}`)
    })
}

startServer().catch((error) => {
    console.error("Server ishga tushmadi:", error.message)
    process.exit(1)
})
