require("dotenv").config()

const express = require("express")
const cors = require("cors")
const fs = require("fs")
const path = require("path")
const connectDB = require("./config/db")
const userRoutes = require("./routes/userRoutes")
const reelRoutes = require("./routes/reelRoutes")
const postRoutes = require("./routes/postRoutes")
const seedLocalDemoReels = require("./utils/seedLocalDemoReels")

const PORT = process.env.PORT || 8000

const app = express()

app.use(express.json())
app.use(cors())

const uploadsDirectory = path.join(__dirname, "../uploads")
fs.mkdirSync(uploadsDirectory, { recursive: true })
app.use("/uploads", express.static(uploadsDirectory))
app.use("/demo-reels", express.static(path.join(__dirname, "../public/demo-reels")))

app.use("/users", userRoutes)
app.use("/reels", reelRoutes)
app.use("/posts", postRoutes)

const startServer = async () => {
    await connectDB()
    await seedLocalDemoReels()

    app.listen(PORT, () => {
        console.log(`Server running on http://localhost:${PORT}`)
    })
}

startServer().catch((error) => {
    console.error("Server ishga tushmadi:", error.message)
    process.exit(1)
})
