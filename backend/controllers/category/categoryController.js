import Category from "../../models/categoryModel.js";
import { softDeleteById, restoreById, getTrashListQuery, mapWithRecordStatus, TRASH_SUCCESS_MESSAGE, RESTORE_SUCCESS_MESSAGE } from "../../utils/softDelete.js";
// Create Category
export const createCategory = async (req, res) => {
    try {
        const { name, commission } = req.body;
        if (!name) {
            return res.status(400).send({ success: false, message: 'Category name is required' });
        }
        const existingCategory = await Category.findOne({ name });
        if (existingCategory) {
            return res.status(409).send({ success: false, message: 'Category already exists' });
        }
        const commissionValue = Number(commission);
        const newCategory = await new Category({
            name: String(name).trim(),
            commission: Number.isFinite(commissionValue) ? commissionValue : 0,
        }).save();
        res.status(201).send({ success: true, message: 'Category created successfully', category: newCategory });
    } catch (error) {
        console.error(error);
        res.status(500).send({ success: false, message: 'Error in creating category', error });
    }
};

// Get All Categories
export const getAllCategories = async (req, res) => {
    try {
        const { filter, options } = getTrashListQuery(req);
        const categories = await Category.find(filter).setOptions(options);
        res.status(200).send({ success: true, message: 'All categories fetched', categories: mapWithRecordStatus(categories) });
    } catch (error) {
        console.error(error);
        res.status(500).send({ success: false, message: 'Error in getting all categories', error });
    }
};

// Get Single Category
export const getCategoryById = async (req, res) => {
    try {
        const category = await Category.findById(req.params.id);
        if (!category) {
            return res.status(404).send({ success: false, message: 'Category not found' });
        }
        res.status(200).send({ success: true, message: 'Category fetched successfully', category });
    } catch (error) {
        console.error(error);
        res.status(500).send({ success: false, message: 'Error in getting category', error });
    }
};

// Update Category
export const updateCategory = async (req, res) => {
    try {
        const { name, commission } = req.body;
        const category = await Category.findByIdAndUpdate(
            req.params.id,
            { name, commission },
            { new: true, runValidators: true }
        );
        if (!category) {
            return res.status(404).send({ success: false, message: 'Category not found' });
        }
        res.status(200).send({ success: true, message: 'Category updated successfully', category });
    } catch (error) {
        console.error(error);
        res.status(500).send({ success: false, message: 'Error in updating category', error });
    }
};

// Trash Category (soft delete)
export const deleteCategory = async (req, res) => {
    try {
        const category = await softDeleteById(Category, req.params.id, req.user?._id);
        if (!category) {
            return res.status(404).send({ success: false, message: 'Category not found' });
        }
        res.status(200).send({ success: true, message: TRASH_SUCCESS_MESSAGE });
    } catch (error) {
        console.error(error);
        res.status(500).send({ success: false, message: 'Error in moving category to trash', error });
    }
};

// Restore Category from trash
export const restoreCategory = async (req, res) => {
    try {
        const restoredCategory = await restoreById(Category, req.params.id);
        if (!restoredCategory) {
            return res.status(404).send({ success: false, message: 'Category not found in trash.' });
        }
        res.status(200).send({
            success: true,
            message: RESTORE_SUCCESS_MESSAGE,
            category: mapWithRecordStatus([restoredCategory])[0],
        });
    } catch (error) {
        console.error(error);
        res.status(500).send({ success: false, message: 'Error in restoring category', error });
    }
};