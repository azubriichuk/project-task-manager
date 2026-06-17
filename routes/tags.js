const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { getAll } = require('../controllers/tagsController');

router.use(auth);
router.get('/', getAll);

module.exports = router;
