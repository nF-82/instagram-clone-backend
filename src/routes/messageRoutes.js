const router = require('express').Router()
const authMiddleware = require('../middleware/authMiddleware')
const controller = require('../controllers/messageController')
const multer = require('multer')
const mb = 1024 * 1024
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: 10 * mb, fields: 4, fieldSize: 32 * 1024 },
}).single('media')

// Accept both existing JSON clients and binary uploads. No local file path is stored.
function readMedia(req, res, next) {
  if (!req.is('multipart/form-data')) return next()
  upload(req, res, error => {
    if (error?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'Fayl 10 MB dan oshmasligi kerak' })
    if (error || !req.file?.size) return res.status(400).json({ message: 'Faylni o‘qib bo‘lmadi' })
    const { mimetype, size, buffer } = req.file
    const kind = mimetype.split('/')[0]
    if (!['image', 'video'].includes(kind) || kind !== req.body.kind) {
      return res.status(400).json({ message: 'Rasm yoki video turi mos kelmadi' })
    }
    if (kind === 'image' && size > 5 * mb) return res.status(413).json({ message: 'Rasm 5 MB dan oshmasligi kerak' })
    req.body.mediaUrl = `data:${mimetype};base64,${buffer.toString('base64')}`
    next()
  })
}

router.use(authMiddleware)
router.get('/saved/list', controller.saved)
router.put('/saved/:messageId', controller.saved)
router.delete('/saved/:messageId', controller.saved)
router.get('/', controller.conversations)
router.get('/:userId', controller.history)
router.post('/:userId', readMedia, controller.send)
router.patch('/:userId/read', controller.markRead)
router.patch('/message/:messageId', controller.edit)
router.delete('/message/:messageId', controller.remove)
router.post('/message/:messageId/react', controller.react)
router.post('/block/:userId', controller.toggleBlock)
router.delete('/conversation/:userId', controller.deleteConversation)
module.exports = router
