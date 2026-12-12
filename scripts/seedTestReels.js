const mongoose = require("mongoose")
const seedLocalDemoReels = require("../src/utils/seedLocalDemoReels")

const seedTestReels = async () => {
    require("dotenv").config()
    await mongoose.connect(process.env.MONGO_URI)
    try {
        await seedLocalDemoReels()
    } finally {
        await mongoose.disconnect()
    }
}

seedTestReels().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
})
