import { getClasses, getClassByLevel } from "../models/classesModel.js";
import supabase from "../db/supabase.js";

const teacherPhotos = supabase.storage.from("profile-photos");

export async function showCourses(req, res) {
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

    const photoKeys = [...new Set(classes.map(group => group.teacherPhotoKey).filter(Boolean))];
    const { data: signedPhotos } = photoKeys.length
        ? await teacherPhotos.createSignedUrls(photoKeys, 300)
        : { data: [] };
    const photoUrls = new Map((signedPhotos ?? []).map(photo => [photo.path, photo.signedUrl]));

    res.render("courses", {
        title: "Courses",
        classes: classes.map(group => ({
            ...group,
            teacherPhotoUrl: photoUrls.get(group.teacherPhotoKey),
        })),
        allClasses,
        levels,
        activeLevel,
        search
    });
};
