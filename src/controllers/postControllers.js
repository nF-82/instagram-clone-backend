const postModel = require("../models/postModel")

const createPost = async (req, res) => {
    try {
        const { image, caption } = req.body

        const post = await postModel.create({
            image,
            caption
        })

        res.status(201).json({message: "Post created successfully", post})

    } catch (error) {
        res.status(500).json({message: "error"})
    }
}       

module.exports = { createPost }