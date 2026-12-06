for (const section of document.querySelectorAll("[data-directory-filter]")) {
    const input = section.querySelector("[data-directory-filter-input]");
    const selects = [...section.querySelectorAll("[data-directory-filter-select]")];
    if (!input && !selects.length) continue;

    const levelSelect = selects.find(select => select.dataset.directoryFilterSelect === "level");
    const groupSelect = selects.find(select => select.dataset.directoryFilterSelect === "groupId");

    const results = section.querySelector("[data-directory-filter-results]");
    const status = section.querySelector("[data-directory-filter-status]");
    const recordLabel = section.dataset.directoryFilter;
    const rows = [...results.querySelectorAll("[data-directory-filter-row]")].map(row => ({
        row,
        text: [...row.cells].map(cell => cell.textContent.trim()).join(" ").toLowerCase(),
    }));

    function updateGroupOptions() {
        if (!levelSelect || !groupSelect) return;

        for (const option of groupSelect.options) {
            const unavailable = Boolean(option.value && levelSelect.value && option.dataset.level !== levelSelect.value);
            option.hidden = unavailable;
            option.disabled = unavailable;
        }

        if (groupSelect.selectedOptions[0]?.disabled) groupSelect.value = "";
    }

    function filterRows() {
        const terms = (input?.value ?? "").toLowerCase().trim().split(/\s+/).filter(Boolean);
        const activeSelects = selects.filter(select => select.value);
        let visibleCount = 0;

        for (const { row, text } of rows) {
            const matches = terms.every(term => text.includes(term))
                && activeSelects.every(select => row.dataset[select.dataset.directoryFilterSelect] === select.value);
            row.hidden = !matches;
            if (matches) visibleCount += 1;
        }

        results.hidden = visibleCount === 0;
        status.textContent = visibleCount
            ? `Showing ${visibleCount} of ${rows.length} ${recordLabel}.`
            : `No ${recordLabel} match.`;
    }

    input?.addEventListener("input", filterRows);
    for (const select of selects) {
        select.addEventListener("change", () => {
            if (select === levelSelect) updateGroupOptions();
            filterRows();
        });
    }

    section.querySelector("[data-directory-filter-controls]").hidden = false;
    updateGroupOptions();
    filterRows();
}
