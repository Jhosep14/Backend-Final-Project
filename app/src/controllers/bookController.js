import supabase from "../db/supabase.js";
import { findBooks, getBooksForViewer } from "../models/bookModel.js";
import { showNotFound } from "./errorController.js";

const pdfs = supabase.storage.from(process.env.SUPABASE_BOOKS_BUCKET || "book-pdfs");

export async function showBooks(req, res) {
  const { search, series: requestedSeries } = res.locals.bookFilters;

  const allBooks = await getBooksForViewer({
    userId: req.session.userId,
    role: res.locals.viewerRole,
  });

  const series = [
    "All",
    ...new Set(allBooks.map((book) => book.series).filter(Boolean)),
  ];

  const activeSeries = series.includes(requestedSeries)
    ? requestedSeries
    : "All";

  // Filter the records already retrieved from PostgreSQL.
  const books = findBooks(allBooks, {
    search,
    series: activeSeries,
  });

  res.render("books", {
    title: "Course books",
    books,
    allBooks,
    series,
    activeSeries,
    search,
  });
}

export async function openBook(req, res) {
  const { bookId } = req.params;
  if (!/^[1-9]\d{0,9}$/.test(bookId) || Number(bookId) > 2147483647) {
    return showNotFound(req, res);
  }

  const [book] = await getBooksForViewer({
    userId: req.session.userId,
    role: res.locals.viewerRole,
  }, bookId);

  if (!book?.pdfKey) return showNotFound(req, res);

  const { data, error } = await pdfs.createSignedUrl(book.pdfKey, 300);
  if (error || !data?.signedUrl) {
    return res.status(503).render("errors/access", {
      code: 503,
      title: "Book temporarily unavailable",
      description: "We couldn’t open this book. Try again in a moment or choose another course book.",
    });
  }

  return res.redirect(data.signedUrl);
}
