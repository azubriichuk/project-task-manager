const express = require('express');
// mergeParams allows access to :taskId from the parent route
const router = express.Router({ mergeParams: true });
const auth = require('../middleware/auth');
const { getAll, create, update, remove, reorder } = require('../controllers/subtasksController');

// all subtask routes require a valid token
router.use(auth);

router.get('/', getAll);          // list all subtasks for a task
router.post('/', create);         // add a new subtask
router.put('/reorder', reorder);  // update positions of multiple subtasks at once
router.put('/:id', update);       // update a single subtask
router.delete('/:id', remove);    // delete a subtask

module.exports = router;
