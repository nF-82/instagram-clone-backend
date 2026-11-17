require("dotenv").config()

const express = require("express")
const cors = require("cors")
const connectDB = require("./config/db")
const userRoutes = require("./routes/userRoutes")

const PORT = process.env.PORT || 8000

const app = express()

app.use(express.json())
app.use(cors())

connectDB()

app.use("/users", userRoutes)


app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`)
})
