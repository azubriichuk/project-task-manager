const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { getAll, create, update, updateStatus, remove } = require('../controllers/tasksController');

router.use(auth);
router.get('/', getAll);
router.post('/', create);
router.put('/:id/status', updateStatus);
router.put('/:id', update);
router.delete('/:id', remove);

module.exports = router;
