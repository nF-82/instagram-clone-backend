const crypto = require("crypto")
const bcrypt = require("bcryptjs")
const mongoose = require("mongoose")
const userModel = require("../models/userModel")
const reelModel = require("../models/reelModel")

const demoReels = [
    {
        demoKey: "nf82-local-demo-one",
        video: "/demo-reels/demo-one.mp4",
        caption: "NF-82 demo video 1"
    },
    {
        demoKey: "nf82-local-demo-two",
        video: "/demo-reels/demo-two.mp4",
        caption: "NF-82 demo video 2"
    }
]

const seedLocalDemoReels = async () => {
    const connection = mongoose.connection
    const localHosts = new Set(["localhost", "127.0.0.1", "::1"])

    if (connection.name !== "nf82-instagram" || !localHosts.has(connection.host)) {
        return
    }

    let author = await userModel.findOne().sort({ createdAt: 1 })
    if (!author) {
        author = await userModel.create({
            username: "nf82_demo",
            fullName: "NF-82 Demo",
            email: "nf82-demo@local.invalid",
            password: await bcrypt.hash(crypto.randomUUID(), 10)
        })
    }

    await Promise.all(demoReels.map(({ demoKey, video, caption }) => reelModel.updateOne(
        { demoKey },
        { $setOnInsert: { demoKey, user: author._id, video, caption } },
        { upsert: true }
    )))
    console.log("Mahalliy demo reellar tayyor")
}

module.exports = seedLocalDemoReels