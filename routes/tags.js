const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { getAll } = require('../controllers/tagsController');

// all tag routes require a valid token
router.use(auth);

router.get('/', getAll); // list all tags for the current user

module.exports = router;
