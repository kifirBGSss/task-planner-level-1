const columns = ['id', 'title', 'description', 'status', 'created_at'];

function csvCell(value) {
    const text = String(value ?? '');
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function downloadTasksCsv(tasks) {
    const rows = tasks.map((task) => columns.map((column) => csvCell(task[column])).join(','));
    const contents = [columns.join(','), ...rows].join('\r\n') + '\r\n';
    const url = URL.createObjectURL(new Blob(['\uFEFF', contents], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'tasks.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
