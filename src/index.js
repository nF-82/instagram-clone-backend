require("dotenv").config()

const express = require("express")
const cors = require("cors")
const connectDB = require("./config/db")
const userRoutes = require("./routes/userRoutes")
const postRoutes = require("./routes/postRoutes")
const storyRoutes = require("./routes/storyRoutes")
const commentRoutes = require("./routes/commentRoutes")

const PORT = process.env.PORT || 8000

const app = express()

// 5mb: a story photo from the device comes inside the JSON body
app.use(express.json({ limit: "5mb" }))
app.use(cors())

connectDB()

app.use("/users", userRoutes)
app.use("/posts", postRoutes)
app.use("/stories", storyRoutes)
app.use("/comments", commentRoutes)


app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`)
})
