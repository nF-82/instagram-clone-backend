const mongoose = require("mongoose")
const storyModel = require("../models/storyModel")
const userModel = require("../models/userModel")

// a photo sent from the device: "data:image/jpeg;base64,...".
// The front makes it smaller (about 1080px) before sending, so 3 MB is plenty.
const DATA_URL = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/
const DATA_URL_MAX = 3 * 1024 * 1024

const isHttpUrl = (value) => {
    if(!URL.canParse(value)) return false
    const {protocol} = new URL(value)
    return protocol === "http:" || protocol === "https:"
}

// POST /stories  { imageUrl }: new story, it lives for 24 hours.
// imageUrl is an http(s) link or a photo from the device (data URL).
const createStory = async (req, res) => {
    try{
        const imageUrl = typeof req.body?.imageUrl === "string" ? req.body.imageUrl.trim() : ""

        if(!imageUrl) {
            return res.status(400).json({message: "Rasm tanlang"})
        }
        if(imageUrl.startsWith("data:")) {
            if(imageUrl.length > DATA_URL_MAX) {
                return res.status(400).json({message: "Rasm juda katta, 3 MB dan kichigini tanlang"})
            }
            if(!DATA_URL.test(imageUrl)) {
                return res.status(400).json({message: "Faqat JPG, PNG yoki WEBP rasm joylash mumkin"})
            }
        } else if(!isHttpUrl(imageUrl)) {
            return res.status(400).json({message: "Rasm havolasi HTTP yoki HTTPS bo'lishi kerak"})
        }

        const newStory = new storyModel({
            author: req.user.id,
            imageUrl,
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
        })

        await newStory.save()
        await newStory.populate("author", "username fullName avatar")

        res.status(201).json({message: "Storis yaratildi", story: newStory})
    }catch(e) {
        console.error(e)
        res.status(500).json({message: "Serverda xatolik"})
    }
}

// GET /stories: stories of the last 24 hours, grouped by user.
// Only the users I follow and my own stories.
// "following" (ids of the users I follow) comes with Siddiq's follow task;
// while a user has no "following" yet, only their own stories are shown.
const getStories = async (req, res) => {
    try{
        // lean() returns the saved document as it is, so "following"
        // is read even before it is added to userModel's schema
        const me = await userModel.findById(req.user.id).select("following").lean()
        const following = Array.isArray(me?.following) ? me.following : []

        const filter = {
            expiresAt: {$gt: new Date()},
            author: {$in: [...following, req.user.id]}
        }

        // old to new inside each user: stories play in the order they were added
        const stories = await storyModel.find(filter)
            .sort({createdAt: 1})
            .populate("author", "username fullName avatar")

        // { userId: { user, stories: [...] } }
        const groups = new Map()
        for(const story of stories) {
            // the author's account was deleted
            if(!story.author) continue

            const key = story.author._id.toString()
            if(!groups.has(key)) {
                groups.set(key, {user: story.author, stories: []})
            }
            const item = {
                _id: story._id,
                imageUrl: story.imageUrl,
                likes: story.likes,
                createdAt: story.createdAt
            }
            // only the author sees how many people opened the story
            if(key === req.user.id) item.viewsCount = story.views.length
            groups.get(key).stories.push(item)
        }

        // my stories first, then the users whose last story is newest
        const lastDate = (group) => group.stories[group.stories.length - 1].createdAt
        const result = [...groups.values()].sort((a, b) => {
            if(a.user._id.toString() === req.user.id) return -1
            if(b.user._id.toString() === req.user.id) return 1
            return lastDate(b) - lastDate(a)
        })

        res.status(200).json({message: "Barcha faol storislar", stories: result})
    }catch(e) {
        console.error(e)
        res.status(500).json({message: "Serverda xatolik"})
    }
}

