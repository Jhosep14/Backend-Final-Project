import "./directory-filter.js";

for (const role of document.querySelectorAll("[data-account-role]")) {
    const studentGroup = role.form.querySelector("[data-student-group]");
    const classId = studentGroup.querySelector("input");

    function updateStudentGroup() {
        const isStudent = role.value === "student";
        studentGroup.hidden = !isStudent;
        classId.required = isStudent;
        classId.disabled = !isStudent;
    }

    role.addEventListener("change", updateStudentGroup);
    updateStudentGroup();
}

const timetable = document.querySelector("[data-timetable]");

if (timetable) {
    const meetings = timetable.querySelector("[data-meetings]");
    const template = timetable.querySelector("[data-meeting-template]");
    const addButton = timetable.querySelector("[data-add-meeting]");

    function numberMeetings() {
        for (const [index, meeting] of [...meetings.children].entries()) {
            const label = `Meeting ${index + 1}`;
            meeting.querySelector("[data-meeting-label]").textContent = label;
            meeting.querySelector("[data-remove-meeting]").setAttribute("aria-label", `Remove ${label.toLowerCase()}`);
        }
    }

    addButton.addEventListener("click", () => {
        meetings.append(template.content.cloneNode(true));
        numberMeetings();
        meetings.lastElementChild.querySelector("select").focus();
    });

    meetings.addEventListener("click", (event) => {
        const button = event.target.closest("[data-remove-meeting]");
        if (!button) return;

        const meeting = button.closest("[data-meeting]");
        const nextMeeting = meeting.nextElementSibling ?? meeting.previousElementSibling;
        meeting.remove();
        numberMeetings();
        (nextMeeting?.querySelector("[data-remove-meeting]") ?? addButton).focus();
    });

    numberMeetings();
}
