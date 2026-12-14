import { mkdir, readFile, writeFile, copyFile, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import pool from "../app/src/db/postgres.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const destination = path.join(root, "docs/database");
const xml = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const array = value => Array.isArray(value) ? value : value?.slice(1, -1).split(",").filter(Boolean) ?? [];

async function inspectSchema() {
    const client = await pool.connect();
    try {
        await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
        const { rows: tables } = await client.query(`
            SELECT table_name FROM information_schema.tables
            WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
            ORDER BY table_name
        `);
        const { rows: columns } = await client.query(`
            SELECT table_name, column_name, data_type, udt_name, is_nullable,
                   is_identity, column_default
            FROM information_schema.columns
            WHERE table_schema = 'public' ORDER BY table_name, ordinal_position
        `);
        const { rows: constraints } = await client.query(`
            SELECT c.conrelid::regclass::text AS table_name, c.conname, c.contype,
                   pg_get_constraintdef(c.oid) AS definition,
                   ARRAY(SELECT a.attname::text
                         FROM unnest(c.conkey) WITH ORDINALITY k(attnum, pos)
                         JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
                         ORDER BY k.pos) AS columns,
                   CASE WHEN c.confrelid <> 0 THEN c.confrelid::regclass::text END AS target_table,
                   ARRAY(SELECT a.attname::text
                         FROM unnest(c.confkey) WITH ORDINALITY k(attnum, pos)
                         JOIN pg_attribute a ON a.attrelid = c.confrelid AND a.attnum = k.attnum
                         ORDER BY k.pos) AS target_columns
            FROM pg_constraint c WHERE c.connamespace = 'public'::regnamespace
            ORDER BY c.conrelid, c.conname
        `);
        const { rows: indexes } = await client.query(`
            SELECT tablename AS table_name, indexname, indexdef
            FROM pg_indexes WHERE schemaname = 'public' ORDER BY tablename, indexname
        `);
        await client.query("COMMIT");
        return { capturedAt: new Date().toISOString(), tables, columns, constraints, indexes };
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

const sheets = [
    {
        file: "classroom-database-relationships.svg", title: "Classroom database relationships",
        width: 1300, height: 1490,
        cards: [
            ["user_info", 46, 150, 300], ["users", 500, 220, 320],
            ["class_periods", 974, 150, 280], ["roles", 974, 425, 280],
            ["teacher_info", 46, 540, 300], ["classes", 500, 480, 320],
            ["book_info", 974, 650, 280], ["class_info", 46, 1000, 300],
            ["class_schedule", 974, 1110, 280],
        ],
        // Links join table cards; exact column pairs are recorded in the SVG tooltips and reference.
        edges: [
            ["user_info", "users", "M346 212 H402 V282 H500"],
            ["users", "roles", "M820 318 H900 V487 H974"],
            ["users", "classes", "M660 372 V480", "class enrollment", 675, 432],
            ["teacher_info", "users", "M346 602 H450 V300 H500", "teacher account", 350, 502],
            ["classes", "teacher_info", "M500 578 H420 V620 H346"],
            ["classes", "book_info", "M820 614 H900 V712 H974"],
            ["classes", "class_periods", "M820 830 H948 V212 H974"],
            ["class_info", "classes", "M346 1062 H470 V542 H500"],
            ["class_schedule", "classes", "M974 1172 H858 V542 H820", "weekly meetings", 865, 1090],
        ],
        notes: [
            "classes UQ*: (period_id, class_level, group_letter); class_level alone is not unique.",
            "class_periods UQ*: (academic_year, period_number). users UQ*: (user_id, role_id).",
            "class_schedule PK*: (class_id, weekday, start_time).",
            "teacher_info FK*: (teacher_id, role_id) → users (user_id, role_id).",
            "book_info.series_id → book_series.series_id (see the book metadata diagram).",
        ],
    },
    {
        file: "book-metadata-database-relationships.svg", title: "Book covers and series",
        width: 1080, height: 780,
        cards: [["book_info", 46, 150, 440], ["book_series", 710, 150, 324]],
        edges: [["book_info", "book_series", "M486 428 H600 V212 H710", "series", 610, 330]],
        notes: [
            "book_info.series_id → book_series.series_id; a book may have no series.",
            "Cover files stay in public/ or at a public image URL; PostgreSQL stores the image metadata.",
            "book_cover_srcset, book_cover_width and book_cover_height are optional.",
            "book_pdf_key remains the path inside the private Supabase book-pdfs bucket.",
        ],
    },
    {
        file: "classwork-database-relationships.svg", title: "Classwork database relationships",
        width: 1700, height: 1590,
        cards: [
            ["users", 50, 150, 350], ["class_units", 675, 150, 350],
            ["classes", 1300, 150, 350], ["class_materials", 50, 640, 350],
            ["class_posts", 675, 640, 350], ["class_links", 1300, 640, 350],
            ["class_post_replies", 675, 1090, 350],
            ["class_post_submissions", 1300, 1090, 350],
        ],
        edges: [
            ["class_units", "classes", "M1025 248 H1150 V212 H1300"],
            ["class_materials", "classes", "M400 738 H470 V570 H1230 V212 H1300"],
            ["class_materials", "class_units", "M400 1008 H500 V248 H675"],
            ["class_posts", "class_units", "M850 640 V338"],
            ["class_links", "class_units", "M1300 738 H1180 V212 H1025"],
            ["class_post_replies", "class_posts", "M850 1090 V900"],
            ["class_post_submissions", "class_posts", "M1300 1152 H1110 V702 H1025"],
        ],
        notes: [
            "Author/student FKs (not drawn): class_materials.uploaded_by → users.user_id;",
            "class_posts.created_by, class_links.created_by → users.user_id;",
            "class_post_replies.student_id, class_post_submissions.student_id → users.user_id.",
            "class_materials FK*: (class_id, unit_id) → class_units (class_id, unit_id).",
            "class_units UQ*: (class_id, unit_id). class_post_submissions PK*: (post_id, student_id).",
        ],
    },
    {
        file: "transfer-workflow-database-relationships.svg", title: "Student group transfer workflow",
        width: 1500, height: 1000,
        cards: [["users", 46, 150, 300], ["class_transfer_requests", 550, 150, 430], ["classes", 1090, 150, 360]],
        edges: [
            ["class_transfer_requests", "users", "M550 248 H460 V212 H346", "student / admins", 350, 340],
            ["class_transfer_requests", "classes", "M980 284 H1020 V212 H1090", "from", 985, 270],
            ["class_transfer_requests", "classes", "M980 320 H1060 V212 H1090", "to", 985, 310],
        ],
        notes: [
            "Stages: requested → approved → completed; requested or approved → rejected (with a reason).",
            "student_id, approved_by, completed_by and rejected_by reference users.user_id; roles are checked by the server.",
            "from_class_id and to_class_id reference classes.class_id. Only completion changes users.class_id.",
            "One active (requested or approved) request per student. Approval, rejection and completion retain their actors and dates.",
        ],
    },
    {
        file: "legacy-and-session-database-relationships.svg", title: "Legacy classwork and session storage",
        width: 1440, height: 1060,
        cards: [
            ["class_activities", 46, 150, 360], ["class_submissions", 540, 150, 360],
            ["user_sessions", 1034, 150, 360],
        ],
        edges: [["class_submissions", "class_activities", "M540 212 H406"]],
        notes: [
            "Legacy classwork is retained in the database; the current Activities workflow uses class_posts.",
            "class_activities.class_id → classes.class_id; class_activities.created_by → users.user_id.",
            "class_activities FK*: (class_id, unit_id) → class_units (class_id, unit_id).",
            "class_submissions.student_id → users.user_id. PK*: (activity_id, student_id).",
            "user_sessions has no database foreign keys; its sess JSON stores application session data.",
        ],
    },
];

function uniqueGroups(schema, table) {
    return schema.indexes.filter(index => index.table_name === table && index.indexdef.includes("CREATE UNIQUE INDEX"))
        .map(index => index.indexdef.match(/\(([^()]*)\)\s*$/)?.[1]?.split(",").map(name => name.trim().replaceAll('"', "")))
        .filter(Boolean)
        .filter(group => !schema.constraints.some(constraint => constraint.table_name === table &&
            constraint.contype === "p" && JSON.stringify(constraint.columns) === JSON.stringify(group)));
}

function badges(schema, table, column) {
    const result = [];
    for (const [type, label] of [["p", "PK"], ["f", "FK"]]) {
        const keys = schema.constraints.filter(constraint => constraint.table_name === table &&
            constraint.contype === type && constraint.columns.includes(column));
        if (keys.length) result.push(label + (keys.some(key => key.columns.length > 1) ? "*" : ""));
    }
    const unique = uniqueGroups(schema, table).filter(group => group.includes(column));
    if (unique.length) result.push("UQ" + (unique.every(group => group.length > 1) ? "*" : ""));
    return result;
}

function renderSheet(schema, sheet) {
    const parts = [];
    const text = (x, y, value, size = 17, color = "#ececf0", anchor = "start", weight = 400) =>
        parts.push(`<text x="${x}" y="${y}" font-family="Helvetica, Arial, sans-serif" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="${anchor}">${xml(value)}</text>`);
    parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${sheet.width}" height="${sheet.height}" viewBox="0 0 ${sheet.width} ${sheet.height}" role="img" aria-labelledby="title desc">`);
    parts.push(`<title id="title">${xml(sheet.title)}</title><desc id="desc">Exact PostgreSQL column names and keys from the database schema. Asterisks identify composite keys. Foreign-key details are in tooltips and README.md.</desc>`);
    parts.push('<defs><pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="7" cy="7" r="1" fill="#525258"/></pattern></defs>');
    parts.push(`<rect width="${sheet.width}" height="${sheet.height}" rx="18" fill="#1b1b1d"/><rect width="${sheet.width}" height="${sheet.height}" rx="18" fill="url(#dots)" opacity=".6"/>`);
    parts.push(`<rect x="30" y="20" width="${sheet.width - 60}" height="90" rx="13" fill="#1b1b1d"/>`);
    text(46, 57, sheet.title, 32, "#f6f6f7", "start", 700);
    const date = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "America/Lima" }).format(new Date(schema.capturedAt));
    text(48, 85, `English Land / PostgreSQL · Schema checked ${date}`, 15, "#c7c8ce");
    text(sheet.width - 46, 85, "PK Primary key   FK Foreign key   UQ Unique   * Composite key", 14, "#d9dade", "end");
    for (const [from, to, d, label, labelX, labelY] of sheet.edges) {
        const foreignKeys = schema.constraints.filter(key => key.contype === "f" && key.table_name === from && key.target_table === to);
        if (!foreignKeys.length) throw new Error(`Diagram connection has no matching FK: ${from} → ${to}`);
        const description = foreignKeys.map(key => `${from} (${key.columns.join(", ")}) → ${to} (${key.target_columns.join(", ")})`).join("; ");
        const accent = from === "teacher_info" || from === "class_schedule" || from === "class_units";
        parts.push(`<path d="${d}" fill="none" stroke="${accent ? "#81d6de" : "#d9d9dd"}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><title>${xml(description)}</title></path>`);
        if (label) text(labelX, labelY, label, 14, "#bfc8cc", "start", 500);
    }
    for (const [table, x, y, width] of sheet.cards) {
        const columns = schema.columns.filter(column => column.table_name === table);
        if (!columns.length) throw new Error(`Diagram table does not exist: ${table}`);
        const height = 44 + columns.length * 36;
        const accent = table === "class_schedule";
        parts.push(`<g data-table="${table}"><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="14" fill="#09090a" stroke="${accent ? "#81d6de" : "#b2b3ba"}" stroke-width="1.4"/>`);
        text(x + width / 2, y + 28, table, 20, accent ? "#a3ecf1" : "#f9f9fa", "middle", 700);
        parts.push(`<path d="M${x + 1} ${y + 44} H${x + width - 1}" stroke="#404148"/>`);
        for (const [index, column] of columns.entries()) {
            const baseline = y + 44 + index * 36 + 24;
            const keys = badges(schema, table, column.column_name);
            parts.push(`<g data-column="${column.column_name}"><title>${xml(`${table}.${column.column_name}: ${column.data_type}; ${column.is_nullable === "YES" ? "nullable" : "not null"}`)}</title>`);
            text(x + 14, baseline, column.column_name);
            if (keys.length) text(x + width - 12, baseline - 1, keys.join(" · "), 11, keys.some(key => key.startsWith("FK")) ? "#a3ecf1" : "#ffd684", "end", 700);
            if (index < columns.length - 1) parts.push(`<path d="M${x + 1} ${baseline + 12} H${x + width - 1}" stroke="#323238"/>`);
            parts.push("</g>");
        }
        parts.push("</g>");
    }
    const notesY = sheet.height - 24 - (sheet.notes.length - 1) * 27;
    parts.push(`<rect x="30" y="${notesY - 24}" width="${sheet.width - 60}" height="${sheet.height - notesY + 16}" rx="12" fill="#1b1b1d"/>`);
    sheet.notes.forEach((note, index) => text(46, notesY + index * 27, note, 14, "#c7c8ce", "start", 500));
    parts.push("</svg>");
    return parts.join("\n") + "\n";
}

function reference(schema) {
    const lines = ["# Database reference", "", `Schema snapshot: ${schema.capturedAt}. Names and keys are copied from PostgreSQL, without renaming.`, "",
        "- [Accounts, groups, books and periods](classroom-database-relationships.svg)",
        "- [Book covers and series](book-metadata-database-relationships.svg)",
        "- [Student group transfer workflow](transfer-workflow-database-relationships.svg)",
        "- [Current classwork and submissions](classwork-database-relationships.svg)",
        "- [Legacy classwork and sessions](legacy-and-session-database-relationships.svg)", "",
        "The core diagram replaces the retired clearance table with class_periods. class_level is not individually unique. An asterisk means a column participates in a composite key; it is not necessarily unique by itself.", "",
        "Regenerate from the configured database (schema reads only):", "", "```sh", "node --env-file-if-exists=.env scripts/generate-database-diagrams.mjs", "```", "",
        "The generator exports SVGs, this reference and schema.json. On macOS it also exports matching PNGs using Quick Look and sips. On other platforms, use the SVGs or export them to PNG with an SVG renderer. JavaScript function parameters are local variable names; SQL column identifiers must match this reference.", ""];
    for (const { table_name: table } of schema.tables) {
        lines.push(`## ${table}`, "", "| Column | PostgreSQL type | Nullable | Keys |", "| --- | --- | --- | --- |");
        for (const column of schema.columns.filter(column => column.table_name === table)) {
            lines.push(`| ${column.column_name} | ${column.data_type} | ${column.is_nullable === "YES" ? "Yes" : "No"} | ${badges(schema, table, column.column_name).join(", ").replaceAll("*", "\\*")} |`);
        }
        lines.push("");
        for (const key of schema.constraints.filter(key => key.table_name === table && key.contype === "f")) {
            lines.push(`- Foreign key: (${key.columns.join(", ")}) → ${key.target_table} (${key.target_columns.join(", ")}).`);
        }
        for (const group of uniqueGroups(schema, table)) lines.push(`- Unique: (${group.join(", ")}).`);
        lines.push("");
    }
    return lines.join("\n");
}

async function exportPngs() {
    if (process.platform !== "darwin") {
        console.log("PNG export requires macOS Quick Look and sips; SVG diagrams are available.");
        return;
    }
    const temporary = path.join(root, "tmp/database-diagram-render");
    await mkdir(temporary, { recursive: true });
    for (const sheet of sheets) {
        const side = Math.max(sheet.width, sheet.height) + 2;
        const svg = await readFile(path.join(destination, sheet.file), "utf8");
        // Quick Look uses a square thumbnail canvas. sips treats zero offsets as
        // a centered crop, so inset the artwork by one pixel and crop at (1, 1).
        const square = svg.replace(`width="${sheet.width}" height="${sheet.height}" viewBox="0 0 ${sheet.width} ${sheet.height}"`,
            `width="${side}" height="${side}" viewBox="0 0 ${side} ${side}"`)
            .replace("<rect", '<g transform="translate(1 1)"><rect')
            .replace("</svg>", "</g></svg>");
        const input = path.join(temporary, sheet.file);
        await writeFile(input, square);
        const render = spawnSync("qlmanage", ["-t", "-s", String(side), "-o", temporary, input], { encoding: "utf8" });
        if (render.status !== 0) throw new Error(`Could not render ${sheet.file}: ${render.stderr}`);
        const png = path.join(destination, sheet.file.replace(/\.svg$/, ".png"));
        const crop = spawnSync("sips", ["-c", String(sheet.height), String(sheet.width), "--cropOffset", "1", "1", `${input}.png`, "--out", png], { encoding: "utf8" });
        if (crop.status !== 0) throw new Error(`Could not export ${png}: ${crop.stderr}`);
    }
    await copyFile(path.join(destination, sheets[0].file.replace(/\.svg$/, ".png")),
        path.join(root, "output/diagrams/classroom-database-relationships.png"));
}

try {
    const schema = process.argv[2] ? JSON.parse(await readFile(path.resolve(process.argv[2]), "utf8")) : await inspectSchema();
    schema.constraints = schema.constraints.map(key => ({ ...key, columns: array(key.columns), target_columns: array(key.target_columns) }));
    const represented = new Set(sheets.flatMap(sheet => sheet.cards.map(card => card[0])));
    const missing = schema.tables.filter(table => !represented.has(table.table_name));
    if (missing.length) throw new Error(`Add diagram cards for: ${missing.map(table => table.table_name).join(", ")}`);
    await mkdir(destination, { recursive: true });
    for (const sheet of sheets) await writeFile(path.join(destination, sheet.file), renderSheet(schema, sheet));
    await writeFile(path.join(destination, "schema.json"), JSON.stringify(schema, null, 2) + "\n");
    await writeFile(path.join(destination, "README.md"), reference(schema));
    const previous = path.join(root, "output/diagrams/classroom-database-relationships.svg");
    const backup = path.join(root, "tmp/classroom-database-relationships-before-update.svg");
    await mkdir(path.dirname(previous), { recursive: true });
    await mkdir(path.dirname(backup), { recursive: true });
    try { await access(backup); } catch { try { await copyFile(previous, backup); } catch (error) { if (error.code !== "ENOENT") throw error; } }
    await copyFile(path.join(destination, sheets[0].file), previous);
    await exportPngs();
    console.log(`Generated ${sheets.length} diagrams covering ${represented.size} tables and ${schema.columns.length} columns in docs/database. Updated the original output/diagrams SVG.`);
} finally {
    await pool.end();
}
