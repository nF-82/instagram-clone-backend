const router = require('express').Router()
const auth = require('../middleware/authMiddleware')
const controller = require('../controllers/messageController')
router.use(auth)
router.get('/', controller.conversations)
router.get('/:userId', controller.history)
router.post('/:userId', controller.send)
module.exports = router
