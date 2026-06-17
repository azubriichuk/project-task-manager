const express = require('express');
const router = express.Router({ mergeParams: true });
const auth = require('../middleware/auth');
const { getAll, create, update, remove, reorder } = require('../controllers/subtasksController');

router.use(auth);
router.get('/', getAll);
router.post('/', create);
router.put('/reorder', reorder);
router.put('/:id', update);
router.delete('/:id', remove);

module.exports = router;
