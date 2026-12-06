import { getClasses, getClassByLevel } from "../models/classesModel.js";

export async function showClasses(req, res) {
    const { search = "", level: requestedLevel = "All" } = res.locals.filter || {};

    const allClasses = await getClasses();
    const levels = ["All", ...new Set(allClasses.map(group => group.level))];
    const filter = requestedLevel.trim().toLowerCase();
    const activeLevel = levels.find(level => level.toLowerCase() === filter)
        ?? allClasses.find(group => group.name.toLowerCase() === filter)?.level
        ?? "All";

    const classes = getClassByLevel(allClasses, {
        search,
        level: activeLevel
    });

    res.render("classes", {
        title: "Class schedule",
        classes,
        allClasses,
        levels,
        activeLevel,
        search
    });
};