const router = require('express').Router()
const auth = require('../middleware/authMiddleware')
const controller = require('../controllers/notificationController')
router.use(auth)
router.get('/', controller.list)
router.patch('/read', controller.readAll)
module.exports = router
