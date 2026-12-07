async function request(path, { method = 'GET', body, signal } = {}) {
    let response;
    try {
        response = await fetch(path, {
            method,
            signal,
            headers: body ? { 'Content-Type': 'application/json' } : undefined,
            body: body ? JSON.stringify(body) : undefined,
        });
    } catch (error) {
        if (error.name === 'AbortError') throw error;
        throw new Error('Не удалось подключиться к серверу. Попробуйте ещё раз.');
    }

    if (!response.ok) {
        if (response.status === 404) throw new Error('Задача уже удалена или недоступна.');
        throw new Error('Сервер не смог выполнить запрос. Попробуйте ещё раз.');
    }

    if (response.status !== 204) return response.json();
}

export const getTasks = (signal) => request('/tasks', { signal });
export const createTask = (task) => request('/tasks', { method: 'POST', body: task });
export const updateTaskStatus = (id, status) =>
    request(`/tasks/${id}`, { method: 'PUT', body: { status } });
export const deleteTask = (id) => request(`/tasks/${id}`, { method: 'DELETE' });
