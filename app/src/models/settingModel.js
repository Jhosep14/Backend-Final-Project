import pool from "../db/postgres.js";

export async function getProfile(userId) {
    const { rows } = await pool.query(
        `SELECT user_name, user_last_name, user_email, user_image_key
     FROM public.user_info WHERE user_id = $1`,
        [userId]
    );
    return rows[0] ?? null;
}

export async function updateProfile(userId, firstName, lastName, email) {
    const { rowCount } = await pool.query(
        `UPDATE public.user_info
     SET user_name = $2, user_last_name = $3, user_email = $4
     WHERE user_id = $1`,
        [userId, firstName, lastName, email]
    );
    return rowCount === 1;
}

export async function getPasswordHash(userId) {
    const { rows } = await pool.query(
        `SELECT user_password_hash FROM public.user_info WHERE user_id = $1`,
        [userId]
    );
    return rows[0]?.user_password_hash ?? null;
}

export async function updatePassword(userId, oldHash, newHash) {
    const { rowCount } = await pool.query(
        `UPDATE public.user_info
     SET user_password_hash = $3
     WHERE user_id = $1 AND user_password_hash = $2`,
        [userId, oldHash, newHash]
    );
    return rowCount === 1;
}

export async function updatePhotoKey(userId, key) {
    const { rows } = await pool.query(
        `UPDATE public.user_info SET user_image_key = $2
     WHERE user_id = $1
     RETURNING old.user_image_key AS previous_key`,
        [userId, key]
    );
    return rows[0] ?? null;
}