// POST /stories/:id/like: first press likes, second press removes the like
const toggleStoryLike = async (req, res) => {
    try{
        const {id} = req.params
        if(!mongoose.isValidObjectId(id)) {
            return res.status(400).json({message: "Storis id noto'g'ri"})
        }

        const story = await storyModel.findOne({_id: id, expiresAt: {$gt: new Date()}}).select("likes")
        if(!story) {
            return res.status(404).json({message: "Storis topilmadi"})
        }

        const liked = story.likes.some((userId) => userId.toString() === req.user.id)
        const updated = await storyModel.findByIdAndUpdate(
            id,
            liked ? {$pull: {likes: req.user.id}} : {$addToSet: {likes: req.user.id}},
            {returnDocument: "after"}
        ).select("likes")

        res.status(200).json({
            message: liked ? "Like olib tashlandi" : "Like bosildi",
            liked: !liked,
            likes: updated.likes.length
        })
    }catch(e) {
        console.error(e)
        res.status(500).json({message: "Serverda xatolik"})
    }
}

// DELETE /stories/:id: only the author can delete the story
const deleteStory = async (req, res) => {
    try{
        const {id} = req.params
        if(!mongoose.isValidObjectId(id)) {
            return res.status(400).json({message: "Storis id noto'g'ri"})
        }

        const story = await storyModel.findById(id).select("author")
        if(!story) {
            return res.status(404).json({message: "Storis topilmadi"})
        }
        if(story.author.toString() !== req.user.id) {
            return res.status(403).json({message: "Faqat o'z storisingizni o'chira olasiz"})
        }

        await story.deleteOne()
        res.status(200).json({message: "Storis o'chirildi"})
    }catch(e) {
        console.error(e)
        res.status(500).json({message: "Serverda xatolik"})
    }
}

// POST /stories/:id/view: "I opened this story". The author's own views are not counted.
const viewStory = async (req, res) => {
    try{
        const {id} = req.params
        if(!mongoose.isValidObjectId(id)) {
            return res.status(400).json({message: "Storis id noto'g'ri"})
        }

        // $addToSet: opening the same story again does not count twice
        const story = await storyModel.findOneAndUpdate(
            {_id: id, expiresAt: {$gt: new Date()}, author: {$ne: req.user.id}},
            {$addToSet: {views: req.user.id}}
        ).select("_id")

        if(!story) {
            const exists = await storyModel.exists({_id: id, expiresAt: {$gt: new Date()}})
            if(!exists) return res.status(404).json({message: "Storis topilmadi"})
        }
        res.status(200).json({message: "Ko'rildi"})
    }catch(e) {
        console.error(e)
        res.status(500).json({message: "Serverda xatolik"})
    }
}

// GET /stories/:id/viewers: who opened my story and which of them liked it.
// Only the author can see it.
const getStoryViewers = async (req, res) => {
    try{
        const {id} = req.params
        if(!mongoose.isValidObjectId(id)) {
            return res.status(400).json({message: "Storis id noto'g'ri"})
        }

        const story = await storyModel.findById(id)
            .select("author views likes")
            .populate("views", "username fullName avatar")
            .populate("likes", "username fullName avatar")
        if(!story) {
            return res.status(404).json({message: "Storis topilmadi"})
        }
        if(story.author.toString() !== req.user.id) {
            return res.status(403).json({message: "Faqat o'z storisingizni ko'rganlarni ko'ra olasiz"})
        }

        // everyone who opened it, plus likes from before views were counted
        const people = new Map()
        for(const user of story.views.filter(Boolean)) {
            people.set(user._id.toString(), {user, liked: false})
        }
        for(const user of story.likes.filter(Boolean)) {
            people.set(user._id.toString(), {user, liked: true})
        }

        // likes first, then the newest views
        const viewers = [...people.values()].reverse().sort((a, b) => b.liked - a.liked)
        res.status(200).json({message: "Ko'rganlar", viewers, likes: story.likes.length})
    }catch(e) {
        console.error(e)
        res.status(500).json({message: "Serverda xatolik"})
    }
}

module.exports = {createStory, getStories, toggleStoryLike, deleteStory, viewStory, getStoryViewers}
