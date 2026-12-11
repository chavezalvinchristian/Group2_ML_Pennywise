/**
 * js/crud/goals.js
 * CRUD operations for individual PHP savings goals and balance contributions.
 */

import { dbSelect, dbInsert, dbUpdate, dbDelete } from "../database.js";

export async function fetchGoals(userId) {
    return await dbSelect("savings_goals", userId, "target_date", true);
}

export async function createGoal(userId, { goal_name, target_amount_php, current_amount_php = 0, target_date }) {
    return await dbInsert("savings_goals", {
        user_id: userId,
        goal_name: goal_name.trim(),
        target_amount_php: Number(Number(target_amount_php).toFixed(2)),
        current_amount_php: Number(Number(current_amount_php).toFixed(2)),
        target_date: target_date || null,
    });
}

export async function contributeToGoal(userId, goal, addAmountPHP) {
    const newCurrent = Number((Number(goal.current_amount_php) + Number(addAmountPHP)).toFixed(2));
    return await dbUpdate("savings_goals", "goal_id", goal.goal_id, userId, {
        current_amount_php: Math.max(0, newCurrent),
    });
}

export async function deleteGoal(userId, goalId) {
    return await dbDelete("savings_goals", "goal_id", goalId, userId);
}
