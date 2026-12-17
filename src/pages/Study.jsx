
import { useEffect, useState } from 'react';

const STORAGE_KEY = 'scanty-hub-study';

export default function Study() {
  const [cards, setCards] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch {
      return [];
    }
  });

  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [activeCard, setActiveCard] = useState(null);
  const [showAnswer, setShowAnswer] = useState(false);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cards));
  }, [cards]);

  function addCard(event) {
    event.preventDefault();

    if (!question.trim() || !answer.trim()) return;

    setCards(previous => [
      ...previous,
      {
        id: crypto.randomUUID(),
        question: question.trim(),
        answer: answer.trim()
      }
    ]);

    setQuestion('');
    setAnswer('');
  }

  function deleteCard(id) {
    setCards(previous => previous.filter(card => card.id !== id));

    if (activeCard === id) {
      setActiveCard(null);
      setShowAnswer(false);
    }
  }

  const selectedCard = cards.find(card => card.id === activeCard);

  return (
    <section>
      <h1 className="page-title">Study Workspace</h1>
      <p className="page-subtitle">
        Create flashcards and practise what you learn.
      </p>

      <form className="study-form" onSubmit={addCard}>
        <h2>Create Flashcard</h2>

        <textarea
          value={question}
          onChange={e => setQuestion(e.target.value)}
          placeholder="Enter your question..."
          required
        />

        <textarea
          value={answer}
          onChange={e => setAnswer(e.target.value)}
          placeholder="Enter the answer..."
          required
        />

        <button type="submit">Save Flashcard</button>
      </form>

      <div className="flashcard-list">
        <h2>Your Flashcards ({cards.length})</h2>

        {cards.length === 0 ? (
          <p>No flashcards yet. Create your first one.</p>
        ) : (
          cards.map(card => (
            <article className="flashcard-item" key={card.id}>
              <strong>{card.question}</strong>

              <button
                type="button"
                onClick={() => {
                  setActiveCard(card.id);
                  setShowAnswer(false);
                }}
              >
                Study This Card
              </button>

              <button
                type="button"
                onClick={() => deleteCard(card.id)}
              >
                Delete
              </button>
            </article>
          ))
        )}
      </div>

      {selectedCard && (
        <div className="flashcard-study">
          <h2>Practice</h2>
          <h3>{selectedCard.question}</h3>

          {showAnswer && <p>{selectedCard.answer}</p>}

          <button
            type="button"
            onClick={() => setShowAnswer(previous => !previous)}
          >
            {showAnswer ? 'Hide Answer' : 'Reveal Answer'}
          </button>
        </div>
      )}
    </section>
  );
}
