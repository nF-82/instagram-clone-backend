const mongoose = require("mongoose")
const postModel = require("../models/postModel")
const commentModel = require("../models/commentModel")

// fields of the author shown next to a post (never the password)
const USER_FIELDS = "username fullName avatar"

// true only for http:// and https:// links
const isHttpUrl = (value) => {
    if(typeof value !== "string" || !URL.canParse(value.trim())) return false
    const {protocol} = new URL(value.trim())
    return protocol === "http:" || protocol === "https:"
}

const MAX_IMAGES = 10

// POST /posts  { images: [url, ...], caption }  (or the old way: { image: url })
// new post of the logged-in user, 1-10 photos
const createPost = async (req, res) => {
    try{
        const {image, images, caption} = req.body || {}

        // one list for both ways of sending
        const list = Array.isArray(images) ? images : (image ? [image] : [])

        if(list.length === 0) {
            return res.status(400).json({message: "Rasm havolasini kiriting"})
        }
        if(list.length > MAX_IMAGES) {
            return res.status(400).json({message: `Ko'pi bilan ${MAX_IMAGES} ta rasm joylash mumkin`})
        }
        if(!list.every(isHttpUrl)) {
            return res.status(400).json({message: "Rasm havolasi http:// yoki https:// bilan boshlanishi kerak"})
        }

        const urls = list.map((url) => url.trim())
        const newPost = await postModel.create({
            user: req.user.id,
            image: urls[0],
            images: urls,
            caption: typeof caption === "string" ? caption : ""
        })
        await newPost.populate("user", USER_FIELDS)

        res.status(201).json({message: "Post joylandi", post: {...newPost.toObject(), commentsCount: 0}})
    }catch(e) {
        console.error(e)
        if(e.name === "ValidationError") {
            return res.status(400).json({message: "Post ma'lumotlari noto'g'ri"})
        }
        res.status(500).json({message: "Serverda xatolik"})
    }
}

// GET /posts/feed?limit=10&before=<date>
// all posts, newest first. "before" is the date of the last post already shown:
// the front sends it to get the next part while the user scrolls down.
const getFeed = async (req, res) => {
    try{
        const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 30)
        const filter = {}

        if(req.query.before) {
            const before = new Date(req.query.before)
            if(isNaN(before.getTime())) {
                return res.status(400).json({message: "before sanasi noto'g'ri"})
            }
            filter.createdAt = {$lt: before}
        }

        // one extra post tells us whether there is a next part
        const posts = await postModel.find(filter)
            .sort({createdAt: -1})
            .limit(limit + 1)
            .populate("user", USER_FIELDS)

        const hasMore = posts.length > limit
        if(hasMore) posts.pop()

        // number of comments of every post, counted in one query
        const counts = await commentModel.aggregate([
            {$match: {post: {$in: posts.map((post) => post._id)}}},
            {$group: {_id: "$post", count: {$sum: 1}}}
        ])
        const countByPost = new Map(counts.map((item) => [item._id.toString(), item.count]))

        const result = posts.map((post) => ({
            ...post.toObject(),
            commentsCount: countByPost.get(post._id.toString()) || 0
        }))

        res.status(200).json({message: "Lenta", posts: result, hasMore})
    }catch(e) {
        console.error(e)
        res.status(500).json({message: "Serverda xatolik"})
    }
}

// DELETE /posts/:id: only the author can delete the post
const deletePost = async (req, res) => {
    try{
        const {id} = req.params
        if(!mongoose.isValidObjectId(id)) {
            return res.status(400).json({message: "Post id noto'g'ri"})
        }

        const post = await postModel.findById(id)
        if(!post) {
            return res.status(404).json({message: "Post topilmadi"})
        }
        if(post.user.toString() !== req.user.id) {
            return res.status(403).json({message: "Faqat o'z postingizni o'chira olasiz"})
        }

        await post.deleteOne()
        // comments without their post are not needed anymore
        await commentModel.deleteMany({post: post._id})
        res.status(200).json({message: "Post o'chirildi"})
    }catch(e) {
        console.error(e)
        res.status(500).json({message: "Serverda xatolik"})
    }
}

// POST /posts/:id/like: first press likes, second press removes the like
const toggleLike = async (req, res) => {
    try{
        const {id} = req.params
        if(!mongoose.isValidObjectId(id)) {
            return res.status(400).json({message: "Post id noto'g'ri"})
        }

        const post = await postModel.findById(id).select("likes")
        if(!post) {
            return res.status(404).json({message: "Post topilmadi"})
        }

        const liked = post.likes.some((userId) => userId.toString() === req.user.id)

        // $addToSet / $pull change only the likes array, so two quick presses
        // from different users do not overwrite each other
        const updated = await postModel.findByIdAndUpdate(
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

// GET /posts/:id/likes: the users who liked the post, the newest like first
const getPostLikes = async (req, res) => {
    try{
        const {id} = req.params
        if(!mongoose.isValidObjectId(id)) {
            return res.status(400).json({message: "Post id noto'g'ri"})
        }

        const post = await postModel.findById(id).select("likes").populate("likes", USER_FIELDS)
        if(!post) {
            return res.status(404).json({message: "Post topilmadi"})
        }

        // likes are added to the end of the array, so reverse = newest first;
        // filter: accounts deleted since then come back as null
        const users = post.likes.filter(Boolean).reverse()
        res.status(200).json({message: "Yoqtirganlar", users})
    }catch(e) {
        console.error(e)
        res.status(500).json({message: "Serverda xatolik"})
    }
}

module.exports = {createPost, getFeed, deletePost, toggleLike, getPostLikes}
