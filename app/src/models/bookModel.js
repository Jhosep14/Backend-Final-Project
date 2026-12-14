import pool from "../db/postgres.js";

function bookCover(row) {
  return row.coverKey ? {
    src: row.coverKey,
    srcset: row.coverSrcset,
    width: row.coverWidth,
    height: row.coverHeight,
    title: row.recordTitle,
  } : null;
}

// Public pages show cover metadata only, never PDF keys or signed book URLs.
export async function getBookCovers() {
  const { rows } = await pool.query(`
    SELECT book_name AS "recordTitle",
      NULLIF(btrim(book_cover_key), '') AS "coverKey",
      NULLIF(btrim(book_cover_srcset), '') AS "coverSrcset",
      book_cover_width AS "coverWidth", book_cover_height AS "coverHeight"
    FROM public.book_info
    WHERE NULLIF(btrim(book_cover_key), '') IS NOT NULL
    ORDER BY book_level, book_id
  `);

  return rows.map(bookCover);
}

export async function getBooksForViewer({ userId, role }, bookId = null) {
  const { rows } = await pool.query(`
    SELECT
      b.book_id AS id,
      b.book_name AS "recordTitle",
      b.book_level AS level,
      b.book_code AS code,
      NULLIF(btrim(b.book_pdf_key), '') AS "pdfKey",
      NULLIF(btrim(b.book_cover_key), '') AS "coverKey",
      NULLIF(btrim(b.book_cover_srcset), '') AS "coverSrcset",
      b.book_cover_width AS "coverWidth",
      b.book_cover_height AS "coverHeight",
      s.series_name AS series
    FROM public.book_info AS b
    LEFT JOIN public.book_series AS s ON s.series_id = b.series_id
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

  return rows.map((row) => ({
    id: row.id,
    recordTitle: row.recordTitle,
    title: row.recordTitle,
    level: row.level,
    code: row.code,
    pdfKey: row.pdfKey,
    series: row.series,
    cover: bookCover(row),
  }));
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
