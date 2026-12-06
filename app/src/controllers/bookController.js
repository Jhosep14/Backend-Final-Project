import { findBooks, getAllBooks } from "../models/bookModel.js";

export async function showBooks(req, res) {
  const { search, series: requestedSeries } = res.locals.bookFilters;

  // Wait for PostgreSQL before preparing the page.
  const allBooks = await getAllBooks();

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