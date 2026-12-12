const mongoose = require("mongoose")
const commentModel = require("../models/commentModel")
const postModel = require("../models/postModel")

const USER_FIELDS = "username fullName avatar"
const TEXT_MAX = 500

// GET /comments/post/:postId: all comments of a post, oldest first
const getComments = async (req, res) => {
    try{
        const {postId} = req.params
        if(!mongoose.isValidObjectId(postId)) {
            return res.status(400).json({message: "Post id noto'g'ri"})
        }

        const postExists = await postModel.exists({_id: postId})
        if(!postExists) {
            return res.status(404).json({message: "Post topilmadi"})
        }

        const comments = await commentModel.find({post: postId})
            .sort({createdAt: 1})
            .populate("user", USER_FIELDS)

        res.status(200).json({message: "Izohlar", comments})
    }catch(e) {
        console.error(e)
        res.status(500).json({message: "Serverda xatolik"})
    }
}

// POST /comments/post/:postId  { text }
const createComment = async (req, res) => {
    try{
        const {postId} = req.params
        if(!mongoose.isValidObjectId(postId)) {
            return res.status(400).json({message: "Post id noto'g'ri"})
        }

        const text = typeof req.body?.text === "string" ? req.body.text.trim() : ""
        if(!text) {
            return res.status(400).json({message: "Izoh bo'sh bo'lmasin"})
        }
        if(text.length > TEXT_MAX) {
            return res.status(400).json({message: `Izoh ${TEXT_MAX} ta belgidan oshmasin`})
        }

        const postExists = await postModel.exists({_id: postId})
        if(!postExists) {
            return res.status(404).json({message: "Post topilmadi"})
        }

        const comment = await commentModel.create({post: postId, user: req.user.id, text})
        await comment.populate("user", USER_FIELDS)

        res.status(201).json({message: "Izoh qo'shildi", comment})
    }catch(e) {
        console.error(e)
        res.status(500).json({message: "Serverda xatolik"})
    }
}

// DELETE /comments/:id: the comment's author or the post's author can delete it
const deleteComment = async (req, res) => {
    try{
        const {id} = req.params
        if(!mongoose.isValidObjectId(id)) {
            return res.status(400).json({message: "Izoh id noto'g'ri"})
        }

        const comment = await commentModel.findById(id)
        if(!comment) {
            return res.status(404).json({message: "Izoh topilmadi"})
        }

        const isCommentAuthor = comment.user.toString() === req.user.id
        let isPostAuthor = false
        if(!isCommentAuthor) {
            const post = await postModel.findById(comment.post).select("user")
            isPostAuthor = Boolean(post) && post.user.toString() === req.user.id
        }
        if(!isCommentAuthor && !isPostAuthor) {
            return res.status(403).json({message: "Bu izohni o'chira olmaysiz"})
        }

        await comment.deleteOne()
        res.status(200).json({message: "Izoh o'chirildi"})
    }catch(e) {
        console.error(e)
        res.status(500).json({message: "Serverda xatolik"})
    }
}

module.exports = {getComments, createComment, deleteComment}
