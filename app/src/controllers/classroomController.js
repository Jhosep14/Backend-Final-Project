import { getClassroom } from "../models/classroomModel.js";

export async function showClassroom(req, res) {
    const classroom = await getClassroom(req.session.userId);
    res.render("classroom", { title: "Classroom", ...classroom });
}
