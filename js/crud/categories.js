/**
 * js/crud/categories.js
 * CRUD operations for user-defined custom PHP categories (PostgreSQL `categories` table).
 */

import { dbSelect, dbInsert, dbUpdate, dbDelete } from "../database.js";

export async function fetchCategories(userId) {
    return await dbSelect("categories", userId, "name", true);
}

export async function createCategory(userId, { name, type = "expense", icon_key = "tag" }) {
    const cleanName = String(name || "").trim();
    if (!cleanName) throw new Error("Category name cannot be empty.");

    const existing = await fetchCategories(userId);
    const dup = existing.find(
        (c) => c.name.toLowerCase() === cleanName.toLowerCase() && c.type === type
    );
    if (dup) throw new Error(`Custom category "${cleanName}" (${type}) already exists.`);

    return await dbInsert("categories", {
        user_id: userId,
        name: cleanName,
        type,
        icon_key: icon_key || "tag",
    });
}

export async function updateCategory(userId, categoryId, { name, type, icon_key }) {
    const cleanName = String(name || "").trim();
    if (!cleanName) throw new Error("Category name cannot be empty.");

    return await dbUpdate("categories", "category_id", categoryId, userId, {
        name: cleanName,
        type,
        icon_key: icon_key || "tag",
    });
}

export async function deleteCategory(userId, categoryId) {
    return await dbDelete("categories", "category_id", categoryId, userId);
}
