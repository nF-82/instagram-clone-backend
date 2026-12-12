const express = require("express")
const router = express.Router()

const {createStory, getStories, toggleStoryLike, deleteStory, viewStory, getStoryViewers} = require("../controllers/storyController")
const authMiddleware = require("../middleware/authMiddleware")

router.use(authMiddleware)

router.get("/", getStories)
router.post("/", createStory)
router.post("/:id/like", toggleStoryLike)
router.delete("/:id", deleteStory)
router.post("/:id/view", viewStory)
router.get("/:id/viewers", getStoryViewers)

module.exports = router
