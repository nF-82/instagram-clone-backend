const router = require('express').Router()
const authMiddleware = require('../middleware/authMiddleware')
const controller = require('../controllers/notificationController')
router.use(authMiddleware)
router.get('/:id/post', controller.post)
router.get('/', controller.list)
router.patch('/read', controller.readAll)
module.exports = router
