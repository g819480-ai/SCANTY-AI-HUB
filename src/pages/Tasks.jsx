
import { useEffect, useState } from 'react';

const STORAGE_KEY = 'scanty-hub-tasks';

export default function Tasks() {
  const [tasks, setTasks] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch {
      return [];
    }
  });

  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [dueDate, setDueDate] = useState('');

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  }, [tasks]);

  function addTask(event) {
    event.preventDefault();

    if (!title.trim()) return;

    setTasks(previous => [
      {
        id: crypto.randomUUID(),
        title: title.trim(),
        details: details.trim(),
        dueDate,
        completed: false
      },
      ...previous
    ]);

    setTitle('');
    setDetails('');
    setDueDate('');
  }

  function toggleTask(id) {
    setTasks(previous =>
      previous.map(task =>
        task.id === id
          ? { ...task, completed: !task.completed }
          : task
      )
    );
  }

  function deleteTask(id) {
    setTasks(previous => previous.filter(task => task.id !== id));
  }

  return (
    <section>
      <h1 className="page-title">Task Manager</h1>
      <p className="page-subtitle">
        Organise your work and keep track of deadlines.
      </p>

      <form className="task-form" onSubmit={addTask}>
        <input
          value={title}
          onChange={e => setTitle(e.target.value)}
          placeholder="What needs to be done?"
          required
        />

        <textarea
          value={details}
          onChange={e => setDetails(e.target.value)}
          placeholder="Task details (optional)"
        />

        <input
          type="date"
          value={dueDate}
          onChange={e => setDueDate(e.target.value)}
        />

        <button type="submit">Add Task</button>
      </form>

      <div className="task-list">
        <h2>Your Tasks ({tasks.length})</h2>

        {tasks.length === 0 ? (
          <p>No tasks yet. Add your first task above.</p>
        ) : (
          tasks.map(task => (
            <article className="task-item" key={task.id}>
              <label>
                <input
                  type="checkbox"
                  checked={task.completed}
                  onChange={() => toggleTask(task.id)}
                />
                <span>
                  <strong>{task.title}</strong>
                  {task.details && <p>{task.details}</p>}
                  {task.dueDate && <small>Due: {task.dueDate}</small>}
                </span>
              </label>

              <button
                type="button"
                onClick={() => deleteTask(task.id)}
              >
                Delete
              </button>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
