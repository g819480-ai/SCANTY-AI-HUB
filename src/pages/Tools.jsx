
import { useState } from 'react';

const tools = [
  {
    name: 'Calculator',
    description: 'Perform everyday mathematical calculations.',
    type: 'calculator'
  },
  {
    name: 'Percentage Calculator',
    description: 'Calculate percentages and percentage changes.',
    type: 'percentage'
  },
  {
    name: 'Word Counter',
    description: 'Count words, characters and sentences.',
    type: 'text'
  }
];

export default function Tools() {
  const [selected, setSelected] = useState('calculator');
  const [value, setValue] = useState('');
  const [second, setSecond] = useState('');
  const [text, setText] = useState('');

  const number = Number(value);
  const other = Number(second);

  let result = '';

  if (selected === 'calculator' && value !== '' && second !== '') {
    result = number + other;
  }

  if (selected === 'percentage' && value !== '' && second !== '') {
    result = (number * other) / 100;
  }

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  return (
    <section>
      <h1 className="page-title">Everyday Tools</h1>
      <p className="page-subtitle">
        Useful tools for everyday work.
      </p>

      <div className="tool-list">
        {tools.map(tool => (
          <button
            key={tool.type}
            className="tool-card"
            onClick={() => setSelected(tool.type)}
          >
            <strong>{tool.name}</strong>
            <p>{tool.description}</p>
          </button>
        ))}
      </div>

      <div className="tool-workspace">
        {selected === 'text' ? (
          <>
            <h2>Word Counter</h2>
            <textarea
              value={text}
              onChange={event => setText(event.target.value)}
              placeholder="Enter or paste your text..."
              rows={8}
            />
            <p>Words: {words}</p>
            <p>Characters: {text.length}</p>
          </>
        ) : (
          <>
            <h2>
              {selected === 'calculator'
                ? 'Addition Calculator'
                : 'Percentage Calculator'}
            </h2>

            <input
              type="number"
              value={value}
              onChange={event => setValue(event.target.value)}
              placeholder="First number"
            />

            <input
              type="number"
              value={second}
              onChange={event => setSecond(event.target.value)}
              placeholder={
                selected === 'calculator'
                  ? 'Second number'
                  : 'Percentage'
              }
            />

            <div className="tool-result">
              Result: {result === '' ? 'Enter both numbers' : result}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
