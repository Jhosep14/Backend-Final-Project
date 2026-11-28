import pool from "../db/postgres.js";

export async function findUserByEmail(email) {
    const { rows } = await pool.query(
        `
      SELECT
        user_id AS id,
        user_password_hash AS "passwordHash"
      FROM public.user_info
      WHERE lower(user_email) = lower($1)
      LIMIT 1
    `,
        [email]
    );

    return rows[0] ?? null;
}