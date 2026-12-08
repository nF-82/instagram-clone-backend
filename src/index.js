require("dotenv").config()

const express = require("express")
const cors = require("cors")
const connectDB = require("./config/db")
const userRoutes = require("./routes/userRoutes")
const messageRoutes = require("./routes/messageRoutes")
const notificationRoutes = require("./routes/notificationRoutes")
const { createServer } = require("http")
const { setupSocket } = require("./socket")

const PORT = process.env.PORT || 8000

const app = express()

app.use(express.json())
app.use(cors())

connectDB()

app.use("/users", userRoutes)
app.use("/messages", messageRoutes)
app.use("/notifications", notificationRoutes)


const server = createServer(app)
setupSocket(server)
server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${server.address().port}`)
})
