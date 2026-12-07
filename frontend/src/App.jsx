import { useEffect, useState } from 'react';
import { createTask, deleteTask, getTasks, updateTaskStatus } from './tasksApi';
import { downloadTasksCsv } from './tasksCsv';

const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium' });

export default function App() {
    const [tasks, setTasks] = useState([]);
    const [loadState, setLoadState] = useState('loading');
    const [loadAttempt, setLoadAttempt] = useState(0);
    const [pending, setPending] = useState(null);
    const [error, setError] = useState('');
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const locked = loadState !== 'ready' || pending !== null;

    useEffect(() => {
        const controller = new AbortController();
        getTasks(controller.signal)
            .then((result) => {
                if (controller.signal.aborted) return;
                setTasks(result);
                setLoadState('ready');
            })
            .catch((failure) => {
                if (controller.signal.aborted) return;
                setError(failure.message);
                setLoadState('error');
            });
        return () => controller.abort();
    }, [loadAttempt]);

    function reload() {
        setError('');
        setLoadState('loading');
        setLoadAttempt((attempt) => attempt + 1);
    }

    async function runAction(action, operation) {
        setPending(action);
        setError('');
        try {
            await operation();
        } catch (failure) {
            setError(failure.message);
        } finally {
            setPending(null);
        }
    }

    function submit(event) {
        event.preventDefault();
        if (!title.trim() || locked) return;
        runAction('create', async () => {
            const task = await createTask({ title: title.trim(), description: description.trim() || null });
            setTasks((list) => [...list, task]);
            setTitle('');
            setDescription('');
        });
    }

    function changeStatus(task, status) {
        runAction(task.id, async () => {
            const updated = await updateTaskStatus(task.id, status);
            setTasks((list) => list.map((item) => item.id === task.id ? updated : item));
        });
    }

    function remove(task) {
        if (!window.confirm(`Удалить задачу «${task.title}»?`)) return;
        runAction(task.id, async () => {
            await deleteTask(task.id);
            setTasks((list) => list.filter((item) => item.id !== task.id));
        });
    }

    function exportCsv() {
        runAction('export', async () => {
            const currentTasks = await getTasks();
            downloadTasksCsv(currentTasks);
        });
    }

    return (
        <>
            <header className="top">
                <div className="shell top-inner">
                    <h1>Планер задач</h1>
                    <button className="export-button" type="button" disabled={locked} onClick={exportCsv}>
                        {pending === 'export' ? 'Готовим файл…' : 'Скачать CSV'}
                    </button>
                </div>
            </header>
            <main className="shell">
                {error && (
                    <div className="error" role="alert">
                        {error}
                        {loadState === 'error' && <button type="button" onClick={reload}>Повторить</button>}
                    </div>
                )}

                <div className="workspace">
                    <section className="panel form-panel" aria-labelledby="create-heading">
                        <h2 id="create-heading">Новая задача</h2>
                        <form onSubmit={submit}>
                            <label htmlFor="title">Название</label>
                            <input id="title" value={title} onChange={(event) => setTitle(event.target.value)} required disabled={locked} />
                            <label htmlFor="description">Описание <span className="optional">(необязательно)</span></label>
                            <textarea id="description" rows={4} value={description} onChange={(event) => setDescription(event.target.value)} disabled={locked} />
                            <button className="primary" type="submit" disabled={locked || !title.trim()}>
                                {pending === 'create' ? 'Сохраняем…' : 'Добавить задачу'}
                            </button>
                        </form>
                    </section>

                    <section className="panel list-panel" aria-labelledby="list-heading" aria-busy={loadState === 'loading'}>
                        <div className="panel-heading"><h2 id="list-heading">Список задач</h2></div>
                        {loadState === 'loading' && <p className="empty" role="status">Загружаем задачи…</p>}
                        {loadState === 'ready' && tasks.length === 0 && <p className="empty">Пока нет задач</p>}
                        {loadState === 'ready' && tasks.length > 0 && (
                            <div className="table-scroll">
                                <table>
                                    <thead>
                                        <tr><th scope="col">Задача</th><th scope="col">Статус</th><th scope="col">Создана</th><th scope="col"><span className="sr-only">Действия</span></th></tr>
                                    </thead>
                                    <tbody>
                                        {tasks.map((task) => (
                                            <tr key={task.id}>
                                                <td className="task-name">
                                                    <strong>{task.title}</strong>
                                                    {task.description && <span>{task.description}</span>}
                                                </td>
                                                <td>
                                                    <select className={`task-status ${task.status}`} value={task.status} disabled={locked}
                                                        aria-label={`Статус задачи «${task.title}»`} onChange={(event) => changeStatus(task, event.target.value)}>
                                                        <option value="new">Новая</option>
                                                        <option value="in_progress">В работе</option>
                                                        <option value="done">Готово</option>
                                                    </select>
                                                </td>
                                                <td className="date"><time dateTime={task.created_at}>{dateFormat.format(new Date(task.created_at))}</time></td>
                                                <td><button className="remove" type="button" disabled={locked} onClick={() => remove(task)}
                                                    aria-label={`Удалить задачу «${task.title}»`}>Удалить</button></td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                </div>
            </main>
        </>
    );
}
