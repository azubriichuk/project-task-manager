const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { getAll, create, update, updateStatus, remove } = require('../controllers/tasksController');

// all task routes require a valid token
router.use(auth);

router.get('/', getAll);           // list all tasks for the current user
router.post('/', create);          // create a new task
router.put('/:id/status', updateStatus); // update only the status field
router.put('/:id', update);        // full update of a task
router.delete('/:id', remove);     // delete a task

module.exports = router;
