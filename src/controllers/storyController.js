const storyModel = require("../models/storyModel")

const createStory = async (req, res) => {
    try{
        const {imageUrl} = req.body || {}

        if(typeof imageUrl !== "string" || !URL.canParse(imageUrl)) {
            return res.status(400).json({message: "Rasm havolasini kiriting"})
        }

        const {protocol} = new URL(imageUrl)
        if(protocol !== "http:" && protocol !== "https:") {
            return res.status(400).json({message: "Rasm havolasi HTTP yoki HTTPS bo'lishi kerak"})
        }

        const newStory = new storyModel({
            author: req.user.id,
            imageUrl: imageUrl.trim(),
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
        })

        await newStory.save()

        res.status(201).json({message: "Storis yaratildi", story: newStory})
    }catch(e) {
        console.error(e)
        res.status(500).json({message: "Serverda xatolik"})
    }
}

const getStories = async (req, res) => {
    try{
        const stories = await storyModel.find({expiresAt: {$gt: new Date()}})
            .sort({createdAt: -1})
            .populate("author", "username fullName avatar")

        res.status(200).json({message: "Barcha faol hikoyalar", stories})
    }catch(e) {
        console.error(e)
        res.status(500).json({message: "Serverda xatolik"})
    }
}

module.exports = {createStory, getStories}