import { getClassroom } from "../models/classroomModel.js";

export async function showClassroom(req, res) {
    const { groups, assessmentUrl } = await getClassroom(req.session.userId);

    return res.render("classroom", {
        title: "Classroom",
        assessmentUrl,
        groups: groups.map(group => ({
            ...group,
            activitiesUrl: `/classroom/${group.id}/activities`,
        })),
    });
}
