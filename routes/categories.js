const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { getAll, create, update, remove } = require('../controllers/categoriesController');

// all category routes require a valid token
router.use(auth);

router.get('/', getAll);       // list all categories for the current user
router.post('/', create);      // create a new category
router.put('/:id', update);    // update category name or color
router.delete('/:id', remove); // delete a category

module.exports = router;
