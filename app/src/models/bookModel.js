import pool from "../db/postgres.js";
import { bookCovers } from "./bookCovers.js";

// Your database currently has no series column.
const seriesNames = ["Gateway", "Voices", "Ready For"];

export async function getBooksForViewer({ userId, role }, bookId = null) {
  const { rows } = await pool.query(`
    SELECT
      b.book_id AS id,
      b.book_name AS "recordTitle",
      b.book_level AS level,
      b.book_code AS code,
      NULLIF(btrim(b.book_pdf_key), '') AS "pdfKey"
    FROM public.book_info AS b
    WHERE ($3::int IS NULL OR b.book_id = $3)
      AND (
        $1::text = 'admin'
        OR EXISTS (
          SELECT 1
          FROM public.classes AS c
          WHERE c.book_id = b.book_id
            AND (
              ($1 = 'teacher' AND c.teacher_id = $2)
              OR ($1 = 'student' AND c.class_id = (
                SELECT u.class_id FROM public.users AS u WHERE u.user_id = $2
              ))
            )
        )
      )
    ORDER BY b.book_level, b.book_id
  `, [role, userId, bookId]);

  return rows.map((book) => {
    const cover = bookCovers[book.code];
    const title = cover && book.recordTitle === `${book.level} Student Book`
      ? cover.title
      : book.recordTitle;

    return {
      ...book,
      title,
      cover,
      series: seriesNames.find((series) =>
        title.toLowerCase().startsWith(series.toLowerCase())
      ) ?? null,
    };
  });
}

export function findBooks(
  books,
  { search = "", series = "All" } = {}
) {
  const searchTerm = search.toLowerCase();

  return books.filter((book) => {
    const matchesSeries =
      series === "All" || book.series === series;

    const matchesSearch = [book.title, book.recordTitle, book.level, book.series]
      .join(" ")
      .toLowerCase()
      .includes(searchTerm);

    return matchesSeries && matchesSearch;
  });
}
