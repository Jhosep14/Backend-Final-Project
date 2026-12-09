import pool from "../db/postgres.js";

const weekdays = [
  "Monday", "Tuesday", "Wednesday", "Thursday",
  "Friday", "Saturday", "Sunday",
];
const monthFormatter = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });

export function formatPeriod(startDate, endDate) {
  const first = monthFormatter.format(new Date(startDate));
  const last = monthFormatter.format(new Date(endDate));
  return first === last ? first : `${first} – ${last}`;
}

function formatTime(time) {
  const [hours, minutes] = time.split(":");
  const hour = Number(hours);
  const displayHour = String(hour % 12 || 12).padStart(2, "0");

  return `${displayHour}:${minutes} ${hour >= 12 ? "PM" : "AM"}`;
}

export async function getClasses({ teacherId = null } = {}) {
  const { rows } = await pool.query(`
    SELECT
      c.class_id AS id,
      c.class_level AS level,
      ci.class_name AS name,
      ci.class_code AS code,
      concat_ws(' ', u.user_name, u.user_last_name) AS teacher,
      u.user_image_key AS "teacherPhotoKey",
      c.monthly_price AS price,
      COALESCE(
        (extract(month FROM p.end_date) - extract(month FROM p.start_date) + 1)::smallint,
        c.duration_months
      ) AS duration,
      COALESCE(p.start_date, c.start_date)::text AS "startDate",
      COALESCE(p.end_date, c.end_date)::text AS "endDate",
      s.weekday,
      s.start_time AS "startTime",
      s.end_time AS "endTime"
    FROM public.classes AS c
    JOIN public.class_info AS ci ON ci.class_id = c.class_id
    JOIN public.user_info AS u ON u.user_id = c.teacher_id
    LEFT JOIN public.class_periods AS p ON p.period_id = c.period_id
    LEFT JOIN public.class_schedule AS s ON s.class_id = c.class_id
    WHERE ($1::int IS NULL OR c.teacher_id = $1)
    ORDER BY c.class_level, c.class_id, s.weekday, s.start_time
  `, [teacherId]);

  const classes = new Map();

  for (const row of rows) {
    // Create each class once.
    if (!classes.has(row.id)) {
      classes.set(row.id, {
        id: row.id,
        level: row.level,
        name: row.name,
        code: row.code,
        teacher: row.teacher,
        teacherPhotoKey: row.teacherPhotoKey,
        price: `$${Number(row.price).toFixed(2)} / month`,
        duration: `${row.duration} ${
          row.duration === 1 ? "month" : "months"
        }`,
        startDate: row.startDate,
        endDate: row.endDate,
        period: formatPeriod(row.startDate, row.endDate),
        schedule: [],
      });
    }

    // Add each session to its class.
    if (row.weekday !== null) {
      classes.get(row.id).schedule.push({
        day: weekdays[row.weekday - 1],
        time: `${formatTime(row.startTime)} - ${formatTime(row.endTime)}`,
      });
    }
  }

  return [...classes.values()];
}

export function getClassByLevel(
  classes,
  { search = "", level = "All", days = "All" } = {}
) {
  const searchTerm = search.toLowerCase();

  return classes.filter((cls) => {
    const levelMatch =
      !level ||
      level === "All" ||
      cls.level.toLowerCase() === level.toLowerCase();

    const daysMatch =
      !days ||
      days === "All" ||
      cls.schedule.some((session) => session.day === days);

    const scheduleText = cls.schedule
      .map((session) => `${session.day} ${session.time}`)
      .join(" ");

    const searchMatch = [
      cls.level,
      cls.name,
      cls.code,
      cls.teacher,
      cls.price,
      cls.duration,
      cls.startDate,
      cls.endDate,
      scheduleText,
    ]
      .join(" ")
      .toLowerCase()
      .includes(searchTerm);

    return levelMatch && daysMatch && searchMatch;
  });
}
