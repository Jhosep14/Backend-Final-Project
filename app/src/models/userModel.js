import pool from "../db/postgres.js";

export async function findUserByEmail(email) {
  const { rows } = await pool.query(
    `
      SELECT
        user_id AS id,
        user_name AS "userName",
        user_password_hash AS "passwordHash"
      FROM public.user_info
      WHERE lower(user_email) = lower($1)
      LIMIT 1
    `,
    [email]
  );

  return rows[0] ?? null;
}

export async function findUserRole(userId) {
  const { rows } = await pool.query(
    `SELECT r.role_name AS role
     FROM public.users AS u
     JOIN public.roles AS r ON r.role_id = u.role_id
     WHERE u.user_id = $1`,
    [userId]
  );

  return rows[0]?.role ?? null;
}
