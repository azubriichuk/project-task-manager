const express = require('express');
// mergeParams allows access to :taskId from the parent route
const router = express.Router({ mergeParams: true });
const auth = require('../middleware/auth');
const { getAll, create, update, remove } = require('../controllers/commentsController');

// all comment routes require a valid token
router.use(auth);

router.get('/', getAll);       // list all comments for a task
router.post('/', create);      // add a new comment
router.put('/:id', update);    // edit a comment (author only)
router.delete('/:id', remove); // delete a comment (author only)

module.exports = router;
